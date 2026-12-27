const mongoose = require("mongoose");

const ACTIVITY_ACTIONS = [
  "created",
  "updated",
  "status_changed",
  "priority_changed",
  "reassigned",
  "due_date_changed",
  "comment_added",
  "comment_deleted",
];

/**
 * Task-scoped activity history (deleted when its parent Task is deleted).
 * Not an immutable compliance audit log.
 */
const taskActivitySchema = new mongoose.Schema(
  {
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    action: {
      type: String,
      enum: ACTIVITY_ACTIONS,
      required: true,
    },
    field: {
      type: String,
      default: "",
    },
    fromValue: {
      type: String,
      default: "",
    },
    toValue: {
      type: String,
      default: "",
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    versionKey: false,
  }
);

taskActivitySchema.index({ task: 1, createdAt: -1 });

const TaskActivity = mongoose.model("TaskActivity", taskActivitySchema);

module.exports = TaskActivity;
module.exports.ACTIVITY_ACTIONS = ACTIVITY_ACTIONS;
