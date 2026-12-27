const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const {
  validateCreateCommentInput,
} = require("../validators/comment.validator");
const commentService = require("../services/comment.service");

const listComments = asyncHandler(async (req, res) => {
  const result = await commentService.listCommentsForTask(
    req.params.id,
    req.query,
    req.employee
  );
  res
    .status(200)
    .json(new ApiResponse(200, "Comments fetched successfully", result));
});

const createComment = asyncHandler(async (req, res) => {
  const payload = validateCreateCommentInput(req.body);
  const comment = await commentService.createComment(
    req.params.id,
    payload,
    req.employee
  );
  res
    .status(201)
    .json(new ApiResponse(201, "Comment created successfully", comment));
});

const deleteComment = asyncHandler(async (req, res) => {
  const result = await commentService.deleteComment(
    req.params.commentId,
    req.employee
  );
  res
    .status(200)
    .json(new ApiResponse(200, "Comment deleted successfully", result));
});

module.exports = {
  listComments,
  createComment,
  deleteComment,
};
