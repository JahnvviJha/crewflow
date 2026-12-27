const fs = require("node:fs");
const path = require("node:path");
const yaml = require("yaml");
const helmet = require("helmet");
const swaggerUi = require("swagger-ui-express");

const OPENAPI_PATH = path.resolve(__dirname, "../../docs/openapi.yaml");

function loadOpenApiSpec() {
  const raw = fs.readFileSync(OPENAPI_PATH, "utf8");
  return yaml.parse(raw);
}

function mountSwaggerDocs(app) {
  const spec = loadOpenApiSpec();

  // Swagger UI relies on inline initialization scripts and styles; keep this
  // relaxed CSP scoped strictly to /api/docs so API routes stay locked down.
  const docsCsp = helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:"],
    },
  });

  app.get("/api/docs/openapi.json", (_req, res) => {
    res.json(spec);
  });

  app.use(
    "/api/docs",
    docsCsp,
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: "CrewFlow API Documentation",
      swaggerOptions: {
        persistAuthorization: false,
        withCredentials: true,
        docExpansion: "list",
      },
    })
  );
}

module.exports = { loadOpenApiSpec, mountSwaggerDocs };
