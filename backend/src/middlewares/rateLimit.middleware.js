const { rateLimit } = require("express-rate-limit");

function buildLimitHandler(message) {
  return (req, res, next, options) => {
    res.status(options.statusCode).json({
      success: false,
      statusCode: options.statusCode,
      message,
    });
  };
}

function createApiRateLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: buildLimitHandler("Too many requests, please try again later"),
    ...overrides,
  });
}

function createAuthRateLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: buildLimitHandler(
      "Too many authentication attempts, please try again later"
    ),
    ...overrides,
  });
}

module.exports = { createApiRateLimiter, createAuthRateLimiter };
