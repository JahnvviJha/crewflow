const ApiError = require("../utils/ApiError");
const { validatePasswordRules } = require("../utils/validation");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateLoginInput(body = {}) {
  const errors = [];

  const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
  const email = rawEmail.toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (!email) {
    errors.push({ field: "email", message: "Email is required" });
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.push({ field: "email", message: "Please provide a valid email" });
  }

  if (!password) {
    errors.push({ field: "password", message: "Password is required" });
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return { email, password };
}

function validateChangePasswordInput(body = {}) {
  const errors = [];

  const currentPassword =
    typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword =
    typeof body.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword) {
    errors.push({
      field: "currentPassword",
      message: "Current password is required",
    });
  }

  const newPasswordErrors = validatePasswordRules(newPassword, "newPassword");
  errors.push(...newPasswordErrors);

  if (
    newPasswordErrors.length === 0 &&
    currentPassword &&
    newPassword === currentPassword
  ) {
    errors.push({
      field: "newPassword",
      message: "New password must be different from the current password",
    });
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return { currentPassword, newPassword };
}

const ALLOWED_DEMO_ROLES = new Set(["admin", "employee"]);

function validateDemoLoginInput(body = {}) {
  const keys = Object.keys(body || {});
  const unexpected = keys.filter((k) => k !== "role");
  if (unexpected.length > 0) {
    throw new ApiError(400, `Unexpected field(s): ${unexpected.join(", ")}`);
  }

  const role = typeof body.role === "string" ? body.role.trim().toLowerCase() : "";
  if (!ALLOWED_DEMO_ROLES.has(role)) {
    throw new ApiError(400, "Role must be admin or employee");
  }

  return { role };
}

module.exports = {
  validateLoginInput,
  validateDemoLoginInput,
  validateChangePasswordInput,
};
