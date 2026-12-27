const crypto = require("crypto");
const { extractDbNameFromUri } = require("../src/config/db");

/**
 * Safety guard executed before any destructive test operation (e.g. deleteMany).
 * Inspects the ACTUAL connected database name rather than trusting NODE_ENV alone.
 */
function assertTestDatabase(
  connection,
  expectedTestUrl,
  devOrProdUrl = process.env.MONGO_URL
) {
  if (!connection || connection.readyState !== 1 || !connection.db) {
    throw new Error("Refusing test cleanup: database is not connected");
  }

  const actualDbName = connection.db.databaseName;
  const expectedDbName = extractDbNameFromUri(expectedTestUrl);

  if (!expectedDbName) {
    throw new Error("Refusing test cleanup: TEST_MONGO_URL has no database name");
  }

  if (!actualDbName.endsWith("_test")) {
    throw new Error(
      `Refusing test cleanup: connected database "${actualDbName}" must end with "_test"`
    );
  }

  if (actualDbName !== expectedDbName) {
    throw new Error(
      `Refusing test cleanup: connected database "${actualDbName}" does not match expected "${expectedDbName}"`
    );
  }

  if (devOrProdUrl) {
    const nonTestDbName = extractDbNameFromUri(devOrProdUrl);
    if (nonTestDbName && actualDbName === nonTestDbName) {
      throw new Error(
        `Refusing test cleanup: test database "${actualDbName}" must differ from MONGO_URL`
      );
    }
  }
}

function buildTestConfig(overrides = {}) {
  return {
    nodeEnv: "test",
    isProduction: false,
    port: 0,
    mongoUrl:
      process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27017/crewflow_test",
    corsOrigins: ["http://localhost:5173"],
    jsonBodyLimit: "1mb",
    accessTokenSecret: crypto.randomBytes(32).toString("hex"),
    refreshTokenSecret: crypto.randomBytes(32).toString("hex"),
    accessTokenTtl: "15m",
    refreshTokenTtl: "7d",
    accessTokenMaxAgeMs: 15 * 60 * 1000,
    refreshTokenMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
    cookieSecure: false,
    cookieSameSite: "lax",
    cookieDomain: null,
    demoMode: {
      enabled: false,
      adminEmail: "",
      employeeEmail: "",
      sessionTtl: "30m",
      sessionMaxAgeMs: 30 * 60 * 1000,
    },
    imagekit: { privateKey: "" },
    rateLimit: { limit: 500 },
    authRateLimit: { limit: 500 },
    ...overrides,
  };
}

function parseCookies(setCookieHeaders = []) {
  const cookies = {};
  for (const header of setCookieHeaders) {
    const [pair] = header.split(";");
    const eqIndex = pair.indexOf("=");
    if (eqIndex > 0) {
      cookies[pair.slice(0, eqIndex).trim()] = pair.slice(eqIndex + 1).trim();
    }
  }
  return cookies;
}

function formatCookieHeader(cookieMap) {
  return Object.entries(cookieMap)
    .filter(([, value]) => value !== "")
    .map(([key, value]) => `${key}=${value}`)
    .join("; ");
}

module.exports = {
  assertTestDatabase,
  buildTestConfig,
  parseCookies,
  formatCookieHeader,
};
