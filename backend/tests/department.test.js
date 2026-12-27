const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { connectDB, disconnectDB } = require("../src/config/db");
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

async function loginAs(app, email, password = "Password123") {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Origin", ORIGIN)
    .send({ email, password });
  assert.equal(res.status, 200);
  return formatCookieHeader(parseCookies(res.headers["set-cookie"]));
}

describe("Department Management API (crewflow_test)", () => {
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

  it("creates, lists, searches, and updates departments with live member counts", async () => {
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const adminCookie = await loginAs(app, admin.email);

    const createRes = await request(app)
      .post("/api/departments")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ name: "Engineering", description: "Builds CrewFlow" });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.memberCount, 0);
    assert.equal(createRes.body.data.manager, null);
    const deptId = createRes.body.data._id;

    // Duplicate name rejected with 409
    const dupRes = await request(app)
      .post("/api/departments")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ name: "Engineering" });
    assert.equal(dupRes.status, 409);

    // Reject manager assignment during creation
    const mgrAtCreate = await request(app)
      .post("/api/departments")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ name: "Design", manager: admin._id.toString() });
    assert.equal(mgrAtCreate.status, 400);

    // Reject unexpected bulk-like employees array field
    const extraField = await request(app)
      .post("/api/departments")
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ name: "QA", employees: [admin._id.toString()] });
    assert.equal(extraField.status, 400);

    // Add 1 active and 1 inactive employee directly in Engineering
    const lead = await Employee.create({
      name: "Dev Lead",
      email: "lead@crewflow.local",
      password: "Password123",
      department: deptId,
      status: "active",
    });
    await Employee.create({
      name: "Former Dev",
      email: "former@crewflow.local",
      password: "Password123",
      department: deptId,
      status: "inactive",
    });

    // Update name, description, and assign valid active member as manager
    const patchRes = await request(app)
      .patch(`/api/departments/${deptId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({
        name: "Product Engineering",
        description: "Core software team",
        manager: lead._id.toString(),
      });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.memberCount, 2);
    assert.equal(patchRes.body.data.activeMemberCount, 1);
    assert.equal(patchRes.body.data.manager._id, lead._id.toString());

    const listRes = await request(app)
      .get("/api/departments?search=Product")
      .set("Cookie", adminCookie);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 1);
    assert.equal(listRes.body.data[0].memberCount, 2);
  });

  it("enforces manager membership and active-status rules", async () => {
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const adminCookie = await loginAs(app, admin.email);

    const eng = await Department.create({ name: "Engineering" });
    const sales = await Department.create({ name: "Sales" });

    const salesEmp = await Employee.create({
      name: "Sales Rep",
      email: "rep@crewflow.local",
      password: "Password123",
      department: sales._id,
      status: "active",
    });
    const inactiveEngEmp = await Employee.create({
      name: "Inactive Eng",
      email: "inactive@crewflow.local",
      password: "Password123",
      department: eng._id,
      status: "inactive",
    });

    // Invalid ObjectId
    const badId = await request(app)
      .patch(`/api/departments/${eng._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ manager: "not-an-object-id" });
    assert.equal(badId.status, 400);

    // Non-existent employee
    const missingEmp = await request(app)
      .patch(`/api/departments/${eng._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ manager: "507f1f77bcf86cd799439011" });
    assert.equal(missingEmp.status, 404);

    // Active employee from another department -> 400
    const wrongDept = await request(app)
      .patch(`/api/departments/${eng._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ manager: salesEmp._id.toString() });
    assert.equal(wrongDept.status, 400);

    // Inactive employee from same department -> 400
    const inactiveMgr = await request(app)
      .patch(`/api/departments/${eng._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie)
      .send({ manager: inactiveEngEmp._id.toString() });
    assert.equal(inactiveMgr.status, 400);
  });

  it("blocks deleting departments referenced by active or inactive employees and deletes empty ones", async () => {
    const admin = await Employee.create({
      name: "Admin User",
      email: "admin@crewflow.local",
      password: "Password123",
      role: "admin",
    });
    const adminCookie = await loginAs(app, admin.email);

    const occupied = await Department.create({ name: "Operations" });
    const empty = await Department.create({ name: "Legal" });

    // Only an inactive employee references Operations -> must STILL block 409
    await Employee.create({
      name: "Past Employee",
      email: "past@crewflow.local",
      password: "Password123",
      department: occupied._id,
      status: "inactive",
    });

    const blocked = await request(app)
      .delete(`/api/departments/${occupied._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie);
    assert.equal(blocked.status, 409);

    const deleted = await request(app)
      .delete(`/api/departments/${empty._id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", adminCookie);
    assert.equal(deleted.status, 200);
    assert.equal(await Department.findById(empty._id), null);
  });

  it("restricts employee access to read-only own department without leaking unnecessary fields", async () => {
    const eng = await Department.create({ name: "Engineering" });
    const hr = await Department.create({ name: "HR" });

    const emp = await Employee.create({
      name: "Engineer One",
      email: "eng1@crewflow.local",
      password: "Password123",
      department: eng._id,
      role: "employee",
    });
    await Employee.create({
      name: "Engineer Two",
      email: "eng2@crewflow.local",
      password: "Password123",
      department: eng._id,
      role: "employee",
    });
    await Employee.create({
      name: "Inactive Eng",
      email: "eng-inactive@crewflow.local",
      password: "Password123",
      department: eng._id,
      status: "inactive",
    });

    const empCookie = await loginAs(app, emp.email);

    const listRes = await request(app)
      .get("/api/departments")
      .set("Cookie", empCookie);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 1);
    assert.equal(listRes.body.data[0].name, "Engineering");

    const ownRes = await request(app)
      .get(`/api/departments/${eng._id}`)
      .set("Cookie", empCookie);
    assert.equal(ownRes.status, 200);
    // Employee sees only active peers, with no email/secrets exposed
    assert.equal(ownRes.body.data.members.length, 2);
    assert.equal(ownRes.body.data.members[0].email, undefined);
    assert.equal(ownRes.body.data.members[0].password, undefined);

    const otherRes = await request(app)
      .get(`/api/departments/${hr._id}`)
      .set("Cookie", empCookie);
    assert.equal(otherRes.status, 403);

    const createRes = await request(app)
      .post("/api/departments")
      .set("Origin", ORIGIN)
      .set("Cookie", empCookie)
      .send({ name: "Shadow" });
    assert.equal(createRes.status, 403);

    // Confirm no bulk assignment endpoints exist
    const bulkRes = await request(app)
      .post(`/api/departments/${eng._id}/members`)
      .set("Origin", ORIGIN)
      .set("Cookie", empCookie)
      .send({ employees: [emp._id.toString()] });
    assert.equal(bulkRes.status, 404);
  });
});
