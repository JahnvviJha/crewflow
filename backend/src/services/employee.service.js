const Employee = require("../models/employee.model");
const Department = require("../models/department.model");
const ApiError = require("../utils/ApiError");
const { escapeRegex } = require("../utils/regex");
const { assertValidObjectId, parsePagination } = require("../utils/validation");
const {
  buildEmployeeVisibilityFilter,
  shouldHideUserFromDemo,
} = require("../utils/demoVisibility");
const { sanitizeEmployee } = require("./auth.service");
const { uploadAvatarImage, deleteAvatarImage } = require("./upload.service");

async function ensureDepartmentExists(departmentId) {
  if (!departmentId) return null;
  const exists = await Department.exists({ _id: departmentId });
  if (!exists) {
    throw new ApiError(404, "Department not found");
  }
  return departmentId;
}

async function listEmployees(query = {}, filter = {}, search = "", requester = null) {
  const { page, limit, skip } = parsePagination(query, {
    defaultLimit: 20,
    maxLimit: 100,
  });

  // Hide private non-demo administrator accounts from read-only demo sessions
  // without relying on hardcoded email exclusions.
  const mongoFilter = {
    ...filter,
    ...buildEmployeeVisibilityFilter(requester),
  };

  if (search) {
    const pattern = escapeRegex(search);
    mongoFilter.$or = [
      { name: { $regex: pattern, $options: "i" } },
      { email: { $regex: pattern, $options: "i" } },
      { jobTitle: { $regex: pattern, $options: "i" } },
    ];
  }

  const [employees, total] = await Promise.all([
    Employee.find(mongoFilter)
      .populate("department", "name description manager")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Employee.countDocuments(mongoFilter),
  ]);

  return {
    employees: employees.map(sanitizeEmployee),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function createEmployee(data) {
  const existing = await Employee.findOne({ email: data.email }).select("_id");
  if (existing) {
    throw new ApiError(409, "An employee with this email already exists");
  }

  if (data.department) {
    await ensureDepartmentExists(data.department);
  }

  const employee = await Employee.create({
    name: data.name,
    email: data.email,
    password: data.password,
    role: data.role,
    jobTitle: data.jobTitle,
    bio: data.bio,
    department: data.department,
    ...(data.joiningDate ? { joiningDate: data.joiningDate } : {}),
    status: "active",
    mustChangePassword: true,
  });

  const populated = await Employee.findById(employee._id).populate(
    "department",
    "name description manager"
  );

  return sanitizeEmployee(populated);
}

async function getEmployeeById(employeeId, requester) {
  assertValidObjectId(employeeId, "employee id");

  const isAdmin = requester.role === "admin";
  const isSelf = requester._id.toString() === employeeId;

  if (!isAdmin && !isSelf) {
    throw new ApiError(403, "Access denied. You can only view your own profile");
  }

  const employee = await Employee.findById(employeeId).populate(
    "department",
    "name description manager"
  );

  if (!employee) {
    throw new ApiError(404, "Employee not found");
  }

  if (shouldHideUserFromDemo(employee, requester)) {
    throw new ApiError(403, "Access denied to non-demo administrator account");
  }

  return sanitizeEmployee(employee);
}

async function updateEmployeeByAdmin(employeeId, updates) {
  assertValidObjectId(employeeId, "employee id");

  const existing = await Employee.findById(employeeId);
  if (!existing) {
    throw new ApiError(404, "Employee not found");
  }

  if (updates.department !== undefined && updates.department !== null) {
    await ensureDepartmentExists(updates.department);
  }

  const previousRole = existing.role;
  const previousStatus = existing.status;
  const previousDepartment = existing.department
    ? existing.department.toString()
    : null;

  const nextRole = updates.role !== undefined ? updates.role : previousRole;
  const nextStatus =
    updates.status !== undefined ? updates.status : previousStatus;
  const nextDepartment =
    updates.department !== undefined
      ? updates.department
        ? updates.department.toString()
        : null
      : previousDepartment;

  const removesActiveAdmin =
    previousRole === "admin" &&
    previousStatus === "active" &&
    (nextRole !== "admin" || nextStatus !== "active");

  if (removesActiveAdmin) {
    const otherActiveAdmins = await Employee.countDocuments({
      _id: { $ne: employeeId },
      role: "admin",
      status: "active",
      isDemo: { $ne: true },
    });
    if (otherActiveAdmins === 0) {
      throw new ApiError(
        409,
        "Cannot deactivate or demote the last active administrator"
      );
    }
  }

  const updateSet = { ...updates };
  const updateOp = { $set: updateSet };

  // Invalidate stored refresh session and bump tokenVersion whenever an account
  // is deactivated so old access tokens cannot revive after reactivation.
  if (nextStatus === "inactive" && previousStatus !== "inactive") {
    updateSet.refreshTokenHash = "";
    updateOp.$inc = { tokenVersion: 1 };
  }

  const updated = await Employee.findByIdAndUpdate(
    employeeId,
    updateOp,
    { returnDocument: "after", runValidators: true }
  ).populate("department", "name description manager");

  // Guard against concurrent deactivation/demotion of the last active admins
  // without requiring a MongoDB replica-set transaction.
  if (removesActiveAdmin) {
    const remainingActiveAdmins = await Employee.countDocuments({
      role: "admin",
      status: "active",
      isDemo: { $ne: true },
    });
    if (remainingActiveAdmins === 0) {
      await Employee.findByIdAndUpdate(employeeId, {
        $set: { role: previousRole, status: previousStatus },
      });
      throw new ApiError(
        409,
        "Cannot deactivate or demote the last active administrator"
      );
    }
  }

  // Clear invalid manager references if the employee was deactivated or moved.
  const shouldClearManager =
    (nextStatus === "inactive" && previousStatus !== "inactive") ||
    previousDepartment !== nextDepartment;

  if (shouldClearManager) {
    await Department.updateMany(
      { manager: employeeId },
      { $set: { manager: null } }
    );
  }

  return sanitizeEmployee(updated);
}

async function updateOwnProfile(employeeId, updates) {
  const updated = await Employee.findByIdAndUpdate(
    employeeId,
    { $set: updates },
    { returnDocument: "after", runValidators: true }
  ).populate("department", "name description manager");

  if (!updated) {
    throw new ApiError(404, "Employee not found");
  }

  return sanitizeEmployee(updated);
}

async function updateOwnAvatar(employeeId, file, imagekitConfig) {
  const current = await Employee.findById(employeeId).select("+avatarFileId");
  if (!current) {
    throw new ApiError(404, "Employee not found");
  }

  const previousFileId = current.avatarFileId || "";

  // Upload and persist the new image BEFORE deleting the old file so a failed
  // upload or DB write never leaves the user without an existing avatar.
  const uploaded = await uploadAvatarImage(file, imagekitConfig);

  let updated;
  try {
    updated = await Employee.findByIdAndUpdate(
      employeeId,
      { $set: { avatar: uploaded.url, avatarFileId: uploaded.fileId } },
      { returnDocument: "after" }
    ).populate("department", "name description manager");
  } catch (err) {
    await deleteAvatarImage(uploaded.fileId, imagekitConfig);
    throw err;
  }

  if (previousFileId && previousFileId !== uploaded.fileId) {
    await deleteAvatarImage(previousFileId, imagekitConfig);
  }

  return sanitizeEmployee(updated);
}

module.exports = {
  listEmployees,
  createEmployee,
  getEmployeeById,
  updateEmployeeByAdmin,
  updateOwnProfile,
  updateOwnAvatar,
};
