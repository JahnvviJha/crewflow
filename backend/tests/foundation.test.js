const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { EventEmitter } = require("node:events");
const { loadEnv } = require("../src/config/env");
const {
  DEFAULT_SERVER_SELECTION_TIMEOUT_MS,
  registerDbListeners,
  sanitizeDbErrorMessage,
  connectDB,
} = require("../src/config/db");
const { createApp } = require("../src/app");
const ApiError = require("../src/utils/ApiError");
const ApiResponse = require("../src/utils/ApiResponse");
const { normalizeError } = require("../src/middlewares/error.middleware");
const { assertTestDatabase } = require("./helpers");

const BASE_TEST_SECRETS = {
  ACCESS_TOKEN_SECRET: "test-access-secret-value-for-unit-tests-only",
  REFRESH_TOKEN_SECRET: "test-refresh-secret-value-for-unit-tests-only",
};

function buildTestApp(overrides = {}) {
  return createApp({
    nodeEnv: "test",
    isProduction: false,
    corsOrigins: ["http://localhost:5173"],
    jsonBodyLimit: "10kb",
    accessTokenSecret: BASE_TEST_SECRETS.ACCESS_TOKEN_SECRET,
    refreshTokenSecret: BASE_TEST_SECRETS.REFRESH_TOKEN_SECRET,
    accessTokenTtl: "15m",
    refreshTokenTtl: "7d",
    accessTokenMaxAgeMs: 15 * 60 * 1000,
    refreshTokenMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
    cookieSecure: false,
    cookieSameSite: "lax",
    cookieDomain: null,
    rateLimit: { limit: 100 },
    authRateLimit: { limit: 100 },
    ...overrides,
  });
}

describe("Environment validation", () => {
  it("throws when MONGO_URL is missing outside test mode", () => {
    assert.throws(
      () =>
        loadEnv(
          { NODE_ENV: "development", PORT: "4000", ...BASE_TEST_SECRETS },
          { loadDotenv: false }
        ),
      /MONGO_URL is required/
    );
  });

  it("requires CORS_ORIGINS in production", () => {
    assert.throws(
      () =>
        loadEnv(
          {
            NODE_ENV: "production",
            MONGO_URL: "mongodb://127.0.0.1:27017/crewflow_prod",
            ...BASE_TEST_SECRETS,
          },
          { loadDotenv: false }
        ),
      /CORS_ORIGINS is required/
    );
  });

  it("rejects identical access and refresh secrets", () => {
    assert.throws(
      () =>
        loadEnv(
          {
            NODE_ENV: "test",
            ACCESS_TOKEN_SECRET: "same-secret",
            REFRESH_TOKEN_SECRET: "same-secret",
          },
          { loadDotenv: false }
        ),
      /must be different/
    );
  });

  it("rejects SameSite=none when COOKIE_SECURE is false", () => {
    assert.throws(
      () =>
        loadEnv(
          {
            NODE_ENV: "test",
            COOKIE_SAMESITE: "none",
            COOKIE_SECURE: "false",
            ...BASE_TEST_SECRETS,
          },
          { loadDotenv: false }
        ),
      /COOKIE_SECURE must be true/
    );
  });

  it("rejects invalid PORT and malformed CORS origin", () => {
    assert.throws(
      () =>
        loadEnv(
          { NODE_ENV: "test", PORT: "99999", ...BASE_TEST_SECRETS },
          { loadDotenv: false }
        ),
      /PORT must be an integer/
    );

    assert.throws(
      () =>
        loadEnv(
          {
            NODE_ENV: "test",
            CORS_ORIGINS: "http://localhost:5173/some-path",
            ...BASE_TEST_SECRETS,
          },
          { loadDotenv: false }
        ),
      /without path\/query\/hash/
    );
  });

  it("uses TEST_MONGO_URL instead of MONGO_URL when NODE_ENV is test", () => {
    const config = loadEnv(
      {
        NODE_ENV: "test",
        MONGO_URL: "mongodb://127.0.0.1:27017/crewflow_dev",
        TEST_MONGO_URL: "mongodb://127.0.0.1:27017/crewflow_test",
        ...BASE_TEST_SECRETS,
      },
      { loadDotenv: false }
    );
    assert.equal(config.mongoUrl, "mongodb://127.0.0.1:27017/crewflow_test");
  });
});

describe("Test database isolation guard", () => {
  it("refuses to operate on a non-test database name or dev DB", () => {
    assert.throws(
      () =>
        assertTestDatabase(
          { readyState: 1, db: { databaseName: "crewflow_dev" } },
          "mongodb://127.0.0.1:27017/crewflow_dev"
        ),
      /must end with "_test"/
    );

    assert.throws(
      () =>
        assertTestDatabase(
          { readyState: 1, db: { databaseName: "crewflow_test" } },
          "mongodb://127.0.0.1:27017/other_test"
        ),
      /does not match/
    );

    assert.throws(
      () =>
        assertTestDatabase(
          { readyState: 1, db: { databaseName: "crewflow_test" } },
          "mongodb://127.0.0.1:27017/crewflow_test",
          "mongodb://127.0.0.1:27017/crewflow_test"
        ),
      /must differ from MONGO_URL/
    );
  });
});

