const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const request = require("supertest");

const { connectDB, disconnectDB } = require("../src/config/db");
const { createApp } = require("../src/app");
const Department = require("../src/models/department.model");
const Employee = require("../src/models/employee.model");
const {
  createAuthMiddleware,
  requirePasswordChanged,
} = require("../src/middlewares/auth.middleware");
const { requireRole } = require("../src/middlewares/role.middleware");
const {
  assertTestDatabase,
  buildTestConfig,
  parseCookies,
  formatCookieHeader,
} = require("./helpers");

const TEST_MONGO_URL =
  process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27017/crewflow_test";

const ORIGIN = "http://localhost:5173";

function buildAuthTestApp(overrides = {}) {
  const config = buildTestConfig({ mongoUrl: TEST_MONGO_URL, ...overrides });
  const authenticate = createAuthMiddleware(config);

  const app = createApp({
    ...config,
    mountExtraRoutes(expressApp) {
      expressApp.get(
        "/api/test/protected",
        authenticate,
        requirePasswordChanged,
        (req, res) => res.json({ success: true, userId: req.employee._id })
      );
      expressApp.get(
        "/api/test/admin-only",
        authenticate,
        requirePasswordChanged,
        requireRole("admin"),
        (req, res) => res.json({ success: true, role: req.employee.role })
      );
    },
  });

  return { app, config };
}

async function createFixtureEmployee(overrides = {}) {
  return Employee.create({
    name: "Test Employee",
    email: `emp-${Math.random().toString(36).slice(2, 8)}@crewflow.local`,
    password: "Password123",
    role: "employee",
    status: "active",
    mustChangePassword: false,
    ...overrides,
  });
}

