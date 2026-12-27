const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");

const ApiError = require("./utils/ApiError");
const ApiResponse = require("./utils/ApiResponse");
const { getDbStatus } = require("./config/db");
const { mountSwaggerDocs } = require("./config/swagger");
const { createOriginValidator } = require("./middlewares/origin.middleware");
const { createApiRateLimiter } = require("./middlewares/rateLimit.middleware");
const { createAuthRouter } = require("./routes/auth.routes");
const { createDepartmentRouter } = require("./routes/department.routes");
const { createEmployeeRouter } = require("./routes/employee.routes");
const { createTaskRouter } = require("./routes/task.routes");
const { createCommentRouter } = require("./routes/comment.routes");
const { createDashboardRouter } = require("./routes/dashboard.routes");
const {
  notFoundHandler,
  createErrorHandler,
} = require("./middlewares/error.middleware");

function createApp(config) {
  const app = express();
  const allowedOrigins = new Set(config.corsOrigins || []);

  if (config.isProduction) {
    // Render terminates TLS behind a single reverse-proxy hop; trusting 1 hop
    // lets express-rate-limit key by client IP without trusting spoofed chains.
    app.set("trust proxy", 1);
  }

  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new ApiError(403, "Origin not allowed by CORS"));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  app.use(express.json({ limit: config.jsonBodyLimit || "1mb" }));
  app.use(cookieParser());
  app.use(createOriginValidator(config.corsOrigins || []));

  mountSwaggerDocs(app);

  // Health checks must stay exempt from API rate limiting so Render's periodic
  // probes never trigger 429 failures and restart loops.
  // Always reflect actual database connectivity, including during tests.
  app.get("/api/health", (req, res) => {
    const dbStatus = getDbStatus();
    const isHealthy = dbStatus === "connected";
    const statusCode = isHealthy ? 200 : 503;

    res.status(statusCode).json(
      new ApiResponse(
        statusCode,
        isHealthy
          ? "CrewFlow API is running"
          : "CrewFlow API is running without an active database connection",
        {
          status: isHealthy ? "ok" : "degraded",
          environment: config.nodeEnv,
          database: dbStatus,
          uptimeSeconds: Math.floor(process.uptime()),
        }
      )
    );
  });

  app.use("/api", createApiRateLimiter(config.rateLimit));

  app.use("/api/auth", createAuthRouter(config));
  app.use("/api/departments", createDepartmentRouter(config));
  app.use("/api/employees", createEmployeeRouter(config));
  app.use("/api/tasks", createTaskRouter(config));
  app.use("/api/comments", createCommentRouter(config));
  app.use("/api/dashboard", createDashboardRouter(config));

  // Optional hook used by tests to mount ephemeral routes exercising middleware
  // such as requireRole and requirePasswordChanged without altering production routes.
  if (typeof config.mountExtraRoutes === "function") {
    config.mountExtraRoutes(app);
  }

  app.use(notFoundHandler);
  app.use(
    createErrorHandler({
      isProduction: config.isProduction,
      silent: config.nodeEnv === "test",
    })
  );

  return app;
}

module.exports = { createApp };
