const mongoose = require("mongoose");

const DEFAULT_SERVER_SELECTION_TIMEOUT_MS = 15000;

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

const registeredConnections = new WeakSet();

function extractDbNameFromUri(mongoUrl) {
  try {
    const parsed = new URL(mongoUrl);
    const name = parsed.pathname.replace(/^\/+/, "");
    return name || "";
  } catch {
    return "";
  }
}

function sanitizeDbErrorMessage(err) {
  const raw = err && typeof err.message === "string" ? err.message : String(err || "Unknown error");
  return raw.replace(/mongodb(\+srv)?:\/\/[^\s"'`]+/gi, "[REDACTED_MONGO_URI]");
}

/**
 * Registers Mongoose lifecycle listeners once per connection instance so
 * transient Atlas/network errors are logged safely instead of becoming
 * unhandled EventEmitter crashes or duplicating logs across reconnects.
 */
function registerDbListeners(connection = mongoose.connection, { logger = console } = {}) {
  if (!connection || typeof connection.on !== "function") {
    return false;
  }

  if (registeredConnections.has(connection)) {
    return false;
  }

  registeredConnections.add(connection);

  connection.on("error", (err) => {
    logger.error(`[db] MongoDB connection error: ${sanitizeDbErrorMessage(err)}`);
  });

  connection.on("disconnected", () => {
    logger.warn("[db] MongoDB disconnected.");
  });

  connection.on("reconnected", () => {
    logger.log("[db] MongoDB reconnected.");
  });

  return true;
}

async function connectDB(mongoUrl, options = {}) {
  if (!mongoUrl) {
    throw new Error("Database connection URI is required");
  }

  registerDbListeners(mongoose.connection, { logger: options.logger || console });

  await mongoose.connect(mongoUrl, {
    serverSelectionTimeoutMS:
      options.serverSelectionTimeoutMS ?? DEFAULT_SERVER_SELECTION_TIMEOUT_MS,
  });

  return mongoose.connection;
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function getDbStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || "unknown";
}

module.exports = {
  DEFAULT_SERVER_SELECTION_TIMEOUT_MS,
  connectDB,
  disconnectDB,
  getDbStatus,
  extractDbNameFromUri,
  registerDbListeners,
  sanitizeDbErrorMessage,
};
