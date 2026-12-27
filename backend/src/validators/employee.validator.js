const ApiError = require("../utils/ApiError");
const { ROLES, STATUSES } = require("../models/employee.model");
const {
  isValidObjectId,
  validatePasswordRules,
} = require("../utils/validation");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CREATE_FIELDS = new Set([
  "name",
  "email",
  "temporaryPassword",
  "role",
  "jobTitle",
  "bio",
  "department",
  "joiningDate",
]);

const ADMIN_UPDATE_FIELDS = new Set([
  "name",
  "jobTitle",
  "bio",
  "department",
  "role",
  "status",
  "joiningDate",
]);

const SELF_UPDATE_FIELDS = new Set(["name", "bio"]);

function rejectUnexpectedFields(body, allowedSet, messagePrefix) {
  const unexpected = Object.keys(body || {}).filter((k) => !allowedSet.has(k));
  if (unexpected.length > 0) {
    throw new ApiError(400, `${messagePrefix}: ${unexpected.join(", ")}`);
  }
}

function parseOptionalDate(rawValue, fieldName, errors) {
  if (rawValue === null || rawValue === "") {
    return null;
  }
  const date = new Date(rawValue);
  if (Number.isNaN(date.getTime())) {
    errors.push({ field: fieldName, message: "Invalid date value" });
    return undefined;
  }
  return date;
}

function validateCreateEmployeeInput(body = {}) {
  rejectUnexpectedFields(body, CREATE_FIELDS, "Unexpected field(s)");

  const errors = [];

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    errors.push({
      field: "name",
      message: "Name must be between 2 and 80 characters",
    });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !EMAIL_PATTERN.test(email)) {
    errors.push({ field: "email", message: "Please provide a valid email" });
  }

  const temporaryPassword =
    typeof body.temporaryPassword === "string" ? body.temporaryPassword : "";
  errors.push(...validatePasswordRules(temporaryPassword, "temporaryPassword"));

  const role = body.role === undefined ? "employee" : body.role;
  if (!ROLES.includes(role)) {
    errors.push({
      field: "role",
      message: `Role must be one of: ${ROLES.join(", ")}`,
    });
  }

  const jobTitle =
    body.jobTitle === undefined
      ? ""
      : typeof body.jobTitle === "string"
        ? body.jobTitle.trim()
        : null;
  if (jobTitle === null || jobTitle.length > 80) {
    errors.push({
      field: "jobTitle",
      message: "Job title must be a string up to 80 characters",
    });
  }

  const bio =
    body.bio === undefined
      ? ""
      : typeof body.bio === "string"
        ? body.bio.trim()
        : null;
  if (bio === null || bio.length > 400) {
    errors.push({
      field: "bio",
      message: "Bio must be a string up to 400 characters",
    });
  }

  let department = null;
  if (
    body.department !== undefined &&
    body.department !== null &&
    body.department !== ""
  ) {
    if (!isValidObjectId(body.department)) {
      errors.push({ field: "department", message: "Invalid department id" });
    } else {
      department = body.department;
    }
  }

  let joiningDate = undefined;
  if (body.joiningDate !== undefined) {
    const parsed = parseOptionalDate(body.joiningDate, "joiningDate", errors);
    if (parsed) {
      joiningDate = parsed;
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return {
    name,
    email,
    password: temporaryPassword,
    role,
    jobTitle,
    bio,
    department,
    ...(joiningDate ? { joiningDate } : {}),
  };
}

function validateAdminUpdateEmployeeInput(body = {}) {
  rejectUnexpectedFields(body, ADMIN_UPDATE_FIELDS, "Unexpected field(s)");

  const updates = {};
  const errors = [];

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 80) {
      errors.push({
        field: "name",
        message: "Name must be between 2 and 80 characters",
      });
    } else {
      updates.name = name;
    }
  }

  if (body.jobTitle !== undefined) {
    if (typeof body.jobTitle !== "string" || body.jobTitle.trim().length > 80) {
      errors.push({
        field: "jobTitle",
        message: "Job title must be a string up to 80 characters",
      });
    } else {
      updates.jobTitle = body.jobTitle.trim();
    }
  }

  if (body.bio !== undefined) {
    if (typeof body.bio !== "string" || body.bio.trim().length > 400) {
      errors.push({
        field: "bio",
        message: "Bio must be a string up to 400 characters",
      });
    } else {
      updates.bio = body.bio.trim();
    }
  }

  if (body.department !== undefined) {
    if (body.department === null || body.department === "") {
      updates.department = null;
    } else if (!isValidObjectId(body.department)) {
      errors.push({ field: "department", message: "Invalid department id" });
    } else {
      updates.department = body.department;
    }
  }

  if (body.role !== undefined) {
    if (!ROLES.includes(body.role)) {
      errors.push({
        field: "role",
        message: `Role must be one of: ${ROLES.join(", ")}`,
      });
    } else {
      updates.role = body.role;
    }
  }

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) {
      errors.push({
        field: "status",
        message: `Status must be one of: ${STATUSES.join(", ")}`,
      });
    } else {
      updates.status = body.status;
    }
  }

  if (body.joiningDate !== undefined) {
    const parsed = parseOptionalDate(body.joiningDate, "joiningDate", errors);
    if (parsed !== undefined && parsed !== null) {
      updates.joiningDate = parsed;
    } else if (parsed === null) {
      errors.push({
        field: "joiningDate",
        message: "Joining date cannot be empty",
      });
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

function validateSelfUpdateInput(body = {}) {
  rejectUnexpectedFields(
    body,
    SELF_UPDATE_FIELDS,
    "Cannot update restricted field(s)"
  );

  const updates = {};
  const errors = [];

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 80) {
      errors.push({
        field: "name",
        message: "Name must be between 2 and 80 characters",
      });
    } else {
      updates.name = name;
    }
  }

  if (body.bio !== undefined) {
    if (typeof body.bio !== "string" || body.bio.trim().length > 400) {
      errors.push({
        field: "bio",
        message: "Bio must be a string up to 400 characters",
      });
    } else {
      updates.bio = body.bio.trim();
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

function validateListEmployeesQuery(query = {}) {
  const errors = [];
  const filter = {};

  if (query.role !== undefined && query.role !== "") {
    if (!ROLES.includes(query.role)) {
      errors.push({
        field: "role",
        message: `Role must be one of: ${ROLES.join(", ")}`,
      });
    } else {
      filter.role = query.role;
    }
  }

  if (query.status !== undefined && query.status !== "") {
    if (!STATUSES.includes(query.status)) {
      errors.push({
        field: "status",
        message: `Status must be one of: ${STATUSES.join(", ")}`,
      });
    } else {
      filter.status = query.status;
    }
  }

  if (query.department !== undefined && query.department !== "") {
    if (query.department === "unassigned") {
      filter.department = null;
    } else if (!isValidObjectId(query.department)) {
      errors.push({ field: "department", message: "Invalid department id" });
    } else {
      filter.department = query.department;
    }
  }

  const search = typeof query.search === "string" ? query.search.trim() : "";

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return { filter, search };
}

module.exports = {
  validateCreateEmployeeInput,
  validateAdminUpdateEmployeeInput,
  validateSelfUpdateInput,
  validateListEmployeesQuery,
};
