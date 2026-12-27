const dotenv = require("dotenv");

const VALID_NODE_ENVS = ["development", "test", "production"];
const VALID_SAMESITE = ["lax", "strict", "none"];

const DURATION_MULTIPLIERS_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

function parseDurationToMs(value, label) {
  const match = /^(\d+)([smhd])$/.exec(String(value || "").trim());
  if (!match) {
    throw new Error(
      `${label} must be a positive duration such as 15m, 1h, or 7d`
    );
  }

  const amount = Number(match[1]);
  if (amount <= 0) {
    throw new Error(`${label} must be greater than zero`);
  }

  return amount * DURATION_MULTIPLIERS_MS[match[2]];
}

function parseBoolean(rawValue, defaultValue, label) {
  if (rawValue === undefined || rawValue === "") {
    return defaultValue;
  }
  if (rawValue === "true") return true;
  if (rawValue === "false") return false;
  throw new Error(`${label} must be "true" or "false"`);
}

function parseOrigins(rawValue, nodeEnv) {
  if (!rawValue || !rawValue.trim()) {
    if (nodeEnv === "production") {
      throw new Error("CORS_ORIGINS is required in production");
    }
    return ["http://localhost:5173"];
  }

  const origins = rawValue
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const origin of origins) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid URL in CORS_ORIGINS: ${origin}`);
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`CORS_ORIGINS entry must use http or https: ${origin}`);
    }

    if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
      throw new Error(
        `CORS_ORIGINS entry must be an origin without path/query/hash: ${origin}`
      );
    }
  }

  return origins.map((origin) => new URL(origin).origin);
}

function isValidMongoUrl(value) {
  return (
    typeof value === "string" &&
    (value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"))
  );
}

function validateSecret(value, label, nodeEnv) {
  if (!value || !String(value).trim()) {
    throw new Error(`${label} is required`);
  }
  const trimmed = String(value).trim();
  if (nodeEnv === "production" && trimmed.length < 32) {
    throw new Error(`${label} must be at least 32 characters in production`);
  }
  return trimmed;
}

/**
 * Loads and validates environment variables.
 * Cookie flags (COOKIE_SECURE, COOKIE_SAMESITE) are explicitly configured from
 * deployment topology rather than blindly tied to NODE_ENV.
 */
function loadEnv(rawEnv = process.env, { loadDotenv = true } = {}) {
  const initialNodeEnv = rawEnv.NODE_ENV || "development";

  // Never auto-load a developer's .env file during automated test runs.
  if (loadDotenv && initialNodeEnv !== "test") {
    dotenv.config({ quiet: true });
  }

  const nodeEnv = rawEnv.NODE_ENV || "development";
  if (!VALID_NODE_ENVS.includes(nodeEnv)) {
    throw new Error(
      `NODE_ENV must be one of: ${VALID_NODE_ENVS.join(", ")}`
    );
  }

  const port = Number(rawEnv.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  const mongoUrl =
    nodeEnv === "test" ? rawEnv.TEST_MONGO_URL : rawEnv.MONGO_URL;

  if (nodeEnv !== "test") {
    if (!mongoUrl || !mongoUrl.trim()) {
      throw new Error("MONGO_URL is required");
    }
    if (!isValidMongoUrl(mongoUrl.trim())) {
      throw new Error(
        "MONGO_URL must start with mongodb:// or mongodb+srv://"
      );
    }
  } else if (mongoUrl && !isValidMongoUrl(mongoUrl.trim())) {
    throw new Error(
      "TEST_MONGO_URL must start with mongodb:// or mongodb+srv://"
    );
  }

  const corsOrigins = parseOrigins(rawEnv.CORS_ORIGINS, nodeEnv);
  const jsonBodyLimit = (rawEnv.JSON_BODY_LIMIT || "1mb").trim();

  const accessTokenSecret = validateSecret(
    rawEnv.ACCESS_TOKEN_SECRET,
    "ACCESS_TOKEN_SECRET",
    nodeEnv
  );
  const refreshTokenSecret = validateSecret(
    rawEnv.REFRESH_TOKEN_SECRET,
    "REFRESH_TOKEN_SECRET",
    nodeEnv
  );

  if (accessTokenSecret === refreshTokenSecret) {
    throw new Error(
      "ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different"
    );
  }

  const accessTokenTtl = (rawEnv.ACCESS_TOKEN_TTL || "15m").trim();
  const refreshTokenTtl = (rawEnv.REFRESH_TOKEN_TTL || "7d").trim();
  const accessTokenMaxAgeMs = parseDurationToMs(
    accessTokenTtl,
    "ACCESS_TOKEN_TTL"
  );
  const refreshTokenMaxAgeMs = parseDurationToMs(
    refreshTokenTtl,
    "REFRESH_TOKEN_TTL"
  );

  const cookieSecure = parseBoolean(
    rawEnv.COOKIE_SECURE,
    false,
    "COOKIE_SECURE"
  );
  const cookieSameSite = (rawEnv.COOKIE_SAMESITE || "lax")
    .trim()
    .toLowerCase();

  if (!VALID_SAMESITE.includes(cookieSameSite)) {
    throw new Error(
      `COOKIE_SAMESITE must be one of: ${VALID_SAMESITE.join(", ")}`
    );
  }

  if (cookieSameSite === "none" && !cookieSecure) {
    throw new Error(
      "COOKIE_SECURE must be true when COOKIE_SAMESITE is none"
    );
  }

  const cookieDomain = (rawEnv.COOKIE_DOMAIN || "").trim() || null;

  const imagekit = {
    privateKey: (rawEnv.IMAGEKIT_PRIVATE_KEY || "").trim(),
  };

  const demoEnabled = parseBoolean(
    rawEnv.DEMO_MODE_ENABLED,
    false,
    "DEMO_MODE_ENABLED"
  );
  const demoSessionTtl = (rawEnv.DEMO_SESSION_TTL || "30m").trim();
  const demoSessionMaxAgeMs = parseDurationToMs(
    demoSessionTtl,
    "DEMO_SESSION_TTL"
  );
  const demoMode = {
    enabled: demoEnabled,
    adminEmail: (rawEnv.DEMO_ADMIN_EMAIL || "").trim().toLowerCase(),
    employeeEmail: (rawEnv.DEMO_EMPLOYEE_EMAIL || "").trim().toLowerCase(),
    sessionTtl: demoSessionTtl,
    sessionMaxAgeMs: demoSessionMaxAgeMs,
  };

  return {
    nodeEnv,
    isProduction: nodeEnv === "production",
    port,
    mongoUrl: mongoUrl ? mongoUrl.trim() : "",
    corsOrigins,
    jsonBodyLimit,
    accessTokenSecret,
    refreshTokenSecret,
    accessTokenTtl,
    refreshTokenTtl,
    accessTokenMaxAgeMs,
    refreshTokenMaxAgeMs,
    cookieSecure,
    cookieSameSite,
    cookieDomain,
    imagekit,
    demoMode,
  };
}

module.exports = { loadEnv, parseOrigins, parseDurationToMs };
