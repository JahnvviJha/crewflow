const TaskActivity = require("../models/taskActivity.model");
const { shouldHideUserFromDemo } = require("../utils/demoVisibility");

function formatDateValue(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().split("T")[0];
}

async function recordActivities(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return [];
  }
  return TaskActivity.insertMany(entries);
}

async function recordActivity(entry) {
  return TaskActivity.create(entry);
}

function sanitizeActor(actor, requester = null) {
  if (!actor || typeof actor !== "object" || !actor._id) {
    return null;
  }
  if (shouldHideUserFromDemo(actor, requester)) {
    return null;
  }
  return {
    _id: actor._id,
    name: actor.name,
    jobTitle: actor.jobTitle || "",
    avatar: actor.avatar || "",
    role: actor.role,
    status: actor.status,
  };
}

async function listTaskActivities(taskId, { skip = 0, limit = 50, requester = null } = {}) {
  const [activities, total] = await Promise.all([
    TaskActivity.find({ task: taskId })
      .populate("actor", "name jobTitle avatar role status isDemo")
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TaskActivity.countDocuments({ task: taskId }),
  ]);

  return {
    activities: activities.map((item) => ({
      _id: item._id,
      task: item.task,
      actor: sanitizeActor(item.actor, requester),
      action: item.action,
      field: item.field,
      fromValue: item.fromValue,
      toValue: item.toValue,
      createdAt: item.createdAt,
    })),
    total,
  };
}

module.exports = {
  formatDateValue,
  recordActivity,
  recordActivities,
  listTaskActivities,
};
