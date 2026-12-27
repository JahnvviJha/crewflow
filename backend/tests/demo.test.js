const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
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
const DEMO_ADMIN_EMAIL = "demo.admin@crewflow.local";
const DEMO_EMP_EMAIL = "demo.employee@crewflow.local";

function buildDemoApp(overrides = {}) {
  const config = buildTestConfig({
    mongoUrl: TEST_MONGO_URL,
    demoMode: {
      enabled: true,
      adminEmail: DEMO_ADMIN_EMAIL,
      employeeEmail: DEMO_EMP_EMAIL,
      sessionTtl: "30m",
      sessionMaxAgeMs: 30 * 60 * 1000,
    },
    ...overrides,
  });

  const app = createApp(config);
  return { app, config };
}

async function seedFixtures() {
  const dept = await Department.create({
    name: "Product Engineering",
    description: "Core application engineering team",
  });

  const privateAdmin = await Employee.create({
    name: "Private Admin",
    email: "owner.admin@crewflow.local",
    password: "PrivatePassword1",
    role: "admin",
    status: "active",
    mustChangePassword: false,
    isDemo: false,
  });

  const demoAdmin = await Employee.create({
    name: "Demo Admin",
    email: DEMO_ADMIN_EMAIL,
    password: "DemoAdminPassword1",
    role: "admin",
    status: "active",
    mustChangePassword: false,
    isDemo: true,
  });

  const demoEmployee = await Employee.create({
    name: "Demo Employee",
    email: DEMO_EMP_EMAIL,
    password: "DemoEmployeePassword1",
    role: "employee",
    jobTitle: "Backend Developer",
    department: dept._id,
    status: "active",
    mustChangePassword: false,
    isDemo: true,
  });

  const colleague = await Employee.create({
    name: "Regular Colleague",
    email: "colleague@crewflow.local",
    password: "ColleaguePassword1",
    role: "employee",
    jobTitle: "Frontend Developer",
    department: dept._id,
    status: "active",
    mustChangePassword: false,
    isDemo: false,
  });

  const task = await Task.create({
    title: "Refactor API error middleware",
    description: "Unify validation error formatting.",
    status: "in-progress",
    priority: "high",
    assignedTo: demoEmployee._id,
    createdBy: privateAdmin._id,
    dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
  });

  const comment = await TaskComment.create({
    task: task._id,
    author: demoEmployee._id,
    body: "Initial analysis complete.",
  });

  await TaskActivity.create({
    task: task._id,
    actor: privateAdmin._id,
    action: "created",
    field: "task",
    fromValue: "",
    toValue: "Refactor API error middleware",
  });

  return { dept, privateAdmin, demoAdmin, demoEmployee, colleague, task, comment };
}

