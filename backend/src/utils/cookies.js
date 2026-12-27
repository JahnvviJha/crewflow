const ACCESS_COOKIE_NAME = "accessToken";
const REFRESH_COOKIE_NAME = "refreshToken";

function createCookieHelpers(config) {
  const baseOptions = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: "/",
    ...(config.cookieDomain ? { domain: config.cookieDomain } : {}),
  };

  function setAuthCookies(res, accessToken, refreshToken) {
    res.cookie(ACCESS_COOKIE_NAME, accessToken, {
      ...baseOptions,
      maxAge: config.accessTokenMaxAgeMs,
    });
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...baseOptions,
      maxAge: config.refreshTokenMaxAgeMs,
    });
  }

  function setDemoAccessCookie(res, demoAccessToken) {
    res.cookie(ACCESS_COOKIE_NAME, demoAccessToken, {
      ...baseOptions,
      maxAge: config.demoMode?.sessionMaxAgeMs || 30 * 60 * 1000,
    });
    // Ensure demo sessions never carry a refresh token cookie.
    res.clearCookie(REFRESH_COOKIE_NAME, baseOptions);
  }

  function clearAuthCookies(res) {
    // Clearing cookies requires matching path/domain/secure/sameSite attributes.
    res.clearCookie(ACCESS_COOKIE_NAME, baseOptions);
    res.clearCookie(REFRESH_COOKIE_NAME, baseOptions);
  }

  return {
    ACCESS_COOKIE_NAME,
    REFRESH_COOKIE_NAME,
    baseOptions,
    setAuthCookies,
    setDemoAccessCookie,
    clearAuthCookies,
  };
}

module.exports = {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  createCookieHelpers,
};
