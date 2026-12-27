const TaskComment = require("../models/taskComment.model");
const ApiError = require("../utils/ApiError");
const { assertValidObjectId, parsePagination } = require("../utils/validation");
const { shouldHideUserFromDemo } = require("../utils/demoVisibility");
const { getAuthorizedTaskDocument } = require("./task.service");
const { recordActivity } = require("./activity.service");

function sanitizeAuthor(author, requester = null) {
  if (!author || typeof author !== "object" || !author._id) {
    return null;
  }
  if (shouldHideUserFromDemo(author, requester)) {
    return null;
  }
  return {
    _id: author._id,
    name: author.name,
    jobTitle: author.jobTitle || "",
    avatar: author.avatar || "",
    role: author.role,
    status: author.status,
  };
}

function serializeComment(comment, requester = null) {
  return {
    _id: comment._id,
    task: comment.task,
    author: sanitizeAuthor(comment.author, requester),
    body: comment.body,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };
}

async function listCommentsForTask(taskId, query, requester) {
  await getAuthorizedTaskDocument(taskId, requester);
  const { page, limit, skip } = parsePagination(query, {
    defaultLimit: 50,
    maxLimit: 100,
  });

  const [comments, total] = await Promise.all([
    TaskComment.find({ task: taskId })
      .populate("author", "name jobTitle avatar role status isDemo")
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TaskComment.countDocuments({ task: taskId }),
  ]);

  return {
    comments: comments.map((comment) => serializeComment(comment, requester)),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function createComment(taskId, data, requester) {
  const task = await getAuthorizedTaskDocument(taskId, requester);

  const comment = await TaskComment.create({
    task: task._id,
    author: requester._id,
    body: data.body,
  });

  await recordActivity({
    task: task._id,
    actor: requester._id,
    action: "comment_added",
    field: "comment",
    fromValue: "",
    toValue: "Comment added",
  });

  const populated = await TaskComment.findById(comment._id)
    .populate("author", "name jobTitle avatar role status")
    .lean();

  return serializeComment(populated);
}

async function deleteComment(commentId, requester) {
  assertValidObjectId(commentId, "comment id");

  const comment = await TaskComment.findById(commentId);
  if (!comment) {
    throw new ApiError(404, "Comment not found");
  }

  // Verify CURRENT access to the parent task so a previously assigned employee
  // loses delete rights once a task is reassigned away from them.
  const task = await getAuthorizedTaskDocument(comment.task.toString(), requester);

  const isAdmin = requester.role === "admin";
  const isAuthor = comment.author.toString() === requester._id.toString();

  if (!isAdmin && !isAuthor) {
    throw new ApiError(
      403,
      "Access denied. You can only delete your own comments"
    );
  }

  await TaskComment.deleteOne({ _id: commentId });

  await recordActivity({
    task: task._id,
    actor: requester._id,
    action: "comment_deleted",
    field: "comment",
    fromValue: "",
    toValue: "Comment deleted",
  });

  return { deletedId: commentId };
}

module.exports = {
  listCommentsForTask,
  createComment,
  deleteComment,
};
