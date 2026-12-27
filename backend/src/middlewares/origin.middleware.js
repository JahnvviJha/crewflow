const ApiError = require("../utils/ApiError");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const SIMPLE_FORM_CONTENT_TYPES = [
  "application/x-www-form-urlencoded",
  "multipart/form-data",
  "text/plain",
];

function isBrowserLikeRequest(req) {
  const secFetchSite = req.get("Sec-Fetch-Site");
  if (secFetchSite) {
    return true;
  }

  const userAgent = req.get("User-Agent") || "";
  if (userAgent.includes("Mozilla/")) {
    return true;
  }

  const contentType = (req.get("Content-Type") || "").toLowerCase();
  return SIMPLE_FORM_CONTENT_TYPES.some((type) => contentType.startsWith(type));
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated state-changing requests.
 * 1. If Origin is present, it must match the explicit allowlist.
 * 2. Else if Referer is present, its origin must match the explicit allowlist.
 * 3. Else if auth cookies are sent by a browser-like request (Sec-Fetch-Site,
 *    browser User-Agent, or HTML form Content-Type), reject with 403 unless
 *    Sec-Fetch-Site is explicitly "same-origin".
 * Non-browser local API tools (curl/Postman/Supertest sending JSON without
 * browser headers) remain usable for local testing.
 */
function createOriginValidator(allowedOrigins = []) {
  const allowSet = new Set(allowedOrigins);

  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      return next();
    }

    const originHeader = req.get("Origin");
    if (originHeader) {
      if (allowSet.has(originHeader)) {
        return next();
      }
      return next(new ApiError(403, "Forbidden: untrusted request origin"));
    }

    const refererHeader = req.get("Referer");
    if (refererHeader) {
      try {
        const refererOrigin = new URL(refererHeader).origin;
        if (allowSet.has(refererOrigin)) {
          return next();
        }
      } catch {
        // Invalid Referer URL falls through to 403 below.
      }
      return next(new ApiError(403, "Forbidden: untrusted request referer"));
    }

    const hasAuthCookies = Boolean(
      req.cookies?.accessToken || req.cookies?.refreshToken
    );

    if (hasAuthCookies && isBrowserLikeRequest(req)) {
      const secFetchSite = (req.get("Sec-Fetch-Site") || "").toLowerCase();
      if (secFetchSite === "same-origin") {
        return next();
      }
      return next(
        new ApiError(
          403,
          "Forbidden: missing Origin or Referer on cookie-authenticated request"
        )
      );
    }

    return next();
  };
}

module.exports = { createOriginValidator };
