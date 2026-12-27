const mongoose = require("mongoose");

const taskCommentSchema = new mongoose.Schema(
  {
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: [true, "Task reference is required"],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: [true, "Comment author is required"],
    },
    body: {
      type: String,
      required: [true, "Comment text is required"],
      trim: true,
      minlength: [1, "Comment cannot be empty"],
      maxlength: [1000, "Comment must be at most 1000 characters"],
    },
  },
  {
    timestamps: true,
  }
);

taskCommentSchema.index({ task: 1, createdAt: 1 });

const TaskComment = mongoose.model("TaskComment", taskCommentSchema);

module.exports = TaskComment;
