const express = require("express");
const { createAuthController } = require("../controllers/auth.controller");
const {
  createAuthMiddleware,
  requireWritableSession,
} = require("../middlewares/auth.middleware");
const { createAuthRateLimiter } = require("../middlewares/rateLimit.middleware");

function createAuthRouter(config) {
  const router = express.Router();
  const controller = createAuthController(config);
  const authenticate = createAuthMiddleware(config);
  const authLimiter = createAuthRateLimiter(config.authRateLimit);

  router.post("/login", authLimiter, controller.login);
  router.post("/demo-login", authLimiter, controller.demoLogin);
  router.post("/refresh", authLimiter, controller.refresh);
  router.post("/logout", controller.logout);
  router.get("/me", authenticate, controller.me);
  router.patch(
    "/change-password",
    authenticate,
    requireWritableSession,
    controller.changePassword
  );

  return router;
}

module.exports = { createAuthRouter };