describe("Public read-only demo mode integration (crewflow_test)", () => {
  let connection;
  let app;
  let config;

  before(async () => {
    connection = await connectDB(TEST_MONGO_URL);
    assertTestDatabase(connection, TEST_MONGO_URL);
    ({ app, config } = buildDemoApp());
  });

  beforeEach(async () => {
    assertTestDatabase(connection, TEST_MONGO_URL);
    await Promise.all([
      TaskActivity.deleteMany({}),
      TaskComment.deleteMany({}),
      Task.deleteMany({}),
      Employee.deleteMany({}),
      Department.deleteMany({}),
    ]);
  });

  after(async () => {
    if (connection && connection.readyState === 1) {
      assertTestDatabase(connection, TEST_MONGO_URL);
      await Promise.all([
        TaskActivity.deleteMany({}),
        TaskComment.deleteMany({}),
        Task.deleteMany({}),
        Employee.deleteMany({}),
        Department.deleteMany({}),
      ]);
      await disconnectDB();
    }
  });

  it("rejects demo login with 503 when DEMO_MODE_ENABLED is false", async () => {
    await seedFixtures();
    const { app: disabledApp } = buildDemoApp({
      demoMode: {
        enabled: false,
        adminEmail: DEMO_ADMIN_EMAIL,
        employeeEmail: DEMO_EMP_EMAIL,
        sessionTtl: "30m",
        sessionMaxAgeMs: 30 * 60 * 1000,
      },
    });

    const res = await request(disabledApp)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });

    assert.equal(res.status, 503);
    assert.match(res.body.message, /disabled/i);
  });

  it("validates demo login payload strictly (role allowlist and no extra keys)", async () => {
    await seedFixtures();

    const invalidRole = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "superadmin" });
    assert.equal(invalidRole.status, 400);

    const missingRole = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({});
    assert.equal(missingRole.status, 400);

    const extraKeys = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin", email: "owner.admin@crewflow.local" });
    assert.equal(extraKeys.status, 400);
  });

  it("fails closed when demo accounts are missing, inactive, non-isDemo, role-mismatched, or mustChangePassword", async () => {
    // Missing accounts
    const missing = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });
    assert.equal(missing.status, 503);

    const { demoAdmin, demoEmployee } = await seedFixtures();

    // Inactive demo admin
    await Employee.findByIdAndUpdate(demoAdmin._id, { status: "inactive" });
    const inactive = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });
    assert.equal(inactive.status, 503);

    // Non-isDemo account pointed to by config must be refused
    await Employee.findByIdAndUpdate(demoAdmin._id, {
      status: "active",
      isDemo: false,
    });
    const nonDemo = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });
    assert.equal(nonDemo.status, 503);

    // Role mismatch
    await Employee.findByIdAndUpdate(demoAdmin._id, {
      isDemo: true,
      role: "employee",
    });
    const mismatch = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });
    assert.equal(mismatch.status, 503);

    // mustChangePassword true
    await Employee.findByIdAndUpdate(demoEmployee._id, {
      mustChangePassword: true,
    });
    const mustChange = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "employee" });
    assert.equal(mustChange.status, 503);
  });

  it("refuses normal password login for isDemo accounts", async () => {
    await seedFixtures();
    const res = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: DEMO_ADMIN_EMAIL, password: "DemoAdminPassword1" });

    assert.equal(res.status, 403);
    assert.match(res.body.message, /demo/i);
  });

  it("issues access-only secure HttpOnly cookie with no refreshToken and zero DB writes", async () => {
    const { demoAdmin } = await seedFixtures();

    const { app: prodCookieApp } = buildDemoApp({
      cookieSecure: true,
      cookieSameSite: "lax",
    });

    const res = await request(prodCookieApp)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.isDemo, true);
    assert.equal(res.body.data.role, "admin");
    assert.equal(res.body.data.password, undefined);
    assert.equal(res.body.data.refreshTokenHash, undefined);
    assert.equal(res.body.data.avatarFileId, undefined);
    assert.equal(res.body.data.tokenVersion, undefined);

    const setCookies = res.headers["set-cookie"] || [];
    const accessCookieHeader = setCookies.find((c) => c.startsWith("accessToken="));
    const refreshCookieHeader = setCookies.find((c) => c.startsWith("refreshToken="));

    assert.ok(accessCookieHeader);
    assert.match(accessCookieHeader, /HttpOnly/i);
    assert.match(accessCookieHeader, /;\s*Secure\b/i);
    assert.match(accessCookieHeader, /SameSite=Lax/i);

    // refreshToken must be cleared (empty value), never issued
    assert.ok(refreshCookieHeader);
    assert.match(refreshCookieHeader, /^refreshToken=;/);

    const stored = await Employee.findById(demoAdmin._id).select("+refreshTokenHash");
    assert.equal(stored.refreshTokenHash || "", "");
  });

  it("allows demo admin and employee reads while hiding private non-demo admin accounts", async () => {
    const { privateAdmin, demoAdmin, demoEmployee, colleague, dept, task } =
      await seedFixtures();

    const adminLogin = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });
    const adminCookie = formatCookieHeader(parseCookies(adminLogin.headers["set-cookie"]));

    // Dashboard headcount excludes privateAdmin (3 visible: demoAdmin, demoEmployee, colleague)
    const statsRes = await request(app)
      .get("/api/dashboard/stats")
      .set("Cookie", adminCookie);
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.data.employees.total, 3);
    assert.equal(statsRes.body.data.departments.total, 1);
    assert.equal(statsRes.body.data.tasks.total, 1);

    // Employee listing excludes privateAdmin
    const listRes = await request(app)
      .get("/api/employees")
      .set("Cookie", adminCookie);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.pagination.total, 3);
    const emails = listRes.body.data.employees.map((e) => e.email);
    assert.ok(!emails.includes(privateAdmin.email));
    assert.ok(emails.includes(demoAdmin.email));
    assert.ok(emails.includes(demoEmployee.email));
    assert.ok(emails.includes(colleague.email));

    // Direct lookup of private non-demo admin is blocked with 403
    const privateLookup = await request(app)
      .get(`/api/employees/${privateAdmin._id}`)
      .set("Cookie", adminCookie);
    assert.equal(privateLookup.status, 403);

    // Demo admin can read departments, tasks, kanban, analytics, comments, activities
    for (const path of [
      `/api/departments`,
      `/api/departments/${dept._id}`,
      `/api/tasks`,
      `/api/tasks/kanban`,
      `/api/tasks/analytics`,
      `/api/tasks/${task._id}`,
      `/api/tasks/${task._id}/comments`,
      `/api/tasks/${task._id}/activities`,
    ]) {
      const r = await request(app).get(path).set("Cookie", adminCookie);
      assert.equal(r.status, 200, `Expected 200 for demo admin GET ${path}`);
    }

    // Demo employee can read own workspace but NOT admin-only endpoints
    const empLogin = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "employee" });
    const empCookie = formatCookieHeader(parseCookies(empLogin.headers["set-cookie"]));

    for (const path of [
      `/api/dashboard/stats`,
      `/api/departments`,
      `/api/tasks`,
      `/api/tasks/kanban`,
      `/api/tasks/${task._id}`,
      `/api/tasks/${task._id}/comments`,
      `/api/tasks/${task._id}/activities`,
    ]) {
      const r = await request(app).get(path).set("Cookie", empCookie);
      assert.equal(r.status, 200, `Expected 200 for demo employee GET ${path}`);
    }

    const empAdminList = await request(app)
      .get("/api/employees")
      .set("Cookie", empCookie);
    assert.equal(empAdminList.status, 403);
  });

  it("blocks EVERY mutating endpoint server-side (403) for demo admin and demo employee", async () => {
    const { dept, colleague, task, comment } = await seedFixtures();

    for (const role of ["admin", "employee"]) {
      const loginRes = await request(app)
        .post("/api/auth/demo-login")
        .set("Origin", ORIGIN)
        .send({ role });
      const cookie = formatCookieHeader(parseCookies(loginRes.headers["set-cookie"]));

      const mutations = [
        ["patch", "/api/auth/change-password", { currentPassword: "x", newPassword: "NewPassword1" }],
        ["post", "/api/departments", { name: "Shadow Dept" }],
        ["patch", `/api/departments/${dept._id}`, { name: "Renamed" }],
        ["delete", `/api/departments/${dept._id}`],
        ["post", "/api/employees", { name: "X", email: "x@crewflow.local", temporaryPassword: "Password123" }],
        ["patch", `/api/employees/${colleague._id}`, { jobTitle: "Hacked" }],
        ["patch", "/api/employees/me", { bio: "Changed" }],
        ["post", "/api/tasks", { title: "Fake", assignedTo: colleague._id.toString() }],
        ["patch", `/api/tasks/${task._id}`, { title: "Edited" }],
        ["patch", `/api/tasks/${task._id}/status`, { status: "completed" }],
        ["patch", `/api/tasks/${task._id}/assign`, { assignedTo: colleague._id.toString() }],
        ["delete", `/api/tasks/${task._id}`],
        ["post", `/api/tasks/${task._id}/comments`, { body: "Comment" }],
        ["delete", `/api/comments/${comment._id}`],
      ];

      for (const [method, path, body] of mutations) {
        const req = request(app)[method](path).set("Origin", ORIGIN).set("Cookie", cookie);
        const res = body ? await req.send(body) : await req;
        assert.equal(res.status, 403, `Expected 403 for demo ${role} ${method.toUpperCase()} ${path}, got ${res.status}`);
        assert.match(res.body.message, /read-only demo mode/i);
      }

      // Avatar upload also blocked before upload middleware executes
      const avatarRes = await request(app)
        .post("/api/employees/me/avatar")
        .set("Origin", ORIGIN)
        .set("Cookie", cookie)
        .attach("avatar", Buffer.from("fake"), "avatar.png");
      assert.equal(avatarRes.status, 403, `Expected 403 for demo ${role} avatar upload`);
    }
  });

  it("supports concurrent demo visitors and independent logout", async () => {
    await seedFixtures();

    const [visitorA, visitorB] = await Promise.all([
      request(app).post("/api/auth/demo-login").set("Origin", ORIGIN).send({ role: "admin" }),
      request(app).post("/api/auth/demo-login").set("Origin", ORIGIN).send({ role: "admin" }),
    ]);

    const cookieA = formatCookieHeader(parseCookies(visitorA.headers["set-cookie"]));
    const cookieB = formatCookieHeader(parseCookies(visitorB.headers["set-cookie"]));

    // Visitor A logs out
    const logoutA = await request(app)
      .post("/api/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", cookieA);
    assert.equal(logoutA.status, 200);
    assert.match(
      logoutA.headers["set-cookie"].find((c) => c.startsWith("accessToken=")),
      /^accessToken=;/
    );

    // Visitor B remains authenticated and unaffected
    const meB = await request(app).get("/api/auth/me").set("Cookie", cookieB);
    assert.equal(meB.status, 200);
    assert.equal(meB.body.data.isDemo, true);
  });

  it("rejects refresh attempts for demo accounts and enforces emergency kill switch & tokenVersion revocation", async () => {
    const { demoAdmin } = await seedFixtures();

    const loginRes = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });
    const demoCookies = parseCookies(loginRes.headers["set-cookie"]);
    const demoCookieHeader = formatCookieHeader(demoCookies);

    // Refresh with no refresh cookie -> 401
    const noRefresh = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", demoCookieHeader);
    assert.equal(noRefresh.status, 401);

    // Even a validly signed refresh token targeting a demo account is refused with 403
    const forgedRefresh = jwt.sign(
      { sub: demoAdmin._id.toString(), typ: "refresh", jti: "demo-test-jti" },
      config.refreshTokenSecret,
      { expiresIn: "1h" }
    );
    const demoRefresh = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", `refreshToken=${forgedRefresh}`);
    assert.equal(demoRefresh.status, 403);

    // Emergency kill switch: disabling DEMO_MODE_ENABLED kills already-issued demo JWT
    const disabledApp = createApp({
      ...config,
      demoMode: { ...config.demoMode, enabled: false },
    });
    const killedRes = await request(disabledApp)
      .get("/api/auth/me")
      .set("Cookie", demoCookieHeader);
    assert.equal(killedRes.status, 403);
    assert.match(killedRes.body.message, /disabled/i);

    // tokenVersion bump immediately revokes active demo JWT
    await Employee.findByIdAndUpdate(demoAdmin._id, { $inc: { tokenVersion: 1 } });
    const revokedRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", demoCookieHeader);
    assert.equal(revokedRes.status, 401);
  });

  it("blocks demo-to-normal token escalation and role mismatch", async () => {
    const { privateAdmin, demoEmployee } = await seedFixtures();

    // Demo-typed JWT claiming a private non-demo admin subject -> 401
    const escalated = jwt.sign(
      {
        sub: privateAdmin._id.toString(),
        role: "admin",
        typ: "demo_access",
        demo: true,
        pwdAt: 0,
        ver: 0,
      },
      config.accessTokenSecret,
      { expiresIn: "15m" }
    );
    const escalatedRes = await request(app)
      .get("/api/employees")
      .set("Cookie", `accessToken=${escalated}`);
    assert.equal(escalatedRes.status, 401);

    // Normal access JWT claiming a demo account -> 401
    const normalForDemo = jwt.sign(
      {
        sub: demoEmployee._id.toString(),
        role: "employee",
        typ: "access",
        pwdAt: 0,
        ver: 0,
      },
      config.accessTokenSecret,
      { expiresIn: "15m" }
    );
    const normalForDemoRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `accessToken=${normalForDemo}`);
    assert.equal(normalForDemoRes.status, 401);

    // Demo JWT with mismatched role claim -> 401
    const roleMismatch = jwt.sign(
      {
        sub: demoEmployee._id.toString(),
        role: "admin",
        typ: "demo_access",
        demo: true,
        pwdAt: 0,
        ver: 0,
      },
      config.accessTokenSecret,
      { expiresIn: "15m" }
    );
    const mismatchRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `accessToken=${roleMismatch}`);
    assert.equal(mismatchRes.status, 401);
  });

  it("rejects isDemo field in employee create/update/self-update and ignores demo admins for last-admin guard", async () => {
    const { privateAdmin, colleague } = await seedFixtures();

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: privateAdmin.email, password: "PrivatePassword1" });
    assert.equal(loginRes.status, 200);
    const adminCookie = formatCookieHeader(parseCookies(loginRes.headers["set-cookie"]));

    // isDemo rejected on POST /api/employees
    const createWithFlag = await request(app)
      .post("/api/employees")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({
        name: "Sneaky",
        email: "sneaky@crewflow.local",
        temporaryPassword: "Password123",
        isDemo: true,
      });
    assert.equal(createWithFlag.status, 400);

    // isDemo rejected on PATCH /api/employees/:id
    const updateWithFlag = await request(app)
      .patch(`/api/employees/${colleague._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ isDemo: true });
    assert.equal(updateWithFlag.status, 400);

    // isDemo rejected on PATCH /api/employees/me
    const selfWithFlag = await request(app)
      .patch("/api/employees/me")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ isDemo: true });
    assert.equal(selfWithFlag.status, 400);

    // Even though demoAdmin is active with role=admin, privateAdmin is still the
    // last REAL active admin, so self-deactivation/demotion must fail with 409.
    const selfDemote = await request(app)
      .patch(`/api/employees/${privateAdmin._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ role: "employee" });
    assert.equal(selfDemote.status, 409);

    const selfDeactivate = await request(app)
      .patch(`/api/employees/${privateAdmin._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ status: "inactive" });
    assert.equal(selfDeactivate.status, 409);
  });

  it("applies auth rate limiting to POST /api/auth/demo-login", async () => {
    await seedFixtures();
    const { app: limitedApp } = buildDemoApp({
      authRateLimit: { limit: 2, windowMs: 60_000 },
    });

    const r1 = await request(limitedApp)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "employee" });
    const r2 = await request(limitedApp)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "employee" });
    const r3 = await request(limitedApp)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "employee" });

    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
  });

  it("hides and redacts private non-demo admin across departments, tasks, comments, activities, and dashboard", async () => {
    const { dept, privateAdmin, demoEmployee, task, comment } = await seedFixtures();

    // Intentionally place privateAdmin inside a department, as its manager,
    // and as author/actor/assignee to prove backend isolation does NOT rely on
    // privateAdmin having no department.
    await Employee.findByIdAndUpdate(privateAdmin._id, { department: dept._id });
    await Department.findByIdAndUpdate(dept._id, { manager: privateAdmin._id });
    await TaskComment.create({
      task: task._id,
      author: privateAdmin._id,
      body: "Admin note on fictional task.",
    });

    const adminLogin = await request(app)
      .post("/api/auth/demo-login")
      .set("Origin", ORIGIN)
      .send({ role: "admin" });
    const adminCookie = formatCookieHeader(parseCookies(adminLogin.headers["set-cookie"]));

    // Department listing excludes privateAdmin from manager and memberCount
    const deptsRes = await request(app).get("/api/departments").set("Cookie", adminCookie);
    assert.equal(deptsRes.status, 200);
    assert.equal(deptsRes.body.data[0].manager, null);
    assert.equal(deptsRes.body.data[0].memberCount, 2); // demoEmployee + colleague (NOT privateAdmin)
    assert.ok(!JSON.stringify(deptsRes.body.data).includes(privateAdmin.email));
    assert.ok(!JSON.stringify(deptsRes.body.data).includes(privateAdmin.name));

    // Department detail excludes privateAdmin from manager and members array
    const deptDetailRes = await request(app)
      .get(`/api/departments/${dept._id}`)
      .set("Cookie", adminCookie);
    assert.equal(deptDetailRes.status, 200);
    assert.equal(deptDetailRes.body.data.manager, null);
    assert.equal(deptDetailRes.body.data.memberCount, 2);
    assert.ok(!deptDetailRes.body.data.members.some((m) => m._id === privateAdmin._id.toString()));
    assert.ok(!JSON.stringify(deptDetailRes.body.data).includes(privateAdmin.email));

    // Task detail, list, and kanban redact privateAdmin createdBy while keeping task visible
    const taskRes = await request(app).get(`/api/tasks/${task._id}`).set("Cookie", adminCookie);
    assert.equal(taskRes.status, 200);
    assert.equal(taskRes.body.data.createdBy, null);
    assert.equal(taskRes.body.data.assignedTo._id, demoEmployee._id.toString());

    const listTasksRes = await request(app).get("/api/tasks").set("Cookie", adminCookie);
    assert.equal(listTasksRes.status, 200);
    assert.equal(listTasksRes.body.data.tasks[0].createdBy, null);

    const kanbanRes = await request(app).get("/api/tasks/kanban").set("Cookie", adminCookie);
    assert.equal(kanbanRes.status, 200);
    assert.equal(kanbanRes.body.data.inProgress[0].createdBy, null);

    // Dashboard recentTasks also redacts privateAdmin createdBy
    const dashRes = await request(app).get("/api/dashboard/stats").set("Cookie", adminCookie);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.data.recentTasks[0].createdBy, null);

    // Comments redact privateAdmin author while preserving demoEmployee author
    const commentsRes = await request(app)
      .get(`/api/tasks/${task._id}/comments`)
      .set("Cookie", adminCookie);
    assert.equal(commentsRes.status, 200);
    const privateComment = commentsRes.body.data.comments.find((c) => c._id !== comment._id.toString());
    const demoComment = commentsRes.body.data.comments.find((c) => c._id === comment._id.toString());
    assert.equal(privateComment.author, null);
    assert.equal(demoComment.author._id, demoEmployee._id.toString());

    // Activities redact privateAdmin actor
    const activitiesRes = await request(app)
      .get(`/api/tasks/${task._id}/activities`)
      .set("Cookie", adminCookie);
    assert.equal(activitiesRes.status, 200);
    assert.equal(activitiesRes.body.data.activities[0].actor, null);

    // Confirm normal non-demo admin still sees their own full data unmodified
    const normalLogin = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: privateAdmin.email, password: "PrivatePassword1" });
    const normalCookie = formatCookieHeader(parseCookies(normalLogin.headers["set-cookie"]));
    const normalDeptDetail = await request(app)
      .get(`/api/departments/${dept._id}`)
      .set("Cookie", normalCookie);
    assert.equal(normalDeptDetail.status, 200);
    assert.equal(normalDeptDetail.body.data.memberCount, 3);
    assert.equal(normalDeptDetail.body.data.manager._id, privateAdmin._id.toString());
  });
});