describe("Database connection lifecycle listeners and sanitization", () => {
  it("uses 15s default serverSelectionTimeoutMS and rejects missing URI", async () => {
    assert.equal(DEFAULT_SERVER_SELECTION_TIMEOUT_MS, 15000);
    await assert.rejects(() => connectDB(""), /Database connection URI is required/);
  });

  it("registers error/disconnected/reconnected listeners once and sanitizes URIs", () => {
    const fakeConn = new EventEmitter();
    const logs = { error: [], warn: [], log: [] };
    const logger = {
      error: (msg) => logs.error.push(msg),
      warn: (msg) => logs.warn.push(msg),
      log: (msg) => logs.log.push(msg),
    };

    assert.equal(registerDbListeners(fakeConn, { logger }), true);
    // Repeated registration must be a no-op (no duplicate listeners/logs).
    assert.equal(registerDbListeners(fakeConn, { logger }), false);
    assert.equal(fakeConn.listenerCount("error"), 1);
    assert.equal(fakeConn.listenerCount("disconnected"), 1);
    assert.equal(fakeConn.listenerCount("reconnected"), 1);

    // Emitting error must log cleanly (sanitizing credentials) instead of crashing.
    fakeConn.emit(
      "error",
      new Error("Failed connecting to mongodb+srv://alice:secret@cluster.mongodb.net/crewflow_demo?authSource=admin")
    );
    fakeConn.emit("disconnected");
    fakeConn.emit("reconnected");

    assert.equal(logs.error.length, 1);
    assert.doesNotMatch(logs.error[0], /alice:secret/);
    assert.match(logs.error[0], /\[REDACTED_MONGO_URI\]/);
    assert.equal(logs.warn.length, 1);
    assert.equal(logs.log.length, 1);
    assert.equal(
      sanitizeDbErrorMessage(new Error("mongodb://u:p@127.0.0.1:27017/db")),
      "[REDACTED_MONGO_URI]"
    );
  });
});

describe("ApiError, ApiResponse, and error normalization", () => {
  it("builds consistent ApiResponse envelopes", () => {
    const ok = new ApiResponse(200, "ok", { id: 1 });
    assert.deepEqual(
      { ...ok },
      { success: true, statusCode: 200, message: "ok", data: { id: 1 } }
    );
  });

  it("normalizes Mongoose-like ValidationError, CastError, duplicate key, and JWT errors", () => {
    const validationErr = normalizeError({
      name: "ValidationError",
      errors: { email: { path: "email", message: "Email is required" } },
    });
    assert.equal(validationErr.statusCode, 400);
    assert.equal(validationErr.errors[0].field, "email");

    const castErr = normalizeError({ name: "CastError", path: "_id" });
    assert.equal(castErr.statusCode, 400);
    assert.match(castErr.message, /_id/);

    const dupErr = normalizeError({ code: 11000, keyPattern: { email: 1 } });
    assert.equal(dupErr.statusCode, 409);
    assert.match(dupErr.message, /email/);

    const jwtErr = normalizeError({ name: "TokenExpiredError" });
    assert.equal(jwtErr.statusCode, 401);
  });

  it("preserves ApiError fields", () => {
    const err = normalizeError(new ApiError(403, "Denied"));
    assert.equal(err.statusCode, 403);
    assert.equal(err.message, "Denied");
  });
});

