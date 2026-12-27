const ApiError = require("../utils/ApiError");
const { TASK_STATUSES, TASK_PRIORITIES } = require("../models/task.model");
const { isValidObjectId } = require("../utils/validation");

const CREATE_FIELDS = new Set([
  "title",
  "description",
  "status",
  "priority",
  "assignedTo",
  "dueDate",
]);

const UPDATE_FIELDS = new Set([
  "title",
  "description",
  "status",
  "priority",
  "assignedTo",
  "dueDate",
]);

const STATUS_ONLY_FIELDS = new Set(["status"]);
const ASSIGN_ONLY_FIELDS = new Set(["assignedTo"]);
const ALLOWED_SORT_FIELDS = new Set([
  "createdAt",
  "dueDate",
  "priority",
  "status",
  "title",
]);

function rejectUnexpectedFields(body, allowedSet, prefix = "Unexpected field(s)") {
  const unexpected = Object.keys(body || {}).filter((k) => !allowedSet.has(k));
  if (unexpected.length > 0) {
    throw new ApiError(400, `${prefix}: ${unexpected.join(", ")}`);
  }
}

function parseOptionalDueDate(rawValue, errors) {
  if (rawValue === null || rawValue === "") {
    return null;
  }
  const date = new Date(rawValue);
  if (Number.isNaN(date.getTime())) {
    errors.push({ field: "dueDate", message: "Invalid due date" });
    return undefined;
  }
  return date;
}

