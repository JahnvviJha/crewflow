const Employee = require("../models/employee.model");
const Department = require("../models/department.model");
const Task = require("../models/task.model");
const {
  buildEmployeeVisibilityFilter,
  shouldHideUserFromDemo,
} = require("../utils/demoVisibility");
const {
  TASK_POPULATE,
  getStartOfTodayUTC,
  serializeTask,
  computeTaskSummary,
} = require("./task.service");

async function getDashboardStats(requester) {
  const isAdmin = requester.role === "admin";
  const startOfToday = getStartOfTodayUTC();
  const taskBaseMatch = isAdmin ? {} : { assignedTo: requester._id };

  const taskQueries = Promise.all([
    computeTaskSummary(taskBaseMatch, { includeInactiveCount: isAdmin }),
    Task.find(taskBaseMatch)
      .populate(TASK_POPULATE)
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Task.find({
      ...taskBaseMatch,
      status: { $ne: "completed" },
      dueDate: { $ne: null, $gte: startOfToday },
    })
      .populate(TASK_POPULATE)
      .sort({ dueDate: 1, createdAt: -1 })
      .limit(5)
      .lean(),
    Task.find({
      ...taskBaseMatch,
      status: { $ne: "completed" },
      dueDate: { $ne: null, $lt: startOfToday },
    })
      .populate(TASK_POPULATE)
      .sort({ dueDate: 1 })
      .limit(5)
      .lean(),
  ]);

  if (!isAdmin) {
    const [tasks, recentTasks, upcomingTasks, overdueTasks] = await taskQueries;
    return {
      role: "employee",
      tasks,
      recentTasks: recentTasks.map((t) => serializeTask(t, startOfToday, requester)),
      upcomingTasks: upcomingTasks.map((t) => serializeTask(t, startOfToday, requester)),
      overdueTasks: overdueTasks.map((t) => serializeTask(t, startOfToday, requester)),
    };
  }

  const employeeVisibilityFilter = buildEmployeeVisibilityFilter(requester);

  const [
    [tasks, recentTasks, upcomingTasks, overdueTasks],
    totalEmployees,
    activeEmployees,
    totalDepartments,
  ] = await Promise.all([
    taskQueries,
    Employee.countDocuments(employeeVisibilityFilter),
    Employee.countDocuments({ ...employeeVisibilityFilter, status: "active" }),
    Department.countDocuments(),
  ]);

  return {
    role: "admin",
    employees: {
      total: totalEmployees,
      active: activeEmployees,
      inactive: totalEmployees - activeEmployees,
    },
    departments: {
      total: totalDepartments,
    },
    tasks,
    recentTasks: recentTasks.map((t) => serializeTask(t, startOfToday, requester)),
    upcomingTasks: upcomingTasks.map((t) => serializeTask(t, startOfToday, requester)),
    overdueTasks: overdueTasks.map((t) => serializeTask(t, startOfToday, requester)),
  };
}

module.exports = { getDashboardStats };
