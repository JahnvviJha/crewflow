const mongoose = require("mongoose");
const ApiError = require("./ApiError");

const MAX_BCRYPT_BYTES = 72;

function isValidObjectId(value) {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value) &&
    mongoose.Types.ObjectId.isValid(value)
  );
}

function assertValidObjectId(value, label = "id") {
  if (!isValidObjectId(value)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return value;
}

function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const errors = [];

  let page = 1;
  if (query.page !== undefined && query.page !== "") {
    page = Number(query.page);
    if (!Number.isInteger(page) || page < 1) {
      errors.push({ field: "page", message: "Page must be a positive integer" });
    }
  }

  let limit = defaultLimit;
  if (query.limit !== undefined && query.limit !== "") {
    limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1) {
      errors.push({ field: "limit", message: "Limit must be a positive integer" });
    } else if (limit > maxLimit) {
      limit = maxLimit;
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

function validatePasswordRules(password, fieldName = "password") {
  const errors = [];

  if (!password) {
    errors.push({ field: fieldName, message: "Password is required" });
    return errors;
  }

  if (password.length < 8) {
    errors.push({
      field: fieldName,
      message: "Password must be at least 8 characters",
    });
  } else if (Buffer.byteLength(password, "utf8") > MAX_BCRYPT_BYTES) {
    // bcrypt silently truncates inputs longer than 72 UTF-8 bytes.
    errors.push({
      field: fieldName,
      message: "Password must be at most 72 bytes",
    });
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.push({
      field: fieldName,
      message: "Password must contain at least one letter and one number",
    });
  }

  return errors;
}

module.exports = {
  MAX_BCRYPT_BYTES,
  isValidObjectId,
  assertValidObjectId,
  parsePagination,
  validatePasswordRules,
};
