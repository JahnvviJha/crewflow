const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { connectDB, disconnectDB } = require("../src/config/db");
const { createApp } = require("../src/app");
const Department = require("../src/models/department.model");
const Employee = require("../src/models/employee.model");
const Task = require("../src/models/task.model");
const TaskComment = require("../src/models/taskComment.model");
const TaskActivity = require("../src/models/taskActivity.model");
const { runSeed, assertSafeSeedDatabase } = require("../src/scripts/seed");
const {
  assertTestDatabase,
  buildTestConfig,
  parseCookies,
  formatCookieHeader,
} = require("./helpers");

const TEST_MONGO_URL =
  process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27017/crewflow_test";
const ORIGIN = "http://localhost:5173";

function dateOffsetUTC(days) {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days)
  );
}

async function loginAs(app, email, password = "Password123") {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Origin", ORIGIN)
    .send({ email, password });
  assert.equal(res.status, 200);
  return formatCookieHeader(parseCookies(res.headers["set-cookie"]));
}

describe("Dashboard Stats & Seed Script (crewflow_test)", () => {
  let connection;
  let app;

  before(async () => {
    connection = await connectDB(TEST_MONGO_URL);
    assertTestDatabase(connection, TEST_MONGO_URL);
    app = createApp(buildTestConfig({ mongoUrl: TEST_MONGO_URL }));
  });

  beforeEach(async () => {
    assertTestDatabase(connection, TEST_MONGO_URL);
    await TaskComment.deleteMany({});
    await TaskActivity.deleteMany({});
    await Task.deleteMany({});
    await Employee.deleteMany({});
    await Department.deleteMany({});
  });

  after(async () => {
    if (connection && connection.readyState === 1) {
      assertTestDatabase(connection, TEST_MONGO_URL);
      await TaskComment.deleteMany({});
      await TaskActivity.deleteMany({});
      await Task.deleteMany({});
      await Employee.deleteMany({});
      await Department.deleteMany({});
      await disconnectDB();
    }
  });

  it("handles zero-task empty dashboard without NaN and enforces role-scoped metrics", async () => {
    const admin = await Employee.create({
      name: "Admin Only",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const adminCookie = await loginAs(app, admin.email);

    const emptyRes = await request(app)
      .get("/api/dashboard/stats")
      .set("Cookie", adminCookie);
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyRes.body.data.role, "admin");
    assert.equal(emptyRes.body.data.employees.total, 1);
    assert.equal(emptyRes.body.data.departments.total, 0);
    assert.equal(emptyRes.body.data.tasks.total, 0);
    assert.equal(emptyRes.body.data.tasks.completionRate, 0);

    // Populate real records
    const dept = await Department.create({ name: "Ops" });
    const emp1 = await Employee.create({
      name: "Emp One",
      email: "emp1@crewflow.local",
      password: "Password123",
      department: dept._id,
    });
    const emp2 = await Employee.create({
      name: "Emp Two",
      email: "emp2@crewflow.local",
      password: "Password123",
      status: "inactive",
    });

    await Task.create([
      {
        title: "Overdue Task",
        status: "todo",
        priority: "high",
        assignedTo: emp1._id,
        createdBy: admin._id,
        dueDate: dateOffsetUTC(-2),
      },
      {
        title: "Upcoming Task",
        status: "in-progress",
        priority: "medium",
        assignedTo: emp1._id,
        createdBy: admin._id,
        dueDate: dateOffsetUTC(3),
      },
      {
        title: "Done Task",
        status: "completed",
        priority: "low",
        assignedTo: emp2._id,
        createdBy: admin._id,
        dueDate: dateOffsetUTC(-4),
        completedAt: new Date(),
      },
    ]);

    const adminStats = await request(app)
      .get("/api/dashboard/stats")
      .set("Cookie", adminCookie);
    assert.equal(adminStats.body.data.employees.total, 3);
    assert.equal(adminStats.body.data.employees.active, 2);
    assert.equal(adminStats.body.data.employees.inactive, 1);
    assert.equal(adminStats.body.data.departments.total, 1);
    assert.equal(adminStats.body.data.tasks.total, 3);
    assert.equal(adminStats.body.data.tasks.completed, 1);
    assert.equal(adminStats.body.data.tasks.overdue, 1);
    assert.equal(adminStats.body.data.tasks.completionRate, 33);
    assert.equal(adminStats.body.data.overdueTasks.length, 1);
    assert.equal(adminStats.body.data.upcomingTasks.length, 1);

    // Employee sees ONLY personal tasks and NO org-wide employee/dept counts
    const emp1Cookie = await loginAs(app, emp1.email);
    const empStats = await request(app)
      .get("/api/dashboard/stats")
      .set("Cookie", emp1Cookie);
    assert.equal(empStats.status, 200);
    assert.equal(empStats.body.data.role, "employee");
    assert.equal(empStats.body.data.employees, undefined);
    assert.equal(empStats.body.data.departments, undefined);
    assert.equal(empStats.body.data.tasks.total, 2);
    assert.equal(empStats.body.data.tasks.overdue, 1);
    assert.equal(empStats.body.data.tasks.completed, 0);
  });

  it("guards seed execution, runs idempotently, and preserves existing records/passwords", async () => {
    // Reject production and default test DB usage
    await assert.rejects(
      () =>
        runSeed({
          mongoUrl: TEST_MONGO_URL,
          nodeEnv: "production",
          adminEmail: "admin@crewflow.local",
          adminPassword: "SeedPassword1",
          manageConnection: false,
        }),
      /production/
    );

    assert.throws(
      () =>
        assertSafeSeedDatabase(
          { db: { databaseName: "crewflow_prod" } },
          "mongodb://127.0.0.1:27017/crewflow_prod"
        ),
      /production-like/
    );

    assert.throws(
      () =>
        assertSafeSeedDatabase(connection, TEST_MONGO_URL, {
          allowTestDb: false,
        }),
      /test DB/
    );

    const noopLogger = { log() {} };

    // First run populates fixture data
    const run1 = await runSeed({
      mongoUrl: TEST_MONGO_URL,
      nodeEnv: "development",
      adminEmail: "seed-admin@crewflow.local",
      adminPassword: "SeedPassword1",
      demoPassword: "DemoPassword1",
      allowTestDb: true,
      manageConnection: false,
      logger: noopLogger,
    });
    assert.equal(run1.adminCreated, true);
    assert.equal(run1.departmentsCreated, 4);
    assert.equal(run1.employeesCreated, 8);
    assert.equal(run1.tasksCreated, 10);
    assert.ok(run1.commentsCreated >= 1);
    assert.ok(run1.activitiesCreated >= 10);

    // Mutate admin password and department description to confirm seed never overwrites
    const adminDoc = await Employee.findOne({
      email: "seed-admin@crewflow.local",
    }).select("+password");
    const customHashBefore = adminDoc.password;
    await Department.findOneAndUpdate(
      { name: "Product Engineering" },
      { $set: { description: "Custom edited description" } }
    );

    // Second run must create zero duplicates and leave existing data untouched
    const run2 = await runSeed({
      mongoUrl: TEST_MONGO_URL,
      nodeEnv: "development",
      adminEmail: "seed-admin@crewflow.local",
      adminPassword: "DifferentSeedPassword9",
      demoPassword: "DemoPassword1",
      allowTestDb: true,
      manageConnection: false,
      logger: noopLogger,
    });
    assert.equal(run2.adminCreated, false);
    assert.equal(run2.departmentsCreated, 0);
    assert.equal(run2.employeesCreated, 0);
    assert.equal(run2.tasksCreated, 0);
    assert.equal(run2.commentsCreated, 0);
    assert.equal(run2.activitiesCreated, 0);

    const adminAfter = await Employee.findOne({
      email: "seed-admin@crewflow.local",
    }).select("+password");
    assert.equal(adminAfter.password, customHashBefore);

    const deptAfter = await Department.findOne({ name: "Product Engineering" });
    assert.equal(deptAfter.description, "Custom edited description");
  });
});
