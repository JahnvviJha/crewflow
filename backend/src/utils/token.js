const crypto = require("crypto");
const jwt = require("jsonwebtoken");

function generateAccessToken(employee, config) {
  const pwdAt = employee.passwordChangedAt
    ? employee.passwordChangedAt.getTime()
    : 0;

  return jwt.sign(
    {
      sub: employee._id.toString(),
      role: employee.role,
      typ: "access",
      pwdAt,
      ver: employee.tokenVersion || 0,
      jti: crypto.randomUUID(),
    },
    config.accessTokenSecret,
    { expiresIn: config.accessTokenTtl }
  );
}

function generateRefreshToken(employee, config) {
  // Unique jti ensures rotated tokens always differ even within the same second.
  return jwt.sign(
    {
      sub: employee._id.toString(),
      typ: "refresh",
      jti: crypto.randomUUID(),
    },
    config.refreshTokenSecret,
    { expiresIn: config.refreshTokenTtl }
  );
}

function generateDemoAccessToken(employee, config) {
  const pwdAt = employee.passwordChangedAt
    ? employee.passwordChangedAt.getTime()
    : 0;

  return jwt.sign(
    {
      sub: employee._id.toString(),
      role: employee.role,
      typ: "demo_access",
      demo: true,
      pwdAt,
      ver: employee.tokenVersion || 0,
      jti: crypto.randomUUID(),
    },
    config.accessTokenSecret,
    { expiresIn: config.demoMode?.sessionTtl || "30m" }
  );
}

function verifyAccessToken(token, secret) {
  const decoded = jwt.verify(token, secret);
  if (decoded.typ !== "access" || !decoded.sub) {
    throw new jwt.JsonWebTokenError("Invalid access token type");
  }
  return decoded;
}

/**
 * Verifies either a normal access JWT or an explicitly marked read-only demo
 * access JWT. Demo tokens are never accepted by verifyAccessToken().
 */
function verifySessionToken(token, secret) {
  const decoded = jwt.verify(token, secret);
  if (!decoded.sub) {
    throw new jwt.JsonWebTokenError("Invalid session token");
  }
  if (decoded.typ === "access" && !decoded.demo) {
    return { decoded, isDemoToken: false };
  }
  if (decoded.typ === "demo_access" && decoded.demo === true) {
    return { decoded, isDemoToken: true };
  }
  throw new jwt.JsonWebTokenError("Invalid session token type");
}

function verifyRefreshToken(token, secret) {
  const decoded = jwt.verify(token, secret);
  if (decoded.typ !== "refresh" || !decoded.sub) {
    throw new jwt.JsonWebTokenError("Invalid refresh token type");
  }
  return decoded;
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

module.exports = {
  generateAccessToken,
  generateDemoAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifySessionToken,
  verifyRefreshToken,
  hashToken,
};
