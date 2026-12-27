const ApiError = require("../utils/ApiError");

const ALLOWED_CREATE_FIELDS = new Set(["body"]);

function validateCreateCommentInput(body = {}) {
  const unexpected = Object.keys(body || {}).filter(
    (key) => !ALLOWED_CREATE_FIELDS.has(key)
  );
  if (unexpected.length > 0) {
    throw new ApiError(400, `Unexpected field(s): ${unexpected.join(", ")}`);
  }

  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (!text) {
    throw new ApiError(400, "Validation failed", [
      { field: "body", message: "Comment cannot be empty" },
    ]);
  }
  if (text.length > 1000) {
    throw new ApiError(400, "Validation failed", [
      { field: "body", message: "Comment must be at most 1000 characters" },
    ]);
  }

  return { body: text };
}

module.exports = { validateCreateCommentInput };
