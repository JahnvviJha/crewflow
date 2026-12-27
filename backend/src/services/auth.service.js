const bcrypt = require("bcrypt");
const Employee = require("../models/employee.model");
const ApiError = require("../utils/ApiError");
const {
  generateAccessToken,
  generateDemoAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require("../utils/token");

function sanitizeEmployee(employee) {
  const plain =
    typeof employee.toJSON === "function" ? employee.toJSON() : { ...employee };
  delete plain.password;
  delete plain.refreshTokenHash;
  delete plain.avatarFileId;
  delete plain.tokenVersion;
  delete plain.__v;
  plain.isDemo = Boolean(plain.isDemo);
  return plain;
}

async function login({ email, password }, config) {
  const employee = await Employee.findOne({ email })
    .select("+password +refreshTokenHash")
    .populate("department", "name description manager");

  if (!employee) {
    throw new ApiError(401, "Invalid email or password");
  }

  const isPasswordValid = await employee.comparePassword(password);
  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid email or password");
  }

  // Checked after password verification to avoid leaking which emails are inactive.
  if (employee.status !== "active") {
    throw new ApiError(
      403,
      "Account is inactive. Please contact an administrator"
    );
  }

  if (employee.isDemo) {
    throw new ApiError(
      403,
      "Demo accounts must sign in using the read-only demo buttons"
    );
  }

  const accessToken = generateAccessToken(employee, config);
  const refreshToken = generateRefreshToken(employee, config);

  employee.refreshTokenHash = hashToken(refreshToken);
  await employee.save();

  return {
    employee: sanitizeEmployee(employee),
    accessToken,
    refreshToken,
  };
}

/**
 * Issues a short-lived, read-only, access-only demo JWT without writing to
 * MongoDB so concurrent demo visitors never invalidate each other's sessions.
 */
async function demoLogin(role, config) {
  if (!config.demoMode?.enabled) {
    throw new ApiError(503, "Demo mode is currently disabled");
  }

  const configuredEmail =
    role === "admin"
      ? config.demoMode.adminEmail
      : config.demoMode.employeeEmail;

  if (!configuredEmail) {
    throw new ApiError(503, `Demo ${role} account is not configured`);
  }

  const employee = await Employee.findOne({
    email: configuredEmail,
    isDemo: true,
    status: "active",
  }).populate("department", "name description manager");

  if (!employee) {
    throw new ApiError(503, `Demo ${role} account is unavailable`);
  }

  if (employee.role !== role) {
    throw new ApiError(503, `Demo ${role} account configuration mismatch`);
  }

  if (employee.mustChangePassword) {
    throw new ApiError(503, `Demo ${role} account requires setup`);
  }

  const accessToken = generateDemoAccessToken(employee, config);

  return {
    employee: sanitizeEmployee(employee),
    accessToken,
  };
}

async function refreshSession(rawRefreshToken, config) {
  if (!rawRefreshToken) {
    throw new ApiError(401, "Refresh token is required");
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken, config.refreshTokenSecret);
  } catch {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const incomingHash = hashToken(rawRefreshToken);

  // Build next refresh token before the atomic swap so rotation succeeds for
  // at most one concurrent caller presenting the same incoming token.
  const nextRefreshToken = generateRefreshToken(
    { _id: decoded.sub },
    config
  );
  const nextHash = hashToken(nextRefreshToken);

  const rotatedEmployee = await Employee.findOneAndUpdate(
    {
      _id: decoded.sub,
      status: "active",
      isDemo: { $ne: true },
      refreshTokenHash: incomingHash,
    },
    { $set: { refreshTokenHash: nextHash } },
    { returnDocument: "after" }
  ).populate("department", "name description manager");

  if (!rotatedEmployee) {
    const existing = await Employee.findById(decoded.sub).select(
      "status isDemo refreshTokenHash"
    );

    if (!existing) {
      throw new ApiError(401, "Account not found");
    }
    if (existing.isDemo) {
      throw new ApiError(403, "Demo sessions do not support refresh tokens");
    }
    if (existing.status !== "active") {
      throw new ApiError(
        403,
        "Account is inactive. Please contact an administrator"
      );
    }
    throw new ApiError(
      401,
      "Refresh token is invalid or has already been used"
    );
  }

  const newAccessToken = generateAccessToken(rotatedEmployee, config);

  return {
    employee: sanitizeEmployee(rotatedEmployee),
    accessToken: newAccessToken,
    refreshToken: nextRefreshToken,
  };
}

async function logout(rawRefreshToken, config) {
  if (!rawRefreshToken) {
    return;
  }

  try {
    const decoded = verifyRefreshToken(
      rawRefreshToken,
      config.refreshTokenSecret
    );
    const incomingHash = hashToken(rawRefreshToken);

    // Clear only if this cookie still matches the active stored token so an
    // older stale token cannot wipe out a newer session.
    await Employee.findOneAndUpdate(
      { _id: decoded.sub, refreshTokenHash: incomingHash },
      { $set: { refreshTokenHash: "" } }
    );
  } catch {
    // Expired or invalid cookies should still be cleared gracefully on logout.
  }
}

async function changePassword(
  employeeId,
  { currentPassword, newPassword },
  config
) {
  const employee = await Employee.findById(employeeId)
    .select("+password +refreshTokenHash")
    .populate("department", "name description manager");

  if (!employee) {
    throw new ApiError(404, "Account not found");
  }

  if (employee.status !== "active") {
    throw new ApiError(
      403,
      "Account is inactive. Please contact an administrator"
    );
  }

  const matchesCurrent = await employee.comparePassword(currentPassword);
  if (!matchesCurrent) {
    throw new ApiError(401, "Current password is incorrect");
  }

  if (newPassword === currentPassword) {
    throw new ApiError(
      400,
      "New password must be different from the current password"
    );
  }

  const previousPasswordHash = employee.password;
  const newPasswordHash = await bcrypt.hash(newPassword, 10);
  const passwordChangedAt = new Date();

  const tokenCandidate = {
    _id: employee._id,
    role: employee.role,
    passwordChangedAt,
    tokenVersion: employee.tokenVersion || 0,
  };
  const accessToken = generateAccessToken(tokenCandidate, config);
  const refreshToken = generateRefreshToken(tokenCandidate, config);

  // Compare-and-swap on the previous hash so concurrent password-change calls
  // cannot silently overwrite each other.
  const updated = await Employee.findOneAndUpdate(
    {
      _id: employeeId,
      status: "active",
      password: previousPasswordHash,
    },
    {
      $set: {
        password: newPasswordHash,
        mustChangePassword: false,
        passwordChangedAt,
        refreshTokenHash: hashToken(refreshToken),
      },
    },
    { returnDocument: "after" }
  ).populate("department", "name description manager");

  if (!updated) {
    throw new ApiError(
      409,
      "Password was already updated or account state changed. Please retry."
    );
  }

  return {
    employee: sanitizeEmployee(updated),
    accessToken,
    refreshToken,
  };
}

module.exports = {
  sanitizeEmployee,
  login,
  demoLogin,
  refreshSession,
  logout,
  changePassword,
};
