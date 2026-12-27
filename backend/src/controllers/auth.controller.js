const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const {
  validateLoginInput,
  validateDemoLoginInput,
  validateChangePasswordInput,
} = require("../validators/auth.validator");
const authService = require("../services/auth.service");
const { createCookieHelpers } = require("../utils/cookies");

function createAuthController(config) {
  const {
    REFRESH_COOKIE_NAME,
    setAuthCookies,
    setDemoAccessCookie,
    clearAuthCookies,
  } = createCookieHelpers(config);

  const login = asyncHandler(async (req, res) => {
    const credentials = validateLoginInput(req.body);
    const { employee, accessToken, refreshToken } = await authService.login(
      credentials,
      config
    );

    setAuthCookies(res, accessToken, refreshToken);

    res
      .status(200)
      .json(new ApiResponse(200, "Logged in successfully", employee));
  });

  const demoLogin = asyncHandler(async (req, res) => {
    const { role } = validateDemoLoginInput(req.body);
    const { employee, accessToken } = await authService.demoLogin(role, config);

    setDemoAccessCookie(res, accessToken);

    res
      .status(200)
      .json(
        new ApiResponse(200, `Signed in to read-only ${role} demo`, employee)
      );
  });

  const refresh = asyncHandler(async (req, res) => {
    const incomingRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const { employee, accessToken, refreshToken } =
      await authService.refreshSession(incomingRefreshToken, config);

    setAuthCookies(res, accessToken, refreshToken);

    res
      .status(200)
      .json(new ApiResponse(200, "Session refreshed successfully", employee));
  });

  const logout = asyncHandler(async (req, res) => {
    const incomingRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logout(incomingRefreshToken, config);

    clearAuthCookies(res);

    res.status(200).json(new ApiResponse(200, "Logged out successfully"));
  });

  const me = asyncHandler(async (req, res) => {
    res
      .status(200)
      .json(
        new ApiResponse(
          200,
          "Current user fetched",
          authService.sanitizeEmployee(req.employee)
        )
      );
  });

  const changePassword = asyncHandler(async (req, res) => {
    const payload = validateChangePasswordInput(req.body);
    const { employee, accessToken, refreshToken } =
      await authService.changePassword(req.employee._id, payload, config);

    setAuthCookies(res, accessToken, refreshToken);

    res
      .status(200)
      .json(new ApiResponse(200, "Password changed successfully", employee));
  });

  return {
    login,
    demoLogin,
    refresh,
    logout,
    me,
    changePassword,
  };
}

module.exports = { createAuthController };
