const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const {
  validateCreateTaskInput,
  validateUpdateTaskInput,
  validateStatusUpdateInput,
  validateAssignTaskInput,
  validateListTasksQuery,
} = require("../validators/task.validator");
const taskService = require("../services/task.service");

const listTasks = asyncHandler(async (req, res) => {
  const parsed = validateListTasksQuery(req.query);
  const result = await taskService.listTasks(req.query, parsed, req.employee);
  res
    .status(200)
    .json(new ApiResponse(200, "Tasks fetched successfully", result));
});

const getKanban = asyncHandler(async (req, res) => {
  const board = await taskService.getKanbanTasks(req.employee);
  res
    .status(200)
    .json(new ApiResponse(200, "Kanban tasks fetched successfully", board));
});

const getAnalytics = asyncHandler(async (req, res) => {
  const analytics = await taskService.getTaskAnalytics(req.employee);
  res
    .status(200)
    .json(
      new ApiResponse(200, "Task analytics fetched successfully", analytics)
    );
});

const createTask = asyncHandler(async (req, res) => {
  const payload = validateCreateTaskInput(req.body);
  const task = await taskService.createTask(payload, req.employee);
  res
    .status(201)
    .json(new ApiResponse(201, "Task created successfully", task));
});

const getTaskById = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskById(req.params.id, req.employee);
  res
    .status(200)
    .json(new ApiResponse(200, "Task fetched successfully", task));
});

const updateTask = asyncHandler(async (req, res) => {
  const updates = validateUpdateTaskInput(req.body);
  const task = await taskService.updateTask(req.params.id, updates, req.employee);
  res
    .status(200)
    .json(new ApiResponse(200, "Task updated successfully", task));
});

const updateTaskStatus = asyncHandler(async (req, res) => {
  const { status } = validateStatusUpdateInput(req.body);
  const task = await taskService.updateTaskStatus(
    req.params.id,
    status,
    req.employee
  );
  res
    .status(200)
    .json(new ApiResponse(200, "Task status updated successfully", task));
});

const assignTask = asyncHandler(async (req, res) => {
  const { assignedTo } = validateAssignTaskInput(req.body);
  const task = await taskService.assignTask(
    req.params.id,
    assignedTo,
    req.employee
  );
  res
    .status(200)
    .json(new ApiResponse(200, "Task assigned successfully", task));
});

const deleteTask = asyncHandler(async (req, res) => {
  const result = await taskService.deleteTask(req.params.id);
  res
    .status(200)
    .json(new ApiResponse(200, "Task deleted successfully", result));
});

const listActivities = asyncHandler(async (req, res) => {
  const result = await taskService.getActivitiesForTask(
    req.params.id,
    req.query,
    req.employee
  );
  res
    .status(200)
    .json(
      new ApiResponse(200, "Task activities fetched successfully", result)
    );
});

module.exports = {
  listTasks,
  getKanban,
  getAnalytics,
  createTask,
  getTaskById,
  updateTask,
  updateTaskStatus,
  assignTask,
  deleteTask,
  listActivities,
};
