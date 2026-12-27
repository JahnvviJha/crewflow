const ApiError = require("../utils/ApiError");
const { isValidObjectId } = require("../utils/validation");

const ALLOWED_CREATE_FIELDS = new Set(["name", "description", "manager"]);
const ALLOWED_UPDATE_FIELDS = new Set(["name", "description", "manager"]);

function findUnexpectedFields(body, allowedSet) {
  return Object.keys(body || {}).filter((key) => !allowedSet.has(key));
}

function validateCreateDepartmentInput(body = {}) {
  const errors = [];
  const unexpected = findUnexpectedFields(body, ALLOWED_CREATE_FIELDS);
  if (unexpected.length > 0) {
    throw new ApiError(
      400,
      `Unexpected field(s): ${unexpected.join(", ")}`
    );
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    errors.push({ field: "name", message: "Department name is required" });
  } else if (name.length < 2 || name.length > 80) {
    errors.push({
      field: "name",
      message: "Department name must be between 2 and 80 characters",
    });
  }

  const description =
    body.description === undefined
      ? ""
      : typeof body.description === "string"
        ? body.description.trim()
        : null;

  if (description === null) {
    errors.push({
      field: "description",
      message: "Description must be a string",
    });
  } else if (description.length > 400) {
    errors.push({
      field: "description",
      message: "Description must be at most 400 characters",
    });
  }

  if (body.manager !== undefined && body.manager !== null && body.manager !== "") {
    if (!isValidObjectId(body.manager)) {
      errors.push({ field: "manager", message: "Invalid manager id" });
    } else {
      // A manager must already be an active employee inside this department,
      // which cannot be true before the department exists.
      errors.push({
        field: "manager",
        message:
          "Cannot assign a manager during department creation. Create the department, assign an employee, then set the manager.",
      });
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return { name, description, manager: null };
}

function validateUpdateDepartmentInput(body = {}) {
  const unexpected = findUnexpectedFields(body, ALLOWED_UPDATE_FIELDS);
  if (unexpected.length > 0) {
    throw new ApiError(
      400,
      `Unexpected field(s): ${unexpected.join(", ")}`
    );
  }

  const updates = {};
  const errors = [];

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 80) {
      errors.push({
        field: "name",
        message: "Department name must be between 2 and 80 characters",
      });
    } else {
      updates.name = name;
    }
  }

  if (body.description !== undefined) {
    if (typeof body.description !== "string") {
      errors.push({
        field: "description",
        message: "Description must be a string",
      });
    } else {
      const description = body.description.trim();
      if (description.length > 400) {
        errors.push({
          field: "description",
          message: "Description must be at most 400 characters",
        });
      } else {
        updates.description = description;
      }
    }
  }

  if (body.manager !== undefined) {
    if (body.manager === null || body.manager === "") {
      updates.manager = null;
    } else if (!isValidObjectId(body.manager)) {
      errors.push({ field: "manager", message: "Invalid manager id" });
    } else {
      updates.manager = body.manager;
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

module.exports = {
  validateCreateDepartmentInput,
  validateUpdateDepartmentInput,
};