describe("Models, Authentication & RBAC integration (crewflow_test)", () => {
  let connection;
  let app;
  let config;

  before(async () => {
    connection = await connectDB(TEST_MONGO_URL);
    assertTestDatabase(connection, TEST_MONGO_URL);
    ({ app, config } = buildAuthTestApp());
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

  it("reports 200 healthy on GET /api/health when connected to test DB", async () => {
    const res = await request(app).get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.data.database, "connected");
    assert.equal(res.body.data.status, "ok");
  });

  it("does not expose public POST /api/auth/register", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .set("Origin", ORIGIN)
      .send({ name: "X", email: "x@crewflow.local", password: "Password123" });
    assert.equal(res.status, 404);
  });

  it("hashes password in DB, enforces Department relationship, and strips secrets", async () => {
    const dept = await Department.create({
      name: "Engineering",
      description: "Core product team",
    });

    const emp = await createFixtureEmployee({
      email: "DEV@CREWFLOW.LOCAL",
      department: dept._id,
    });

    const raw = await Employee.findById(emp._id).select(
      "+password +refreshTokenHash +avatarFileId"
    );
    assert.equal(raw.email, "dev@crewflow.local");
    assert.notEqual(raw.password, "Password123");
    assert.match(raw.password, /^\$2[ab]\$10\$/);

    const defaultQuery = await Employee.findById(emp._id);
    assert.equal(defaultQuery.password, undefined);
    assert.equal(defaultQuery.refreshTokenHash, undefined);
    assert.equal(defaultQuery.avatarFileId, undefined);
  });

  it("logs in successfully, sets httpOnly cookies, and hides secrets", async () => {
    const dept = await Department.create({ name: "Operations" });
    await createFixtureEmployee({
      email: "alice@crewflow.local",
      password: "Password123",
      department: dept._id,
    });

    const res = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "  ALICE@CREWFLOW.LOCAL ", password: "Password123" });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.email, "alice@crewflow.local");
    assert.equal(res.body.data.department.name, "Operations");
    assert.equal(res.body.data.password, undefined);
    assert.equal(res.body.data.refreshTokenHash, undefined);
    assert.equal(res.body.data.avatarFileId, undefined);

    const setCookies = res.headers["set-cookie"] || [];
    assert.equal(setCookies.length, 2);
    assert.ok(setCookies.every((c) => /HttpOnly/i.test(c)));
    assert.ok(setCookies.every((c) => /SameSite=Lax/i.test(c)));
    assert.ok(setCookies.every((c) => !/;\s*Secure\b/i.test(c)));

    const cookies = parseCookies(setCookies);
    assert.ok(cookies.accessToken);
    assert.ok(cookies.refreshToken);
  });

  it("returns generic 401 for unknown email or wrong password", async () => {
    await createFixtureEmployee({
      email: "bob@crewflow.local",
      password: "Password123",
    });

    const badEmail = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "nobody@crewflow.local", password: "Password123" });

    const badPass = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "bob@crewflow.local", password: "WrongPassword1" });

    assert.equal(badEmail.status, 401);
    assert.equal(badPass.status, 401);
    assert.equal(badEmail.body.message, badPass.body.message);
  });

  it("rejects inactive accounts on login (after password check), refresh, and protected routes", async () => {
    const emp = await createFixtureEmployee({
      email: "inactive@crewflow.local",
      password: "Password123",
      status: "active",
    });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    const cookies = parseCookies(loginRes.headers["set-cookie"]);

    // Deactivate account after login
    await Employee.findByIdAndUpdate(emp._id, { status: "inactive" });

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", formatCookieHeader(cookies));
    assert.equal(meRes.status, 403);

    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(cookies));
    assert.equal(refreshRes.status, 403);

    const reloginWrongPw = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "WrongPassword1" });
    assert.equal(reloginWrongPw.status, 401);

    const reloginRightPw = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    assert.equal(reloginRightPw.status, 403);
  });

  it("validates access tokens on /api/auth/me and rejects missing/invalid/expired tokens", async () => {
    const emp = await createFixtureEmployee({
      email: "me@crewflow.local",
      password: "Password123",
    });

    const missing = await request(app).get("/api/auth/me");
    assert.equal(missing.status, 401);

    const bad = await request(app)
      .get("/api/auth/me")
      .set("Cookie", "accessToken=not-a-valid-jwt");
    assert.equal(bad.status, 401);

    const expired = jwt.sign(
      { sub: emp._id.toString(), role: emp.role, typ: "access", pwdAt: 0 },
      config.accessTokenSecret,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `accessToken=${expired}`);
    assert.equal(expiredRes.status, 401);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    const cookies = parseCookies(loginRes.headers["set-cookie"]);

    // Sending refreshToken in place of accessToken must fail type verification
    const wrongTypeRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `accessToken=${cookies.refreshToken}`);
    assert.equal(wrongTypeRes.status, 401);

    const okRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", formatCookieHeader(cookies));
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.data.email, emp.email);
    assert.equal(okRes.body.data.password, undefined);
    assert.equal(okRes.body.data.refreshTokenHash, undefined);
  });

  it("rotates refresh tokens uniquely, rejects replayed tokens, and handles concurrent refresh atomically", async () => {
    const emp = await createFixtureEmployee({
      email: "rotate@crewflow.local",
      password: "Password123",
    });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    const firstCookies = parseCookies(loginRes.headers["set-cookie"]);

    // Two simultaneous refresh calls presenting the exact same token
    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/auth/refresh")
        .set("Origin", ORIGIN)
        .set("Cookie", formatCookieHeader(firstCookies)),
      request(app)
        .post("/api/auth/refresh")
        .set("Origin", ORIGIN)
        .set("Cookie", formatCookieHeader(firstCookies)),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 401]);

    const winner = r1.status === 200 ? r1 : r2;
    const secondCookies = parseCookies(winner.headers["set-cookie"]);
    assert.notEqual(secondCookies.refreshToken, firstCookies.refreshToken);

    // Replaying the old token again must fail
    const replay = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(firstCookies));
    assert.equal(replay.status, 401);

    // Stored hash must not equal the raw token
    const stored = await Employee.findById(emp._id).select("+refreshTokenHash");
    assert.ok(stored.refreshTokenHash);
    assert.notEqual(stored.refreshTokenHash, secondCookies.refreshToken);

    // New rotated token still works
    const nextRes = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(secondCookies));
    assert.equal(nextRes.status, 200);
  });

  it("revokes refresh token on logout without letting a stale token wipe a newer session", async () => {
    const emp = await createFixtureEmployee({
      email: "logout@crewflow.local",
      password: "Password123",
    });

    const login1 = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    const session1 = parseCookies(login1.headers["set-cookie"]);

    const login2 = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    const session2 = parseCookies(login2.headers["set-cookie"]);

    // Logging out with stale session1 must NOT revoke active session2
    const staleLogout = await request(app)
      .post("/api/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(session1));
    assert.equal(staleLogout.status, 200);

    const session2Refresh = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(session2));
    assert.equal(session2Refresh.status, 200);

    const session3 = parseCookies(session2Refresh.headers["set-cookie"]);

    const realLogout = await request(app)
      .post("/api/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(session3));
    assert.equal(realLogout.status, 200);

    const afterLogout = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(session3));
    assert.equal(afterLogout.status, 401);
  });

  it("enforces mustChangePassword on ordinary routes while allowing /me, /refresh, /change-password, and /logout", async () => {
    const emp = await createFixtureEmployee({
      email: "temp@crewflow.local",
      password: "TempPassword1",
      mustChangePassword: true,
    });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "TempPassword1" });
    const oldCookies = parseCookies(loginRes.headers["set-cookie"]);

    // Blocked on ordinary protected route
    const blocked = await request(app)
      .get("/api/test/protected")
      .set("Cookie", formatCookieHeader(oldCookies));
    assert.equal(blocked.status, 403);
    assert.match(blocked.body.message, /Password change required/);

    // Allowed on /auth/me and /auth/refresh
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", formatCookieHeader(oldCookies));
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.mustChangePassword, true);

    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(oldCookies));
    assert.equal(refreshRes.status, 200);
    const refreshedCookies = parseCookies(refreshRes.headers["set-cookie"]);

    // Wrong current password rejected
    const wrongCurrent = await request(app)
      .patch("/api/auth/change-password")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(refreshedCookies))
      .send({ currentPassword: "WrongPassword1", newPassword: "NewPassword9" });
    assert.equal(wrongCurrent.status, 401);

    // Valid password change clears flag and rotates cookies
    const changeRes = await request(app)
      .patch("/api/auth/change-password")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(refreshedCookies))
      .send({ currentPassword: "TempPassword1", newPassword: "NewPassword9" });
    assert.equal(changeRes.status, 200);
    assert.equal(changeRes.body.data.mustChangePassword, false);

    const newCookies = parseCookies(changeRes.headers["set-cookie"]);

    // Old access token and old refresh token are immediately invalid
    const oldAccess = await request(app)
      .get("/api/auth/me")
      .set("Cookie", formatCookieHeader(refreshedCookies));
    assert.equal(oldAccess.status, 401);

    const oldRefresh = await request(app)
      .post("/api/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(refreshedCookies));
    assert.equal(oldRefresh.status, 401);

    // New cookies unlock ordinary protected routes immediately
    const unlocked = await request(app)
      .get("/api/test/protected")
      .set("Cookie", formatCookieHeader(newCookies));
    assert.equal(unlocked.status, 200);

    // Logout still works for a mustChangePassword user
    const logoutTemp = await request(app)
      .post("/api/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(newCookies));
    assert.equal(logoutTemp.status, 200);
  });

  it("enforces role-based authorization (admin vs employee)", async () => {
    const admin = await createFixtureEmployee({
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const emp = await createFixtureEmployee({
      email: "member@crewflow.local",
      password: "Password123",
      role: "employee",
    });

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: admin.email, password: "Password123" });
    const empLogin = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });

    const adminRes = await request(app)
      .get("/api/test/admin-only")
      .set("Cookie", formatCookieHeader(parseCookies(adminLogin.headers["set-cookie"])));
    assert.equal(adminRes.status, 200);

    const empRes = await request(app)
      .get("/api/test/admin-only")
      .set("Cookie", formatCookieHeader(parseCookies(empLogin.headers["set-cookie"])));
    assert.equal(empRes.status, 403);
  });

  it("blocks cookie-authenticated CSRF requests omitting Origin/Referer from browser contexts while allowing JSON API tools", async () => {
    const emp = await createFixtureEmployee({
      email: "csrf@crewflow.local",
      password: "Password123",
    });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    const cookies = parseCookies(loginRes.headers["set-cookie"]);

    // Browser-like request omitting both Origin and Referer -> blocked 403
    const browserNoOrigin = await request(app)
      .post("/api/auth/logout")
      .set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
      .set("Cookie", formatCookieHeader(cookies));
    assert.equal(browserNoOrigin.status, 403);

    // Cross-site Sec-Fetch-Site without Origin/Referer -> blocked 403
    const crossSiteFetch = await request(app)
      .post("/api/auth/logout")
      .set("Sec-Fetch-Site", "cross-site")
      .set("Cookie", formatCookieHeader(cookies));
    assert.equal(crossSiteFetch.status, 403);

    // Simple HTML form Content-Type without Origin/Referer -> blocked 403
    const formNoOrigin = await request(app)
      .post("/api/auth/logout")
      .set("Content-Type", "application/x-www-form-urlencoded")
      .set("Cookie", formatCookieHeader(cookies));
    assert.equal(formNoOrigin.status, 403);

    // Legitimate non-browser local API tool (no Origin/Referer/Sec-Fetch-Site/Mozilla) -> allowed 200
    const cliTool = await request(app)
      .post("/api/auth/logout")
      .set("Content-Type", "application/json")
      .set("User-Agent", "curl/8.5.0")
      .set("Cookie", formatCookieHeader(cookies));
    assert.equal(cliTool.status, 200);
  });

  it("enforces auth-specific rate limiting on login", async () => {
    const limited = buildAuthTestApp({ authRateLimit: { limit: 2, windowMs: 60_000 } });

    await request(limited.app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "a@crewflow.local", password: "Password123" });
    await request(limited.app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "a@crewflow.local", password: "Password123" });
    const third = await request(limited.app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "a@crewflow.local", password: "Password123" });

    assert.equal(third.status, 429);
    assert.equal(third.body.success, false);
  });

  it("rejects bcrypt >72-byte passwords and handles concurrent password changes atomically", async () => {
    const emp = await createFixtureEmployee({
      email: "concurrent-pw@crewflow.local",
      password: "Password123",
    });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: emp.email, password: "Password123" });
    const cookies = parseCookies(loginRes.headers["set-cookie"]);

    const tooLong = await request(app)
      .patch("/api/auth/change-password")
      .set("Origin", ORIGIN)
      .set("Cookie", formatCookieHeader(cookies))
      .send({
        currentPassword: "Password123",
        newPassword: "A1" + "x".repeat(71),
      });
    assert.equal(tooLong.status, 400);

    const [p1, p2] = await Promise.all([
      request(app)
        .patch("/api/auth/change-password")
        .set("Origin", ORIGIN)
        .set("Cookie", formatCookieHeader(cookies))
        .send({ currentPassword: "Password123", newPassword: "NewPassword1" }),
      request(app)
        .patch("/api/auth/change-password")
        .set("Origin", ORIGIN)
        .set("Cookie", formatCookieHeader(cookies))
        .send({ currentPassword: "Password123", newPassword: "NewPassword2" }),
    ]);

    const statuses = [p1.status, p2.status].sort();
    assert.deepEqual(statuses, [200, 409]);
  });
});