describe("Express foundation HTTP behavior", () => {
  it("reports 503 degraded on GET /api/health when DB is disconnected, with security headers", async () => {
    const app = buildTestApp();
    const res = await request(app).get("/api/health");

    assert.equal(res.status, 503);
    assert.equal(res.body.success, false);
    assert.equal(res.body.statusCode, 503);
    assert.equal(res.body.data.status, "degraded");
    assert.equal(res.body.data.database, "disconnected");
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.ok(res.headers["x-frame-options"]);
  });

  it("returns JSON 404 for unknown routes", async () => {
    const app = buildTestApp();
    const res = await request(app).get("/api/does-not-exist");

    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.statusCode, 404);
    assert.match(res.body.message, /Route not found/);
  });

  it("allows configured CORS origin and blocks untrusted origin", async () => {
    const app = buildTestApp();

    const allowed = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5173");
    assert.equal(
      allowed.headers["access-control-allow-origin"],
      "http://localhost:5173"
    );
    assert.equal(allowed.headers["access-control-allow-credentials"], "true");

    const blocked = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.success, false);
  });

  it("blocks state-changing requests with untrusted Referer", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/api/health")
      .set("Referer", "https://evil.example.com/attack");

    assert.equal(res.status, 403);
    assert.match(res.body.message, /untrusted request referer/);
  });

  it("returns 400 on malformed JSON body", async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post("/api/nonexistent")
      .set("Content-Type", "application/json")
      .send("{bad json");

    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Invalid JSON payload");
  });

  it("returns 413 when JSON body exceeds configured limit", async () => {
    const app = buildTestApp({ jsonBodyLimit: "1kb" });
    const res = await request(app)
      .post("/api/nonexistent")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ data: "a".repeat(2048) }));

    assert.equal(res.status, 413);
    assert.equal(res.body.success, false);
  });

  it("exempts /api/health from rate limiting while enforcing JSON 429 on ordinary API routes", async () => {
    const app = buildTestApp({ rateLimit: { limit: 2, windowMs: 60_000 } });

    // Health checks remain exempt even past the configured threshold.
    for (let i = 0; i < 4; i += 1) {
      const health = await request(app).get("/api/health");
      assert.equal(health.status, 503); // DB disconnected in unit test, never 429
      assert.equal(health.headers["ratelimit"], undefined);
      assert.equal(health.headers["ratelimit-policy"], undefined);
    }

    // Ordinary API endpoints still enforce rate limiting with JSON 429.
    const first = await request(app).get("/api/does-not-exist");
    const second = await request(app).get("/api/does-not-exist");
    const third = await request(app).get("/api/does-not-exist");

    assert.equal(first.status, 404);
    assert.equal(second.status, 404);
    assert.equal(third.status, 429);
    assert.equal(third.body.success, false);
    assert.equal(third.body.statusCode, 429);
  });

  it("serves OpenAPI 3.0.3 spec and Swagger UI at /api/docs", async () => {
    const app = buildTestApp();

    const specRes = await request(app).get("/api/docs/openapi.json");
    assert.equal(specRes.status, 200);
    assert.equal(specRes.body.openapi, "3.0.3");
    assert.equal(specRes.body.info.title, "CrewFlow API");

    const httpMethods = new Set(["get", "post", "put", "patch", "delete"]);
    const documentedOps = [];
    for (const [routePath, methods] of Object.entries(specRes.body.paths || {})) {
      for (const method of Object.keys(methods)) {
        if (httpMethods.has(method.toLowerCase())) {
          documentedOps.push(`${method.toUpperCase()} ${routePath}`);
        }
      }
    }
    assert.equal(documentedOps.length, 32);
    assert.ok(documentedOps.includes("POST /api/auth/demo-login"));
    assert.ok(documentedOps.includes("POST /api/auth/refresh"));
    assert.ok(documentedOps.includes("POST /api/employees/me/avatar"));
    assert.ok(documentedOps.includes("GET /api/tasks/kanban"));
    assert.ok(documentedOps.includes("DELETE /api/comments/{commentId}"));
    assert.ok(documentedOps.includes("GET /api/dashboard/stats"));
    assert.ok(!documentedOps.some((op) => op.includes("/register")));

    const uiRes = await request(app).get("/api/docs/");
    assert.equal(uiRes.status, 200);
    assert.match(uiRes.headers["content-type"] || "", /text\/html/);
    assert.match(uiRes.text, /CrewFlow API Documentation/);
    // Ensure docs route allows inline init scripts while API routes keep strict script-src 'self'.
    assert.match(uiRes.headers["content-security-policy"] || "", /script-src 'self' 'unsafe-inline'/);

    const healthRes = await request(app).get("/api/health");
    assert.match(
      healthRes.headers["content-security-policy"] || "",
      /script-src 'self'(;|$)/
    );
    assert.equal(specRes.body.servers[0].url, "/");
    assert.equal(specRes.body.servers[1].url, "http://localhost:4000");
  });

  it("enables single-hop trust proxy only in production and isolates client IPs for rate limiting", async () => {
    const devApp = buildTestApp({ nodeEnv: "development", isProduction: false });
    assert.equal(devApp.get("trust proxy"), false);

    const prodApp = buildTestApp({
      nodeEnv: "production",
      isProduction: true,
      rateLimit: { limit: 1, windowMs: 60_000 },
    });
    assert.equal(prodApp.get("trust proxy"), 1);

    // Client A exhausts its 1-request quota on an ordinary API route
    // (spoofed leftmost IP is ignored by 1-hop trust).
    const firstA = await request(prodApp)
      .get("/api/does-not-exist")
      .set("X-Forwarded-For", "198.51.100.99, 203.0.113.10");
    assert.equal(firstA.status, 404);

    const secondA = await request(prodApp)
      .get("/api/does-not-exist")
      .set("X-Forwarded-For", "198.51.100.1, 203.0.113.10");
    assert.equal(secondA.status, 429);

    // Client B still has its own independent quota.
    const firstB = await request(prodApp)
      .get("/api/does-not-exist")
      .set("X-Forwarded-For", "203.0.113.20");
    assert.equal(firstB.status, 404);
  });
});
