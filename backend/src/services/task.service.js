const Task = require("../models/task.model");
const TaskComment = require("../models/taskComment.model");
const TaskActivity = require("../models/taskActivity.model");
const Employee = require("../models/employee.model");
const ApiError = require("../utils/ApiError");
const { escapeRegex } = require("../utils/regex");
const { assertValidObjectId, parsePagination } = require("../utils/validation");
const { shouldHideUserFromDemo } = require("../utils/demoVisibility");
const {
  formatDateValue,
  recordActivity,
  recordActivities,
  listTaskActivities,
} = require("./activity.service");

const KANBAN_LIMIT_PER_COLUMN = 100;

const TASK_POPULATE = [
  {
    path: "assignedTo",
    select: "name jobTitle avatar status role isDemo department",
    populate: { path: "department", select: "name" },
  },
  {
    path: "createdBy",
    select: "name jobTitle avatar role status isDemo",
  },
];

/**
 * Shared UTC start-of-day boundary so a task due today is not marked overdue
 * until the next calendar day across list, Kanban, analytics, and dashboard.
 */
function getStartOfTodayUTC(referenceDate = new Date()) {
  return new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate()
    )
  );
}

function isTaskOverdue(task, startOfToday = getStartOfTodayUTC()) {
  if (!task || task.status === "completed" || !task.dueDate) {
    return false;
  }
  const due = task.dueDate instanceof Date ? task.dueDate : new Date(task.dueDate);
  return !Number.isNaN(due.getTime()) && due < startOfToday;
}

function sanitizeUserSummary(user, requester = null) {
  if (!user || typeof user !== "object" || !user._id) {
    return null;
  }
  if (shouldHideUserFromDemo(user, requester)) {
    return null;
  }
  return {
    _id: user._id,
    name: user.name,
    jobTitle: user.jobTitle || "",
    avatar: user.avatar || "",
    role: user.role,
    status: user.status,
  };
}

