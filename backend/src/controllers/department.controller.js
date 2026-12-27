const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const {
  validateCreateDepartmentInput,
  validateUpdateDepartmentInput,
} = require("../validators/department.validator");
const departmentService = require("../services/department.service");

const listDepartments = asyncHandler(async (req, res) => {
  const departments = await departmentService.listDepartments(
    req.query,
    req.employee
  );
  res
    .status(200)
    .json(
      new ApiResponse(200, "Departments fetched successfully", departments)
    );
});

const createDepartment = asyncHandler(async (req, res) => {
  const payload = validateCreateDepartmentInput(req.body);
  const department = await departmentService.createDepartment(payload);
  res
    .status(201)
    .json(
      new ApiResponse(201, "Department created successfully", department)
    );
});

const getDepartmentById = asyncHandler(async (req, res) => {
  const department = await departmentService.getDepartmentById(
    req.params.id,
    req.employee
  );
  res
    .status(200)
    .json(new ApiResponse(200, "Department fetched successfully", department));
});

const updateDepartment = asyncHandler(async (req, res) => {
  const updates = validateUpdateDepartmentInput(req.body);
  const department = await departmentService.updateDepartment(
    req.params.id,
    updates
  );
  res
    .status(200)
    .json(new ApiResponse(200, "Department updated successfully", department));
});

const deleteDepartment = asyncHandler(async (req, res) => {
  const result = await departmentService.deleteDepartment(req.params.id);
  res
    .status(200)
    .json(new ApiResponse(200, "Department deleted successfully", result));
});

module.exports = {
  listDepartments,
  createDepartment,
  getDepartmentById,
  updateDepartment,
  deleteDepartment,
};
