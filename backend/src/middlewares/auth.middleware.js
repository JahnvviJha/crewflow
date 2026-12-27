const Employee = require("../models/employee.model");
const ApiError = require("../utils/ApiError");
const { ACCESS_COOKIE_NAME } = require("../utils/cookies");
const { verifySessionToken } = require("../utils/token");

const SAFE_READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function createAuthMiddleware(config) {
  return async (req, res, next) => {
    try {
      const accessToken = req.cookies?.[ACCESS_COOKIE_NAME];
      if (!accessToken) {
        return next(new ApiError(401, "Authentication required"));
      }

      const { decoded, isDemoToken } = verifySessionToken(
        accessToken,
        config.accessTokenSecret
      );

      // Emergency kill switch: disabling DEMO_MODE_ENABLED immediately blocks
      // already-issued demo tokens as well as new demo logins.
      if (isDemoToken && !config.demoMode?.enabled) {
        return next(new ApiError(403, "Demo mode is currently disabled"));
      }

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

      // Prevent demo tokens from ever escalating into non-demo accounts and
      // prevent normal tokens from authenticating if demo mode is switched off.
      if (isDemoToken && !employee.isDemo) {
        return next(new ApiError(401, "Invalid demo session"));
      }
      if (!isDemoToken && employee.isDemo) {
        return next(new ApiError(401, "Invalid session for demo account"));
      }

      // Immediately reject tokens minted before password change or deactivation/revocation.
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

      if (isDemoToken && decoded.role !== employee.role) {
        return next(new ApiError(401, "Demo session role mismatch"));
      }

      req.employee = employee;
      req.isDemoSession = Boolean(isDemoToken || employee.isDemo);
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

/**
 * Fail-closed server-side read-only guard for demo sessions.
 * Permits only safe read methods (GET, HEAD, OPTIONS); blocks every mutating
 * request even if called directly via curl/Postman bypassing the frontend UI.
 */
function requireWritableSession(req, res, next) {
  if (!req.employee) {
    return next(new ApiError(401, "Authentication required"));
  }

  if (SAFE_READ_METHODS.has(req.method)) {
    return next();
  }

  if (req.isDemoSession || req.employee.isDemo) {
    return next(
      new ApiError(403, "This action is disabled in read-only demo mode")
    );
  }

  return next();
}

module.exports = {
  createAuthMiddleware,
  requirePasswordChanged,
  requireWritableSession,
};