function serializeTask(task, startOfToday = getStartOfTodayUTC(), requester = null) {
  const assignee = task.assignedTo;
  const dept =
    assignee &&
    typeof assignee === "object" &&
    assignee.department &&
    typeof assignee.department === "object" &&
    assignee.department._id &&
    !shouldHideUserFromDemo(assignee, requester)
      ? { _id: assignee.department._id, name: assignee.department.name }
      : null;

  return {
    _id: task._id,
    title: task.title,
    description: task.description || "",
    status: task.status,
    priority: task.priority,
    assignedTo: sanitizeUserSummary(assignee, requester),
    assigneeInactive: Boolean(
      assignee && !shouldHideUserFromDemo(assignee, requester) && assignee.status === "inactive"
    ),
    // Derived from current employee department membership (not historical).
    department: dept,
    createdBy: sanitizeUserSummary(task.createdBy, requester),
    dueDate: task.dueDate || null,
    completedAt: task.completedAt || null,
    isOverdue: isTaskOverdue(task, startOfToday),
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

async function assertActiveAssignee(employeeId) {
  const employee = await Employee.findById(employeeId).select("name status");
  if (!employee) {
    throw new ApiError(404, "Assigned employee not found");
  }
  if (employee.status !== "active") {
    throw new ApiError(400, "Tasks can only be assigned to active employees");
  }
  return employee;
}

function assertTaskAccess(task, requester) {
  if (requester.role === "admin") {
    return;
  }
  const assigneeId =
    task.assignedTo && task.assignedTo._id
      ? task.assignedTo._id.toString()
      : task.assignedTo?.toString();
  if (!assigneeId || assigneeId !== requester._id.toString()) {
    throw new ApiError(
      403,
      "Access denied. You can only access tasks assigned to you"
    );
  }
}

async function getAuthorizedTaskDocument(taskId, requester) {
  assertValidObjectId(taskId, "task id");
  const task = await Task.findById(taskId);
  if (!task) {
    throw new ApiError(404, "Task not found");
  }
  assertTaskAccess(task, requester);
  return task;
}

async function getInactiveEmployeeIds() {
  const rows = await Employee.find({ status: "inactive" }).select("_id").lean();
  return rows.map((row) => row._id);
}

async function computeTaskSummary(baseMatch, { includeInactiveCount = false } = {}) {
  const startOfToday = getStartOfTodayUTC();

  const queries = [
    Task.countDocuments(baseMatch),
    Task.countDocuments({ ...baseMatch, status: "todo" }),
    Task.countDocuments({ ...baseMatch, status: "in-progress" }),
    Task.countDocuments({ ...baseMatch, status: "completed" }),
    Task.countDocuments({ ...baseMatch, priority: "low" }),
    Task.countDocuments({ ...baseMatch, priority: "medium" }),
    Task.countDocuments({ ...baseMatch, priority: "high" }),
    Task.countDocuments({
      ...baseMatch,
      status: { $ne: "completed" },
      dueDate: { $ne: null, $lt: startOfToday },
    }),
  ];

  if (includeInactiveCount) {
    queries.push(
      getInactiveEmployeeIds().then((ids) =>
        ids.length === 0
          ? 0
          : Task.countDocuments({ ...baseMatch, assignedTo: { $in: ids } })
      )
    );
  }

  const results = await Promise.all(queries);
  const [total, todo, inProgress, completed, low, medium, high, overdue] = results;
  const pending = todo + inProgress;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    pending,
    overdue,
    completionRate,
    byStatus: { todo, inProgress, completed },
    byPriority: { low, medium, high },
    ...(includeInactiveCount ? { inactiveAssigneeTasks: results[8] } : {}),
  };
}

async function listTasks(query, parsed, requester) {
  const { page, limit, skip } = parsePagination(query, {
    defaultLimit: 10,
    maxLimit: 100,
  });

  const startOfToday = getStartOfTodayUTC();
  const mongoFilter = { ...parsed.filter };

  if (parsed.search) {
    const pattern = escapeRegex(parsed.search);
    mongoFilter.$or = [
      { title: { $regex: pattern, $options: "i" } },
      { description: { $regex: pattern, $options: "i" } },
    ];
  }

  if (parsed.overdue === true) {
    mongoFilter.status = mongoFilter.status
      ? mongoFilter.status
      : { $ne: "completed" };
    if (mongoFilter.status === "completed") {
      // Completed tasks are never overdue.
      return {
        tasks: [],
        pagination: { total: 0, page, limit, totalPages: 0 },
      };
    }
    mongoFilter.dueDate = { $ne: null, $lt: startOfToday };
  } else if (parsed.overdue === false) {
    const notOverdueCondition = [
      { status: "completed" },
      { dueDate: null },
      { dueDate: { $gte: startOfToday } },
    ];
    mongoFilter.$and = mongoFilter.$and
      ? [...mongoFilter.$and, { $or: notOverdueCondition }]
      : [{ $or: notOverdueCondition }];
  }

  if (requester.role === "admin") {
    if (parsed.inactiveAssignee) {
      const inactiveIds = await getInactiveEmployeeIds();
      mongoFilter.assignedTo = parsed.assignedTo
        ? inactiveIds.some((id) => id.toString() === parsed.assignedTo)
          ? parsed.assignedTo
          : { $in: [] }
        : { $in: inactiveIds };
    } else if (parsed.assignedTo) {
      mongoFilter.assignedTo = parsed.assignedTo;
    }
  } else {
    // Applied LAST so employees can never override ownership via query params.
    mongoFilter.assignedTo = requester._id;
  }

  const sortSpec = { [parsed.sortBy]: parsed.sortOrder, _id: -1 };

  const [tasks, total] = await Promise.all([
    Task.find(mongoFilter)
      .populate(TASK_POPULATE)
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .lean(),
    Task.countDocuments(mongoFilter),
  ]);

  return {
    tasks: tasks.map((task) => serializeTask(task, startOfToday, requester)),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function getKanbanTasks(requester) {
  const startOfToday = getStartOfTodayUTC();
  const baseMatch =
    requester.role === "admin" ? {} : { assignedTo: requester._id };

  const [todo, inProgress, completed] = await Promise.all([
    Task.find({ ...baseMatch, status: "todo" })
      .populate(TASK_POPULATE)
      .sort({ createdAt: -1 })
      .limit(KANBAN_LIMIT_PER_COLUMN)
      .lean(),
    Task.find({ ...baseMatch, status: "in-progress" })
      .populate(TASK_POPULATE)
      .sort({ createdAt: -1 })
      .limit(KANBAN_LIMIT_PER_COLUMN)
      .lean(),
    Task.find({ ...baseMatch, status: "completed" })
      .populate(TASK_POPULATE)
      .sort({ completedAt: -1, createdAt: -1 })
      .limit(KANBAN_LIMIT_PER_COLUMN)
      .lean(),
  ]);

  return {
    todo: todo.map((t) => serializeTask(t, startOfToday, requester)),
    inProgress: inProgress.map((t) => serializeTask(t, startOfToday, requester)),
    completed: completed.map((t) => serializeTask(t, startOfToday, requester)),
    limitPerColumn: KANBAN_LIMIT_PER_COLUMN,
  };
}

async function getTaskAnalytics(requester) {
  const isAdmin = requester.role === "admin";
  const baseMatch = isAdmin ? {} : { assignedTo: requester._id };
  return computeTaskSummary(baseMatch, { includeInactiveCount: isAdmin });
}

async function createTask(data, actor) {
  const assignee = await assertActiveAssignee(data.assignedTo);

  const task = await Task.create({
    title: data.title,
    description: data.description,
    status: data.status,
    priority: data.priority,
    assignedTo: data.assignedTo,
    createdBy: actor._id,
    dueDate: data.dueDate,
    completedAt: data.status === "completed" ? new Date() : null,
  });

  await recordActivity({
    task: task._id,
    actor: actor._id,
    action: "created",
    field: "assignedTo",
    fromValue: "",
    toValue: assignee.name,
  });

  const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
  return serializeTask(populated);
}

async function getTaskById(taskId, requester) {
  assertValidObjectId(taskId, "task id");
  const task = await Task.findById(taskId).populate(TASK_POPULATE).lean();
  if (!task) {
    throw new ApiError(404, "Task not found");
  }
  assertTaskAccess(task, requester);
  return serializeTask(task, getStartOfTodayUTC(), requester);
}

async function updateTask(taskId, updates, actor) {
  assertValidObjectId(taskId, "task id");
  const task = await Task.findById(taskId);
  if (!task) {
    throw new ApiError(404, "Task not found");
  }

  const activities = [];

  if (updates.title !== undefined && updates.title !== task.title) {
    activities.push({
      task: task._id,
      actor: actor._id,
      action: "updated",
      field: "title",
      fromValue: task.title,
      toValue: updates.title,
    });
    task.title = updates.title;
  }

  if (
    updates.description !== undefined &&
    updates.description !== task.description
  ) {
    activities.push({
      task: task._id,
      actor: actor._id,
      action: "updated",
      field: "description",
      fromValue: "",
      toValue: "Description updated",
    });
    task.description = updates.description;
  }

  if (updates.priority !== undefined && updates.priority !== task.priority) {
    activities.push({
      task: task._id,
      actor: actor._id,
      action: "priority_changed",
      field: "priority",
      fromValue: task.priority,
      toValue: updates.priority,
    });
    task.priority = updates.priority;
  }

  if (updates.status !== undefined && updates.status !== task.status) {
    activities.push({
      task: task._id,
      actor: actor._id,
      action: "status_changed",
      field: "status",
      fromValue: task.status,
      toValue: updates.status,
    });
    task.status = updates.status;
    task.completedAt = updates.status === "completed" ? new Date() : null;
  }

  if (updates.dueDate !== undefined) {
    const prevDateStr = formatDateValue(task.dueDate);
    const nextDateStr = formatDateValue(updates.dueDate);
    if (prevDateStr !== nextDateStr) {
      activities.push({
        task: task._id,
        actor: actor._id,
        action: "due_date_changed",
        field: "dueDate",
        fromValue: prevDateStr,
        toValue: nextDateStr,
      });
      task.dueDate = updates.dueDate;
    }
  }

  if (
    updates.assignedTo !== undefined &&
    updates.assignedTo !== task.assignedTo.toString()
  ) {
    const [prevEmployee, nextEmployee] = await Promise.all([
      Employee.findById(task.assignedTo).select("name").lean(),
      assertActiveAssignee(updates.assignedTo),
    ]);
    activities.push({
      task: task._id,
      actor: actor._id,
      action: "reassigned",
      field: "assignedTo",
      fromValue: prevEmployee ? prevEmployee.name : "",
      toValue: nextEmployee.name,
    });
    task.assignedTo = updates.assignedTo;
  }

  if (activities.length > 0) {
    await task.save();
    await recordActivities(activities);
  }

  const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
  return serializeTask(populated);
}

async function updateTaskStatus(taskId, status, requester) {
  const task = await getAuthorizedTaskDocument(taskId, requester);

  if (task.status !== status) {
    const previousStatus = task.status;
    task.status = status;
    task.completedAt = status === "completed" ? new Date() : null;
    await task.save();

    await recordActivity({
      task: task._id,
      actor: requester._id,
      action: "status_changed",
      field: "status",
      fromValue: previousStatus,
      toValue: status,
    });
  }

  const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
  return serializeTask(populated);
}

async function assignTask(taskId, assignedTo, actor) {
  assertValidObjectId(taskId, "task id");
  const task = await Task.findById(taskId);
  if (!task) {
    throw new ApiError(404, "Task not found");
  }

  if (task.assignedTo.toString() !== assignedTo) {
    const [prevEmployee, nextEmployee] = await Promise.all([
      Employee.findById(task.assignedTo).select("name").lean(),
      assertActiveAssignee(assignedTo),
    ]);
    task.assignedTo = assignedTo;
    await task.save();

    await recordActivity({
      task: task._id,
      actor: actor._id,
      action: "reassigned",
      field: "assignedTo",
      fromValue: prevEmployee ? prevEmployee.name : "",
      toValue: nextEmployee.name,
    });
  }

  const populated = await Task.findById(task._id).populate(TASK_POPULATE).lean();
  return serializeTask(populated);
}

async function deleteTask(taskId) {
  assertValidObjectId(taskId, "task id");

  // Delete parent first so it immediately disappears from API access, then
  // clean up task-scoped comments and activities. (Standalone MongoDB has no
  // multi-document transactions.)
  const deleted = await Task.findByIdAndDelete(taskId);
  if (!deleted) {
    throw new ApiError(404, "Task not found");
  }

  await Promise.all([
    TaskComment.deleteMany({ task: taskId }),
    TaskActivity.deleteMany({ task: taskId }),
  ]);

  return { deletedId: taskId };
}

async function getActivitiesForTask(taskId, query, requester) {
  await getAuthorizedTaskDocument(taskId, requester);
  const { page, limit, skip } = parsePagination(query, {
    defaultLimit: 50,
    maxLimit: 100,
  });

  const { activities, total } = await listTaskActivities(taskId, {
    skip,
    limit,
    requester,
  });
  return {
    activities,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

module.exports = {
  TASK_POPULATE,
  getStartOfTodayUTC,
  isTaskOverdue,
  serializeTask,
  assertTaskAccess,
  getAuthorizedTaskDocument,
  computeTaskSummary,
  getInactiveEmployeeIds,
  listTasks,
  getKanbanTasks,
  getTaskAnalytics,
  createTask,
  getTaskById,
  updateTask,
  updateTaskStatus,
  assignTask,
  deleteTask,
  getActivitiesForTask,
};
