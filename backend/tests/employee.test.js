const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { connectDB, disconnectDB } = require("../src/config/db");
const { getImageKitClient } = require("../src/config/imagekit");
const { createApp } = require("../src/app");
const Department = require("../src/models/department.model");
const Employee = require("../src/models/employee.model");
const {
  assertTestDatabase,
  buildTestConfig,
  parseCookies,
  formatCookieHeader,
} = require("./helpers");

const TEST_MONGO_URL =
  process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27017/crewflow_test";
const ORIGIN = "http://localhost:5173";

// Minimal valid 1x1 PNG header/bytes for signature validation tests
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);
const VALID_JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

async function loginAs(app, email, password = "Password123") {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Origin", ORIGIN)
    .send({ email, password });
  assert.equal(res.status, 200);
  return parseCookies(res.headers["set-cookie"]);
}

describe("Employee Management & Avatar Upload API (crewflow_test)", () => {
  let connection;
  let app;

  before(async () => {
    connection = await connectDB(TEST_MONGO_URL);
    assertTestDatabase(connection, TEST_MONGO_URL);
    app = createApp(buildTestConfig({ mongoUrl: TEST_MONGO_URL }));
  });

  beforeEach(async () => {
    assertTestDatabase(connection, TEST_MONGO_URL);
    await Employee.deleteMany({});
    await Department.deleteMany({});
  });

  after(async () => {
    if (connection && connection.readyState === 1) {
      assertTestDatabase(connection, TEST_MONGO_URL);
      await Employee.deleteMany({});
      await Department.deleteMany({});
      await disconnectDB();
    }
  });

  it("allows admin to onboard employee with temp password, forces mustChangePassword, and hides secrets", async () => {
    const admin = await Employee.create({
      name: "Root Admin",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const dept = await Department.create({ name: "Engineering" });
    const adminCookies = await loginAs(app, admin.email);

    // Reject bcrypt >72-byte password
    const tooLongPw = await request(app)
      .post("/api/employees")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies))
      .send({
        name: "Too Long",
        email: "long@crewflow.local",
        temporaryPassword: "A1" + "a".repeat(71),
      });
    assert.equal(tooLongPw.status, 400);

    const res = await request(app)
      .post("/api/employees")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies))
      .send({
        name: "New Hire",
        email: "hire@crewflow.local",
        temporaryPassword: "TempPassword1",
        role: "employee",
        jobTitle: "Backend Engineer",
        department: dept._id.toString(),
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.mustChangePassword, true);
    assert.equal(res.body.data.status, "active");
    assert.equal(res.body.data.department.name, "Engineering");
    assert.equal(res.body.data.password, undefined);
    assert.equal(res.body.data.refreshTokenHash, undefined);
    assert.equal(res.body.data.avatarFileId, undefined);

    // Duplicate email -> 409
    const dup = await request(app)
      .post("/api/employees")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies))
      .send({
        name: "Dup Hire",
        email: "HIRE@CREWFLOW.LOCAL",
        temporaryPassword: "TempPassword1",
      });
    assert.equal(dup.status, 409);

    // Invalid department ref -> 404
    const badDept = await request(app)
      .post("/api/employees")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies))
      .send({
        name: "Ghost Dept",
        email: "ghost@crewflow.local",
        temporaryPassword: "TempPassword1",
        department: "507f1f77bcf86cd799439011",
      });
    assert.equal(badDept.status, 404);

    // New hire can login but cannot access /api/employees/me until changing password
    const hireCookies = await loginAs(app, "hire@crewflow.local", "TempPassword1");
    const blocked = await request(app)
      .patch("/api/employees/me")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(hireCookies))
      .send({ name: "Updated Name" });
    assert.equal(blocked.status, 403);
  });

  it("supports escaped regex search, filtering, and capped pagination", async () => {
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const eng = await Department.create({ name: "Engineering" });

    await Employee.create([
      {
        name: "Aarav (Core)",
        email: "aarav@crewflow.local",
        password: "Password123",
        department: eng._id,
        jobTitle: "SDE",
      },
      {
        name: "Riya Verma",
        email: "riya@crewflow.local",
        password: "Password123",
        status: "inactive",
      },
    ]);

    const adminCookies = await loginAs(app, admin.email);

    // Regex metacharacters in search must not crash or match everything
    const regexSearch = await request(app)
      .get("/api/employees?search=(Core)&limit=500")
      .set("Cookie", formatCookieHeader(adminCookies));
    assert.equal(regexSearch.status, 200);
    assert.equal(regexSearch.body.data.employees.length, 1);
    assert.equal(regexSearch.body.data.employees[0].name, "Aarav (Core)");
    assert.equal(regexSearch.body.data.pagination.limit, 100);

    const unassigned = await request(app)
      .get("/api/employees?department=unassigned&status=inactive")
      .set("Cookie", formatCookieHeader(adminCookies));
    assert.equal(unassigned.status, 200);
    assert.equal(unassigned.body.data.employees.length, 1);
    assert.equal(unassigned.body.data.employees[0].email, "riya@crewflow.local");
  });

  it("clears department manager on reassignment or deactivation and revokes refresh session", async () => {
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const eng = await Department.create({ name: "Engineering" });
    const ops = await Department.create({ name: "Operations" });

    const lead = await Employee.create({
      name: "Lead Eng",
      email: "lead@crewflow.local",
      password: "Password123",
      department: eng._id,
      status: "active",
    });
    await Department.findByIdAndUpdate(eng._id, { manager: lead._id });

    const adminCookies = await loginAs(app, admin.email);
    const leadCookies = await loginAs(app, lead.email);

    // Reassigning lead to Operations clears manager on Engineering
    const moveRes = await request(app)
      .patch(`/api/employees/${lead._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies))
      .send({ department: ops._id.toString() });
    assert.equal(moveRes.status, 200);

    const engAfterMove = await Department.findById(eng._id);
    assert.equal(engAfterMove.manager, null);

    // Set lead as manager of Operations, then deactivate lead
    await Department.findByIdAndUpdate(ops._id, { manager: lead._id });
    const deactivateRes = await request(app)
      .patch(`/api/employees/${lead._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies))
      .send({ status: "inactive" });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.body.data.status, "inactive");

    const opsAfterDeact = await Department.findById(ops._id);
    assert.equal(opsAfterDeact.manager, null);

    // Refresh session must be invalidated immediately
    const stored = await Employee.findById(lead._id).select("+refreshTokenHash");
    assert.equal(stored.refreshTokenHash, "");

    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(leadCookies));
    assert.equal(refreshRes.status, 403);

    // Reactivate employee
    const reactivateRes = await request(app)
      .patch(`/api/employees/${lead._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies))
      .send({ status: "active" });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.body.data.status, "active");

    // Pre-deactivation access token must NOT become valid again after reactivation
    const revivedAccess = await request(app)
      .get("/api/auth/me")
      .set("Cookie", formatCookieHeader(leadCookies));
    assert.equal(revivedAccess.status, 401);

    // Hard delete endpoint must not exist
    const hardDel = await request(app)
      .delete(`/api/employees/${lead._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(adminCookies));
    assert.equal(hardDel.status, 404);
  });

  it("protects the last active administrator from deactivation or demotion (sequential and concurrent)", async () => {
    const admin1 = await Employee.create({
      name: "Admin One",
      email: "admin1@crewflow.local",
      password: "Password123",
      role: "admin",
      status: "active",
    });
    const admin1Cookies = await loginAs(app, admin1.email);

    // Sequential self-demotion and self-deactivation blocked
    const demoteOnly = await request(app)
      .patch(`/api/employees/${admin1._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(admin1Cookies))
      .send({ role: "employee" });
    assert.equal(demoteOnly.status, 409);

    const deactivateOnly = await request(app)
      .patch(`/api/employees/${admin1._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(admin1Cookies))
      .send({ status: "inactive" });
    assert.equal(deactivateOnly.status, 409);

    // Add second active admin and try concurrent mutual deactivation
    const admin2 = await Employee.create({
      name: "Admin Two",
      email: "admin2@crewflow.local",
      password: "Password123",
      role: "admin",
      status: "active",
    });
    const admin2Cookies = await loginAs(app, admin2.email);

    await Promise.all([
      request(app)
        .patch(`/api/employees/${admin2._id}`)
        .set("Origin", ORIGIN)
        .set("Cookie", formatCookieHeader(admin1Cookies))
        .send({ status: "inactive" }),
      request(app)
        .patch(`/api/employees/${admin1._id}`)
        .set("Origin", ORIGIN)
        .set("Cookie", formatCookieHeader(admin2Cookies))
        .send({ status: "inactive" }),
    ]);

    const activeAdmins = await Employee.countDocuments({
      role: "admin",
      status: "active",
    });
    assert.ok(activeAdmins >= 1, "At least one active admin must remain");
  });

  it("enforces self-profile allowlisting and blocks employee access to other profiles and admin routes", async () => {
    const emp1 = await Employee.create({
      name: "Emp One",
      email: "emp1@crewflow.local",
      password: "Password123",
      role: "employee",
    });
    const emp2 = await Employee.create({
      name: "Emp Two",
      email: "emp2@crewflow.local",
      password: "Password123",
      role: "employee",
    });

    const emp1Cookies = await loginAs(app, emp1.email);

    // Cannot list employees
    const listRes = await request(app)
      .get("/api/employees")
      .set("Cookie", formatCookieHeader(emp1Cookies));
    assert.equal(listRes.status, 403);

    // Can view own profile
    const selfGet = await request(app)
      .get(`/api/employees/${emp1._id}`)
      .set("Cookie", formatCookieHeader(emp1Cookies));
    assert.equal(selfGet.status, 200);

    // Cannot view another employee profile (IDOR)
    const otherGet = await request(app)
      .get(`/api/employees/${emp2._id}`)
      .set("Cookie", formatCookieHeader(emp1Cookies));
    assert.equal(otherGet.status, 403);

    // Static /me must allow updating name and bio
    const okPatch = await request(app)
      .patch("/api/employees/me")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(emp1Cookies))
      .send({ name: "Emp One Updated", bio: "Working on CrewFlow" });
    assert.equal(okPatch.status, 200);
    assert.equal(okPatch.body.data.bio, "Working on CrewFlow");

    // Restricted fields on /me rejected with 400
    const escalate = await request(app)
      .patch("/api/employees/me")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(emp1Cookies))
      .send({ role: "admin", status: "inactive" });
    assert.equal(escalate.status, 400);
  });

  it("validates avatar uploads (MIME, magic-byte signature, size, auth) and returns 503 when ImageKit is unconfigured", async () => {
    const emp = await Employee.create({
      name: "Avatar User",
      email: "avatar@crewflow.local",
      password: "Password123",
      role: "employee",
    });
    const tempEmp = await Employee.create({
      name: "Temp User",
      email: "temp-avatar@crewflow.local",
      password: "Password123",
      mustChangePassword: true,
    });

    // Unauthenticated -> 401
    const unauth = await request(app)
      .post("/api/employees/me/avatar")
      .set("Origin", ORIGIN)
      .attach("avatar", VALID_PNG_BUFFER, {
        filename: "pic.png",
        contentType: "image/png",
      });
    assert.equal(unauth.status, 401);

    // mustChangePassword user -> 403
    const tempCookies = await loginAs(app, tempEmp.email);
    const tempUpload = await request(app)
      .post("/api/employees/me/avatar")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(tempCookies))
      .attach("avatar", VALID_PNG_BUFFER, {
        filename: "pic.png",
        contentType: "image/png",
      });
    assert.equal(tempUpload.status, 403);

    const empCookies = await loginAs(app, emp.email);

    // Invalid MIME type -> 400
    const badMime = await request(app)
      .post("/api/employees/me/avatar")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(empCookies))
      .attach("avatar", Buffer.from("<script>alert(1)</script>"), {
        filename: "evil.svg",
        contentType: "image/svg+xml",
      });
    assert.equal(badMime.status, 400);

    // Fake PNG (text bytes claiming image/png) -> 400
    const fakeSig = await request(app)
      .post("/api/employees/me/avatar")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(empCookies))
      .attach("avatar", Buffer.from("not actually a png"), {
        filename: "fake.png",
        contentType: "image/png",
      });
    assert.equal(fakeSig.status, 400);

    // Mismatched signature (JPEG bytes claiming image/png) -> 400
    const mismatchSig = await request(app)
      .post("/api/employees/me/avatar")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(empCookies))
      .attach("avatar", VALID_JPEG_BUFFER, {
        filename: "spoof.png",
        contentType: "image/png",
      });
    assert.equal(mismatchSig.status, 400);

    // Oversized file (>2 MB) -> 413
    const oversized = await request(app)
      .post("/api/employees/me/avatar")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(empCookies))
      .attach("avatar", Buffer.alloc(2 * 1024 * 1024 + 10, 0), {
        filename: "big.png",
        contentType: "image/png",
      });
    assert.equal(oversized.status, 413);

    // Valid PNG with missing ImageKit credentials -> 503
    const missingCreds = await request(app)
      .post("/api/employees/me/avatar")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(empCookies))
      .attach("avatar", VALID_PNG_BUFFER, {
        filename: "real.png",
        contentType: "image/png",
      });
    assert.equal(missingCreds.status, 503);
    assert.match(missingCreds.body.message, /not configured/);

    // Verify replacement @imagekit/nodejs SDK exposes files.upload and files.delete
    const sdkClient = getImageKitClient({ privateKey: "dummy_test_key" });
    assert.equal(typeof sdkClient.files.upload, "function");
    assert.equal(typeof sdkClient.files.delete, "function");
  });
});
