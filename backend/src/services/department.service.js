const mongoose = require("mongoose");
const Department = require("../models/department.model");
const Employee = require("../models/employee.model");
const ApiError = require("../utils/ApiError");
const { escapeRegex } = require("../utils/regex");
const { assertValidObjectId } = require("../utils/validation");
const {
  buildEmployeeVisibilityFilter,
  shouldHideUserFromDemo,
} = require("../utils/demoVisibility");

function getDepartmentIdString(employee) {
  if (!employee?.department) return null;
  if (typeof employee.department === "object" && employee.department._id) {
    return employee.department._id.toString();
  }
  return employee.department.toString();
}

function sanitizeManager(manager, { includeEmail = true, requester = null } = {}) {
  if (!manager || typeof manager !== "object" || !manager._id) {
    return null;
  }
  if (shouldHideUserFromDemo(manager, requester)) {
    return null;
  }
  return {
    _id: manager._id,
    name: manager.name,
    ...(includeEmail ? { email: manager.email } : {}),
    jobTitle: manager.jobTitle || "",
    avatar: manager.avatar || "",
    status: manager.status,
  };
}

async function listDepartments(query = {}, requester) {
  const isAdmin = requester.role === "admin";
  const matchStage = {};

  if (!isAdmin) {
    const ownDeptId = getDepartmentIdString(requester);
    if (!ownDeptId) {
      return [];
    }
    matchStage._id = new mongoose.Types.ObjectId(ownDeptId);
  }

  const search = typeof query.search === "string" ? query.search.trim() : "";
  if (search) {
    matchStage.name = { $regex: escapeRegex(search), $options: "i" };
  }

  const visibilityFilter = buildEmployeeVisibilityFilter(requester);

  const pipeline = [
    { $match: matchStage },
    {
      $lookup: {
        from: "employees",
        let: { deptId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: { $eq: ["$department", "$$deptId"] },
              ...visibilityFilter,
            },
          },
          {
            $group: {
              _id: null,
              memberCount: { $sum: 1 },
              activeMemberCount: {
                $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] },
              },
            },
          },
        ],
        as: "memberStats",
      },
    },
    {
      $lookup: {
        from: "employees",
        let: { mgrId: "$manager" },
        pipeline: [
          {
            $match: {
              $expr: { $eq: ["$_id", "$$mgrId"] },
              ...visibilityFilter,
            },
          },
          {
            $project: {
              _id: 1,
              name: 1,
              ...(isAdmin ? { email: 1 } : {}),
              jobTitle: 1,
              avatar: 1,
              status: 1,
              role: 1,
              isDemo: 1,
            },
          },
        ],
        as: "managerDoc",
      },
    },
    {
      $project: {
        _id: 1,
        name: 1,
        description: 1,
        manager: { $arrayElemAt: ["$managerDoc", 0] },
        memberCount: {
          $ifNull: [{ $arrayElemAt: ["$memberStats.memberCount", 0] }, 0],
        },
        activeMemberCount: {
          $ifNull: [{ $arrayElemAt: ["$memberStats.activeMemberCount", 0] }, 0],
        },
        createdAt: 1,
        updatedAt: 1,
      },
    },
    { $sort: { name: 1 } },
  ];

  const rows = await Department.aggregate(pipeline);
  return rows.map((row) => ({
    ...row,
    manager: sanitizeManager(row.manager, { includeEmail: isAdmin, requester }),
  }));
}

async function createDepartment(data) {
  const existing = await Department.findOne({ name: data.name }).select("_id");
  if (existing) {
    throw new ApiError(409, "Department with this name already exists");
  }

  const department = await Department.create({
    name: data.name,
    description: data.description,
    manager: null,
  });

  return {
    _id: department._id,
    name: department.name,
    description: department.description,
    manager: null,
    memberCount: 0,
    activeMemberCount: 0,
    createdAt: department.createdAt,
    updatedAt: department.updatedAt,
  };
}

