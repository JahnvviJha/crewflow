const ApiError = require("../utils/ApiError");

function notFoundHandler(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

function normalizeError(err) {
  if (err instanceof ApiError) {
    return err;
  }

  // Malformed JSON sent with Content-Type: application/json
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return new ApiError(400, "Invalid JSON payload");
  }

  if (err.type === "entity.too.large") {
    return new ApiError(413, "Request payload too large");
  }

  // Mongoose validation, ObjectId cast, and duplicate-key errors
  if (err.name === "ValidationError") {
    const errors = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new ApiError(400, "Validation failed", errors);
  }

  if (err.name === "CastError") {
    return new ApiError(400, `Invalid value for ${err.path}`);
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const label = fields.length ? fields.join(", ") : "field";
    return new ApiError(409, `Duplicate value for ${label}`);
  }

  if (
    err.name === "JsonWebTokenError" ||
    err.name === "TokenExpiredError"
  ) {
    return new ApiError(401, "Invalid or expired token");
  }

  return new ApiError(
    err.statusCode || 500,
    err.statusCode && err.statusCode < 500
      ? err.message
      : "Internal server error"
  );
}

function createErrorHandler({ isProduction = false, silent = false } = {}) {
  // Express identifies error handlers by the 4-argument signature.
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    const normalized = normalizeError(err);

    if (!silent && normalized.statusCode >= 500) {
      console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
    }

    const payload = {
      success: false,
      statusCode: normalized.statusCode,
      message:
        normalized.statusCode >= 500 && isProduction
          ? "Internal server error"
          : normalized.message,
    };

    if (normalized.errors) {
      payload.errors = normalized.errors;
    }

    res.status(normalized.statusCode).json(payload);
  };
}

module.exports = { notFoundHandler, createErrorHandler, normalizeError };
