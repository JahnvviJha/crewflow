const Employee = require("../models/employee.model");
const ApiError = require("../utils/ApiError");
const { ACCESS_COOKIE_NAME } = require("../utils/cookies");
const { verifyAccessToken } = require("../utils/token");

function createAuthMiddleware(config) {
  return async (req, res, next) => {
    try {
      const accessToken = req.cookies?.[ACCESS_COOKIE_NAME];
      if (!accessToken) {
        return next(new ApiError(401, "Authentication required"));
      }

      const decoded = verifyAccessToken(accessToken, config.accessTokenSecret);

      const employee = await Employee.findById(decoded.sub).populate(
        "department",
        "name description manager"
      );

      if (!employee) {
        return next(new ApiError(401, "Account not found"));
      }

      if (employee.status !== "active") {
        return next(
          new ApiError(403, "Account is inactive. Please contact an administrator")
        );
      }

      // Immediately reject access tokens minted before password change or deactivation.
      const currentPwdAt = employee.passwordChangedAt
        ? employee.passwordChangedAt.getTime()
        : 0;
      const currentVersion = employee.tokenVersion || 0;
      if (
        (decoded.pwdAt || 0) !== currentPwdAt ||
        (decoded.ver ?? 0) !== currentVersion
      ) {
        return next(
          new ApiError(401, "Session invalidated. Please sign in again")
        );
      }

      req.employee = employee;
      return next();
    } catch (err) {
      if (
        err.name === "JsonWebTokenError" ||
        err.name === "TokenExpiredError"
      ) {
        return next(new ApiError(401, "Invalid or expired access token"));
      }
      return next(err);
    }
  };
}

/**
 * Blocks ordinary protected endpoints while the employee still has a temporary
 * password. Intentionally NOT mounted on /auth/me, /auth/change-password,
 * /auth/refresh, or /auth/logout.
 */
function requirePasswordChanged(req, res, next) {
  if (!req.employee) {
    return next(new ApiError(401, "Authentication required"));
  }

  if (req.employee.mustChangePassword) {
    return next(
      new ApiError(
        403,
        "Password change required before accessing this resource"
      )
    );
  }

  return next();
}

module.exports = { createAuthMiddleware, requirePasswordChanged };
