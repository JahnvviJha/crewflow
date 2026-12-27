const { loadEnv } = require("./src/config/env");
const { connectDB, disconnectDB } = require("./src/config/db");
const { createApp } = require("./src/app");

let server;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`[server] ${signal} received. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error("[server] Forced shutdown after timeout.");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await disconnectDB();
    console.log("[server] Shutdown complete.");
    process.exit(exitCode);
  } catch (err) {
    console.error("[server] Error during shutdown:", err.message);
    process.exit(1);
  }
}

async function startServer() {
  const env = loadEnv();

  await connectDB(env.mongoUrl);
  console.log("[db] MongoDB connected.");

  const app = createApp(env);
  server = app.listen(env.port, () => {
    console.log(
      `[server] CrewFlow API listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

process.on("unhandledRejection", (reason) => {
  console.error("[server] Unhandled rejection:", reason);
  shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
  console.error("[server] Uncaught exception:", err);
  shutdown("uncaughtException", 1);
});

startServer().catch((err) => {
  console.error("[server] Startup failed:", err.message);
  process.exit(1);
});