async function getDepartmentById(departmentId, requester) {
  assertValidObjectId(departmentId, "department id");

  const isAdmin = requester.role === "admin";
  if (!isAdmin) {
    const ownDeptId = getDepartmentIdString(requester);
    if (!ownDeptId || ownDeptId !== departmentId) {
      throw new ApiError(403, "Access denied. You can only view your own department");
    }
  }

  const department = await Department.findById(departmentId)
    .populate(
      "manager",
      isAdmin
        ? "name email jobTitle avatar status role isDemo"
        : "name jobTitle avatar status role isDemo"
    )
    .lean();

  if (!department) {
    throw new ApiError(404, "Department not found");
  }

  const visibilityFilter = buildEmployeeVisibilityFilter(requester);
  const memberFilter = { department: department._id, ...visibilityFilter };
  if (!isAdmin) {
    memberFilter.status = "active";
  }

  const memberProjection = isAdmin
    ? "name email jobTitle avatar status joiningDate"
    : "name jobTitle avatar status";

  const members = await Employee.find(memberFilter)
    .select(memberProjection)
    .sort({ name: 1 })
    .lean();

  const totalMembers = isAdmin
    ? members.length
    : await Employee.countDocuments({ department: department._id, ...visibilityFilter });

  const activeMemberCount = isAdmin
    ? members.filter((m) => m.status === "active").length
    : members.length;

  return {
    _id: department._id,
    name: department.name,
    description: department.description,
    manager: sanitizeManager(department.manager, {
      includeEmail: isAdmin,
      requester,
    }),
    memberCount: totalMembers,
    activeMemberCount,
    members: members.map((member) => ({
      _id: member._id,
      name: member.name,
      ...(isAdmin ? { email: member.email, joiningDate: member.joiningDate } : {}),
      jobTitle: member.jobTitle || "",
      avatar: member.avatar || "",
      status: member.status,
    })),
    createdAt: department.createdAt,
    updatedAt: department.updatedAt,
  };
}

async function updateDepartment(departmentId, updates) {
  assertValidObjectId(departmentId, "department id");

  const department = await Department.findById(departmentId);
  if (!department) {
    throw new ApiError(404, "Department not found");
  }

  if (updates.name !== undefined && updates.name !== department.name) {
    const duplicate = await Department.findOne({
      name: updates.name,
      _id: { $ne: departmentId },
    }).select("_id");
    if (duplicate) {
      throw new ApiError(409, "Department with this name already exists");
    }
    department.name = updates.name;
  }

  if (updates.description !== undefined) {
    department.description = updates.description;
  }

  if (updates.manager !== undefined) {
    if (updates.manager === null) {
      department.manager = null;
    } else {
      const candidate = await Employee.findById(updates.manager).select(
        "status department name email jobTitle avatar"
      );
      if (!candidate) {
        throw new ApiError(404, "Selected manager employee not found");
      }
      if (candidate.status !== "active") {
        throw new ApiError(
          400,
          "Department manager must be an active employee"
        );
      }
      if (!candidate.department || candidate.department.toString() !== departmentId) {
        throw new ApiError(
          400,
          "Department manager must belong to this department"
        );
      }
      department.manager = candidate._id;
    }
  }

  await department.save();

  const updated = await Department.findById(departmentId)
    .populate("manager", "name email jobTitle avatar status")
    .lean();

  const [memberCount, activeMemberCount] = await Promise.all([
    Employee.countDocuments({ department: departmentId }),
    Employee.countDocuments({ department: departmentId, status: "active" }),
  ]);

  return {
    _id: updated._id,
    name: updated.name,
    description: updated.description,
    manager: sanitizeManager(updated.manager, { includeEmail: true }),
    memberCount,
    activeMemberCount,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
  };
}

async function deleteDepartment(departmentId) {
  assertValidObjectId(departmentId, "department id");

  const department = await Department.findById(departmentId).select("_id name");
  if (!department) {
    throw new ApiError(404, "Department not found");
  }

  const assignedCount = await Employee.countDocuments({
    department: departmentId,
  });

  if (assignedCount > 0) {
    throw new ApiError(
      409,
      `Cannot delete department while ${assignedCount} employee(s) reference it`
    );
  }

  await Department.deleteOne({ _id: departmentId });
  return { deletedId: departmentId };
}

module.exports = {
  listDepartments,
  createDepartment,
  getDepartmentById,
  updateDepartment,
  deleteDepartment,
};
