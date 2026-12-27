const mongoose = require("mongoose");

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

function extractDbNameFromUri(mongoUrl) {
  try {
    const parsed = new URL(mongoUrl);
    const name = parsed.pathname.replace(/^\/+/, "");
    return name || "";
  } catch {
    return "";
  }
}

async function connectDB(mongoUrl) {
  if (!mongoUrl) {
    throw new Error("Database connection URI is required");
  }

  await mongoose.connect(mongoUrl, {
    serverSelectionTimeoutMS: 5000,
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
  connectDB,
  disconnectDB,
  getDbStatus,
  extractDbNameFromUri,
};
