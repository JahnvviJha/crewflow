const express = require("express");
const taskController = require("../controllers/task.controller");
const commentController = require("../controllers/comment.controller");
const {
  createAuthMiddleware,
  requirePasswordChanged,
  requireWritableSession,
} = require("../middlewares/auth.middleware");
const { requireRole } = require("../middlewares/role.middleware");

function createTaskRouter(config) {
  const router = express.Router();
  const authenticate = createAuthMiddleware(config);

  router.use(authenticate, requirePasswordChanged, requireWritableSession);

  // Register static routes before /:id so they are never parsed as ObjectIds.
  router.get("/kanban", taskController.getKanban);
  router.get("/analytics", taskController.getAnalytics);

  router.get("/", taskController.listTasks);
  router.post("/", requireRole("admin"), taskController.createTask);

  router.get("/:id/comments", commentController.listComments);
  router.post("/:id/comments", commentController.createComment);
  router.get("/:id/activities", taskController.listActivities);

  router.get("/:id", taskController.getTaskById);
  router.patch("/:id", requireRole("admin"), taskController.updateTask);
  router.patch("/:id/status", taskController.updateTaskStatus);
  router.patch("/:id/assign", requireRole("admin"), taskController.assignTask);
  router.delete("/:id", requireRole("admin"), taskController.deleteTask);

  return router;
}

module.exports = { createTaskRouter };
