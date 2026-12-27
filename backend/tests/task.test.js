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
  ).toISOString();
}

async function loginAs(app, email, password = "Password123") {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Origin", ORIGIN)
    .send({ email, password });
  assert.equal(res.status, 200);
  return formatCookieHeader(parseCookies(res.headers["set-cookie"]));
}

describe("Tasks, Comments & Activity API (crewflow_test)", () => {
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

  it("enforces admin creation, active assignee validation, department derivation, and completion timestamps", async () => {
    const dept = await Department.create({ name: "Engineering" });
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const emp = await Employee.create({
      name: "Dev One",
      email: "dev1@crewflow.local",
      password: "Password123",
      department: dept._id,
    });
    const inactive = await Employee.create({
      name: "Former Dev",
      email: "former@crewflow.local",
      password: "Password123",
      status: "inactive",
    });

    const adminCookie = await loginAs(app, admin.email);
    const empCookie = await loginAs(app, emp.email);

    // Employee cannot create tasks
    const empCreate = await request(app)
      .post("/api/tasks")
      .set("Origin", ORIGIN)
      .set("Cookie", empCookie)
      .send({ title: "Nope", assignedTo: emp._id.toString() });
    assert.equal(empCreate.status, 403);

    // Reject inactive assignee and missing assignee
    const inactiveRes = await request(app)
      .post("/api/tasks")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ title: "Assign Inactive", assignedTo: inactive._id.toString() });
    assert.equal(inactiveRes.status, 400);

    const missingRes = await request(app)
      .post("/api/tasks")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ title: "Assign Missing", assignedTo: "507f1f77bcf86cd799439011" });
    assert.equal(missingRes.status, 404);

    // Valid task creation with overdue date
    const createRes = await request(app)
      .post("/api/tasks")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({
        title: "Build task API",
        description: "Implement endpoints",
        priority: "high",
        assignedTo: emp._id.toString(),
        dueDate: dateOffsetUTC(-2),
      });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.department.name, "Engineering");
    assert.equal(createRes.body.data.isOverdue, true);
    assert.equal(createRes.body.data.completedAt, null);
    assert.equal(createRes.body.data.assignedTo.password, undefined);

    const taskId = createRes.body.data._id;

    // Completing sets completedAt and clears isOverdue
    const completeRes = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Origin", ORIGIN)
      .set("Cookie", empCookie)
      .send({ status: "completed" });
    assert.equal(completeRes.status, 200);
    assert.ok(completeRes.body.data.completedAt);
    assert.equal(completeRes.body.data.isOverdue, false);

    // Reopening clears completedAt and restores isOverdue
    const reopenRes = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Origin", ORIGIN)
      .set("Cookie", empCookie)
      .send({ status: "in-progress" });
    assert.equal(reopenRes.status, 200);
    assert.equal(reopenRes.body.data.completedAt, null);
    assert.equal(reopenRes.body.data.isOverdue, true);

    // Employee cannot send extra fields to /status or call full PATCH /:id
    const sneakyStatus = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Origin", ORIGIN)
      .set("Cookie", empCookie)
      .send({ status: "completed", priority: "low" });
    assert.equal(sneakyStatus.status, 400);

    const fullEditDenied = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", empCookie)
      .send({ title: "Hijacked" });
    assert.equal(fullEditDenied.status, 403);
  });

  it("prevents employee ownership override, enforces Kanban/analytics scoping, and supports admin filters/sort", async () => {
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const emp1 = await Employee.create({
      name: "Emp One",
      email: "emp1@crewflow.local",
      password: "Password123",
    });
    const emp2 = await Employee.create({
      name: "Emp Two",
      email: "emp2@crewflow.local",
      password: "Password123",
    });
    const inactive = await Employee.create({
      name: "Old Emp",
      email: "old@crewflow.local",
      password: "Password123",
      status: "inactive",
    });

    await Task.create([
      {
        title: "Alpha (urgent)",
        status: "todo",
        priority: "high",
        assignedTo: emp1._id,
        createdBy: admin._id,
        dueDate: dateOffsetUTC(-1),
      },
      {
        title: "Beta private",
        status: "in-progress",
        priority: "medium",
        assignedTo: emp2._id,
        createdBy: admin._id,
        dueDate: dateOffsetUTC(3),
      },
      {
        title: "Orphaned task",
        status: "todo",
        priority: "low",
        assignedTo: inactive._id,
        createdBy: admin._id,
        dueDate: dateOffsetUTC(5),
      },
    ]);

    const adminCookie = await loginAs(app, admin.email);
    const emp1Cookie = await loginAs(app, emp1.email);

    // Employee trying to override assignedTo filter still ONLY sees own task
    const override = await request(app)
      .get(`/api/tasks?assignedTo=${emp2._id}`)
      .set("Cookie", emp1Cookie);
    assert.equal(override.status, 200);
    assert.equal(override.body.data.tasks.length, 1);
    assert.equal(override.body.data.tasks[0].title, "Alpha (urgent)");

    // Kanban and analytics scoped identically for employee
    const empKanban = await request(app)
      .get("/api/tasks/kanban")
      .set("Cookie", emp1Cookie);
    assert.equal(empKanban.status, 200);
    assert.equal(empKanban.body.data.todo.length, 1);
    assert.equal(empKanban.body.data.inProgress.length, 0);

    const empAnalytics = await request(app)
      .get("/api/tasks/analytics")
      .set("Cookie", emp1Cookie);
    assert.equal(empAnalytics.status, 200);
    assert.equal(empAnalytics.body.data.total, 1);
    assert.equal(empAnalytics.body.data.overdue, 1);
    assert.equal(empAnalytics.body.data.inactiveAssigneeTasks, undefined);

    // Admin escaped regex search, overdue filter, inactiveAssignee filter, sort validation
    const searchRes = await request(app)
      .get("/api/tasks?search=(urgent)&limit=200")
      .set("Cookie", adminCookie);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.tasks.length, 1);
    assert.equal(searchRes.body.data.pagination.limit, 100);

    const inactiveRes = await request(app)
      .get("/api/tasks?inactiveAssignee=true")
      .set("Cookie", adminCookie);
    assert.equal(inactiveRes.status, 200);
    assert.equal(inactiveRes.body.data.tasks.length, 1);
    assert.equal(inactiveRes.body.data.tasks[0].assigneeInactive, true);

    const badSort = await request(app)
      .get("/api/tasks?sortBy=password")
      .set("Cookie", adminCookie);
    assert.equal(badSort.status, 400);

    const adminAnalytics = await request(app)
      .get("/api/tasks/analytics")
      .set("Cookie", adminCookie);
    assert.equal(adminAnalytics.body.data.total, 3);
    assert.equal(adminAnalytics.body.data.inactiveAssigneeTasks, 1);
  });

  it("manages comments, activity history without noise, revocation after reassignment, and cascade delete", async () => {
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const emp1 = await Employee.create({
      name: "Emp One",
      email: "emp1@crewflow.local",
      password: "Password123",
    });
    const emp2 = await Employee.create({
      name: "Emp Two",
      email: "emp2@crewflow.local",
      password: "Password123",
    });

    const adminCookie = await loginAs(app, admin.email);
    const emp1Cookie = await loginAs(app, emp1.email);
    const emp2Cookie = await loginAs(app, emp2.email);

    const created = await request(app)
      .post("/api/tasks")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({
        title: "Write docs",
        priority: "low",
        assignedTo: emp1._id.toString(),
      });
    const taskId = created.body.data._id;

    // Unrelated employee denied task, comments, and activities
    assert.equal(
      (await request(app).get(`/api/tasks/${taskId}`).set("Cookie", emp2Cookie)).status,
      403
    );
    assert.equal(
      (await request(app).get(`/api/tasks/${taskId}/comments`).set("Cookie", emp2Cookie)).status,
      403
    );
    assert.equal(
      (await request(app).get(`/api/tasks/${taskId}/activities`).set("Cookie", emp2Cookie)).status,
      403
    );

    // Invalid empty comment rejected
    const badComment = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set("Origin", ORIGIN)
      .set("Cookie", emp1Cookie)
      .send({ body: "   " });
    assert.equal(badComment.status, 400);

    // Assigned employee adds a comment
    const empCommentRes = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set("Origin", ORIGIN)
      .set("Cookie", emp1Cookie)
      .send({ body: "Starting outline now." });
    assert.equal(empCommentRes.status, 201);
    const empCommentId = empCommentRes.body.data._id;
    assert.equal(empCommentRes.body.data.author.email, undefined);

    // Admin adds a comment
    const adminCommentRes = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ body: "Keep it concise." });
    assert.equal(adminCommentRes.status, 201);
    const adminCommentId = adminCommentRes.body.data._id;

    // Employee cannot delete admin's comment
    const delOther = await request(app)
      .delete(`/api/comments/${adminCommentId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", emp1Cookie);
    assert.equal(delOther.status, 403);

    // Updating task with UNCHANGED values creates NO extra activity entries
    const actBefore = await request(app)
      .get(`/api/tasks/${taskId}/activities`)
      .set("Cookie", adminCookie);
    const countBefore = actBefore.body.data.activities.length;

    await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ title: "Write docs", priority: "low" });

    const actAfterNoop = await request(app)
      .get(`/api/tasks/${taskId}/activities`)
      .set("Cookie", adminCookie);
    assert.equal(actAfterNoop.body.data.activities.length, countBefore);

    // Meaningful edit creates priority_changed activity
    await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ priority: "high" });

    // Reassign task from emp1 -> emp2
    const reassignRes = await request(app)
      .patch(`/api/tasks/${taskId}/assign`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ assignedTo: emp2._id.toString() });
    assert.equal(reassignRes.status, 200);

    // Previous assignee (emp1) immediately loses task, comment, activity, AND delete-own-comment access
    assert.equal(
      (await request(app).get(`/api/tasks/${taskId}`).set("Cookie", emp1Cookie)).status,
      403
    );
    assert.equal(
      (await request(app).post(`/api/tasks/${taskId}/comments`).set("Origin", ORIGIN).set("Cookie", emp1Cookie).send({ body: "Late" })).status,
      403
    );
    assert.equal(
      (await request(app).delete(`/api/comments/${empCommentId}`).set("Origin", ORIGIN).set("Cookie", emp1Cookie)).status,
      403
    );

    // Admin CAN delete emp1's comment
    const adminDel = await request(app)
      .delete(`/api/comments/${empCommentId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie);
    assert.equal(adminDel.status, 200);

    // Verify expected activities recorded
    const actList = await request(app)
      .get(`/api/tasks/${taskId}/activities`)
      .set("Cookie", emp2Cookie);
    assert.equal(actList.status, 200);
    const actions = actList.body.data.activities.map((a) => a.action);
    assert.ok(actions.includes("created"));
    assert.ok(actions.includes("priority_changed"));
    assert.ok(actions.includes("reassigned"));
    assert.ok(actions.includes("comment_added"));
    assert.ok(actions.includes("comment_deleted"));

    // Employee cannot delete task
    assert.equal(
      (await request(app).delete(`/api/tasks/${taskId}`).set("Origin", ORIGIN).set("Cookie", emp2Cookie)).status,
      403
    );

    // Admin deletes task -> comments and activities are cleaned up
    const delTask = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie);
    assert.equal(delTask.status, 200);
    assert.equal(await TaskComment.countDocuments({ task: taskId }), 0);
    assert.equal(await TaskActivity.countDocuments({ task: taskId }), 0);
  });
});
