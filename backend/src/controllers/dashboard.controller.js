const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const dashboardService = require("../services/dashboard.service");

const getStats = asyncHandler(async (req, res) => {
  const stats = await dashboardService.getDashboardStats(req.employee);
  res
    .status(200)
    .json(new ApiResponse(200, "Dashboard stats fetched successfully", stats));
});

module.exports = { getStats };
