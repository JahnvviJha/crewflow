const ApiError = require("../utils/ApiError");

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.employee) {
      return next(new ApiError(401, "Authentication required"));
    }

    if (!allowedRoles.includes(req.employee.role)) {
      return next(
        new ApiError(403, "Access denied. Insufficient permissions")
      );
    }

    return next();
  };
}

module.exports = { requireRole };
