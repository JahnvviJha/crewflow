const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const {
  validateCreateEmployeeInput,
  validateAdminUpdateEmployeeInput,
  validateSelfUpdateInput,
  validateListEmployeesQuery,
} = require("../validators/employee.validator");
const employeeService = require("../services/employee.service");

function createEmployeeController(config) {
  const listEmployees = asyncHandler(async (req, res) => {
    const { filter, search } = validateListEmployeesQuery(req.query);
    const result = await employeeService.listEmployees(
      req.query,
      filter,
      search,
      req.employee
    );
    res
      .status(200)
      .json(new ApiResponse(200, "Employees fetched successfully", result));
  });

  const createEmployee = asyncHandler(async (req, res) => {
    const payload = validateCreateEmployeeInput(req.body);
    const employee = await employeeService.createEmployee(payload);
    res
      .status(201)
      .json(new ApiResponse(201, "Employee created successfully", employee));
  });

  const getEmployeeById = asyncHandler(async (req, res) => {
    const employee = await employeeService.getEmployeeById(
      req.params.id,
      req.employee
    );
    res
      .status(200)
      .json(new ApiResponse(200, "Employee fetched successfully", employee));
  });

  const updateEmployee = asyncHandler(async (req, res) => {
    const updates = validateAdminUpdateEmployeeInput(req.body);
    const employee = await employeeService.updateEmployeeByAdmin(
      req.params.id,
      updates
    );
    res
      .status(200)
      .json(new ApiResponse(200, "Employee updated successfully", employee));
  });

  const updateOwnProfile = asyncHandler(async (req, res) => {
    const updates = validateSelfUpdateInput(req.body);
    const employee = await employeeService.updateOwnProfile(
      req.employee._id,
      updates
    );
    res
      .status(200)
      .json(new ApiResponse(200, "Profile updated successfully", employee));
  });

  const uploadAvatar = asyncHandler(async (req, res) => {
    const employee = await employeeService.updateOwnAvatar(
      req.employee._id,
      req.file,
      config.imagekit
    );
    res
      .status(200)
      .json(new ApiResponse(200, "Avatar updated successfully", employee));
  });

  return {
    listEmployees,
    createEmployee,
    getEmployeeById,
    updateEmployee,
    updateOwnProfile,
    uploadAvatar,
  };
}

module.exports = { createEmployeeController };
