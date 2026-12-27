const express = require("express");
const {
  createEmployeeController,
} = require("../controllers/employee.controller");
const {
  createAuthMiddleware,
  requirePasswordChanged,
  requireWritableSession,
} = require("../middlewares/auth.middleware");
const { requireRole } = require("../middlewares/role.middleware");
const { uploadAvatarMiddleware } = require("../middlewares/upload.middleware");

function createEmployeeRouter(config) {
  const router = express.Router();
  const authenticate = createAuthMiddleware(config);
  const controller = createEmployeeController(config);

  router.use(authenticate, requirePasswordChanged, requireWritableSession);

  // Register static /me routes before /:id so "me" is never treated as an ObjectId.
  router.patch("/me", controller.updateOwnProfile);
  router.post(
    "/me/avatar",
    uploadAvatarMiddleware,
    controller.uploadAvatar
  );

  router.get("/", requireRole("admin"), controller.listEmployees);
  router.post("/", requireRole("admin"), controller.createEmployee);
  router.get("/:id", controller.getEmployeeById);
  router.patch("/:id", requireRole("admin"), controller.updateEmployee);

  return router;
}

module.exports = { createEmployeeRouter };
