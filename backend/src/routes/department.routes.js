const express = require("express");
const departmentController = require("../controllers/department.controller");
const {
  createAuthMiddleware,
  requirePasswordChanged,
  requireWritableSession,
} = require("../middlewares/auth.middleware");
const { requireRole } = require("../middlewares/role.middleware");

function createDepartmentRouter(config) {
  const router = express.Router();
  const authenticate = createAuthMiddleware(config);

  router.use(authenticate, requirePasswordChanged, requireWritableSession);

  router.get("/", departmentController.listDepartments);
  router.post("/", requireRole("admin"), departmentController.createDepartment);
  router.get("/:id", departmentController.getDepartmentById);
  router.patch(
    "/:id",
    requireRole("admin"),
    departmentController.updateDepartment
  );
  router.delete(
    "/:id",
    requireRole("admin"),
    departmentController.deleteDepartment
  );

  return router;
}

module.exports = { createDepartmentRouter };