function validateCreateTaskInput(body = {}) {
  rejectUnexpectedFields(body, CREATE_FIELDS);
  const errors = [];

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (title.length < 2 || title.length > 120) {
    errors.push({
      field: "title",
      message: "Task title must be between 2 and 120 characters",
    });
  }

  const description =
    body.description === undefined
      ? ""
      : typeof body.description === "string"
        ? body.description.trim()
        : null;
  if (description === null || description.length > 1000) {
    errors.push({
      field: "description",
      message: "Description must be a string up to 1000 characters",
    });
  }

  const status = body.status === undefined ? "todo" : body.status;
  if (!TASK_STATUSES.includes(status)) {
    errors.push({
      field: "status",
      message: `Status must be one of: ${TASK_STATUSES.join(", ")}`,
    });
  }

  const priority = body.priority === undefined ? "medium" : body.priority;
  if (!TASK_PRIORITIES.includes(priority)) {
    errors.push({
      field: "priority",
      message: `Priority must be one of: ${TASK_PRIORITIES.join(", ")}`,
    });
  }

  if (!isValidObjectId(body.assignedTo)) {
    errors.push({
      field: "assignedTo",
      message: "A valid assigned employee id is required",
    });
  }

  let dueDate = null;
  if (body.dueDate !== undefined) {
    const parsed = parseOptionalDueDate(body.dueDate, errors);
    if (parsed !== undefined) {
      dueDate = parsed;
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return {
    title,
    description,
    status,
    priority,
    assignedTo: body.assignedTo,
    dueDate,
  };
}

function validateUpdateTaskInput(body = {}) {
  rejectUnexpectedFields(body, UPDATE_FIELDS);
  const updates = {};
  const errors = [];

  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (title.length < 2 || title.length > 120) {
      errors.push({
        field: "title",
        message: "Task title must be between 2 and 120 characters",
      });
    } else {
      updates.title = title;
    }
  }

  if (body.description !== undefined) {
    if (
      typeof body.description !== "string" ||
      body.description.trim().length > 1000
    ) {
      errors.push({
        field: "description",
        message: "Description must be a string up to 1000 characters",
      });
    } else {
      updates.description = body.description.trim();
    }
  }

  if (body.status !== undefined) {
    if (!TASK_STATUSES.includes(body.status)) {
      errors.push({
        field: "status",
        message: `Status must be one of: ${TASK_STATUSES.join(", ")}`,
      });
    } else {
      updates.status = body.status;
    }
  }

  if (body.priority !== undefined) {
    if (!TASK_PRIORITIES.includes(body.priority)) {
      errors.push({
        field: "priority",
        message: `Priority must be one of: ${TASK_PRIORITIES.join(", ")}`,
      });
    } else {
      updates.priority = body.priority;
    }
  }

  if (body.assignedTo !== undefined) {
    if (!isValidObjectId(body.assignedTo)) {
      errors.push({
        field: "assignedTo",
        message: "Invalid assigned employee id",
      });
    } else {
      updates.assignedTo = body.assignedTo;
    }
  }

  if (body.dueDate !== undefined) {
    const parsed = parseOptionalDueDate(body.dueDate, errors);
    if (parsed !== undefined) {
      updates.dueDate = parsed;
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one field to update");
  }

  return updates;
}

function validateStatusUpdateInput(body = {}) {
  rejectUnexpectedFields(
    body,
    STATUS_ONLY_FIELDS,
    "Only status can be updated via this endpoint"
  );

  if (!TASK_STATUSES.includes(body.status)) {
    throw new ApiError(
      400,
      `Status must be one of: ${TASK_STATUSES.join(", ")}`
    );
  }

  return { status: body.status };
}

function validateAssignTaskInput(body = {}) {
  rejectUnexpectedFields(body, ASSIGN_ONLY_FIELDS);

  if (!isValidObjectId(body.assignedTo)) {
    throw new ApiError(400, "A valid assigned employee id is required");
  }

  return { assignedTo: body.assignedTo };
}

function validateListTasksQuery(query = {}) {
  const errors = [];
  const filter = {};

  if (query.status !== undefined && query.status !== "") {
    if (!TASK_STATUSES.includes(query.status)) {
      errors.push({
        field: "status",
        message: `Status must be one of: ${TASK_STATUSES.join(", ")}`,
      });
    } else {
      filter.status = query.status;
    }
  }

  if (query.priority !== undefined && query.priority !== "") {
    if (!TASK_PRIORITIES.includes(query.priority)) {
      errors.push({
        field: "priority",
        message: `Priority must be one of: ${TASK_PRIORITIES.join(", ")}`,
      });
    } else {
      filter.priority = query.priority;
    }
  }

  let assignedTo = "";
  if (query.assignedTo !== undefined && query.assignedTo !== "") {
    if (!isValidObjectId(query.assignedTo)) {
      errors.push({ field: "assignedTo", message: "Invalid assignee id" });
    } else {
      assignedTo = query.assignedTo;
    }
  }

  let overdue = null;
  if (query.overdue !== undefined && query.overdue !== "") {
    if (query.overdue === "true") overdue = true;
    else if (query.overdue === "false") overdue = false;
    else {
      errors.push({
        field: "overdue",
        message: "Overdue must be true or false",
      });
    }
  }

  let inactiveAssignee = false;
  if (query.inactiveAssignee !== undefined && query.inactiveAssignee !== "") {
    if (query.inactiveAssignee === "true") inactiveAssignee = true;
    else if (query.inactiveAssignee !== "false") {
      errors.push({
        field: "inactiveAssignee",
        message: "inactiveAssignee must be true or false",
      });
    }
  }

  let sortBy = "createdAt";
  if (query.sortBy !== undefined && query.sortBy !== "") {
    if (!ALLOWED_SORT_FIELDS.has(query.sortBy)) {
      errors.push({
        field: "sortBy",
        message: `sortBy must be one of: ${Array.from(ALLOWED_SORT_FIELDS).join(", ")}`,
      });
    } else {
      sortBy = query.sortBy;
    }
  }

  let sortOrder = -1;
  if (query.sortOrder !== undefined && query.sortOrder !== "") {
    if (query.sortOrder === "asc") sortOrder = 1;
    else if (query.sortOrder === "desc") sortOrder = -1;
    else {
      errors.push({
        field: "sortOrder",
        message: "sortOrder must be asc or desc",
      });
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  const search = typeof query.search === "string" ? query.search.trim() : "";

  return {
    filter,
    assignedTo,
    overdue,
    inactiveAssignee,
    search,
    sortBy,
    sortOrder,
  };
}

module.exports = {
  validateCreateTaskInput,
  validateUpdateTaskInput,
  validateStatusUpdateInput,
  validateAssignTaskInput,
  validateListTasksQuery,
};
