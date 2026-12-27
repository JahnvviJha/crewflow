const express = require("express");
const commentController = require("../controllers/comment.controller");
const {
  createAuthMiddleware,
  requirePasswordChanged,
  requireWritableSession,
} = require("../middlewares/auth.middleware");

function createCommentRouter(config) {
  const router = express.Router();
  const authenticate = createAuthMiddleware(config);

  router.use(authenticate, requirePasswordChanged, requireWritableSession);

  router.delete("/:commentId", commentController.deleteComment);

  return router;
}

module.exports = { createCommentRouter };
