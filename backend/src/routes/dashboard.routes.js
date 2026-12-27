const express = require("express");
const dashboardController = require("../controllers/dashboard.controller");
const {
  createAuthMiddleware,
  requirePasswordChanged,
} = require("../middlewares/auth.middleware");

function createDashboardRouter(config) {
  const router = express.Router();
  const authenticate = createAuthMiddleware(config);

  router.use(authenticate, requirePasswordChanged);
  router.get("/stats", dashboardController.getStats);

  return router;
}

module.exports = { createDashboardRouter };
