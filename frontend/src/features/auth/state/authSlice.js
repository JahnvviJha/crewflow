import { createSlice } from "@reduxjs/toolkit";
import {
  changePasswordUser,
  demoLoginUser,
  initializeSession,
  loginUser,
  logoutUser,
} from "./authThunks";

const initialState = {
  user: null,
  status: "idle", // "idle" | "loading" | "authenticated" | "unauthenticated"
  demoLoadingRole: null, // "admin" | "employee" | null
  isInitialized: false,
  error: null,
  activeEpoch: 0,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    setAuthenticatedUser(state, action) {
      state.user = action.payload;
      state.status = action.payload ? "authenticated" : "unauthenticated";
      state.isInitialized = true;
      state.error = null;
    },
    sessionExpired(state) {
      state.user = null;
      state.status = "unauthenticated";
      state.isInitialized = true;
      state.error = null;
      state.activeEpoch += 1;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(initializeSession.pending, (state) => {
        if (!state.isInitialized) {
          state.status = "loading";
        }
      })
      .addCase(initializeSession.fulfilled, (state, action) => {
        if (action.payload.epoch < state.activeEpoch) return;
        state.user = action.payload.user;
        state.status = "authenticated";
        state.isInitialized = true;
        state.error = null;
        state.activeEpoch = action.payload.epoch;
      })
      .addCase(initializeSession.rejected, (state, action) => {
        const epoch = action.payload?.epoch;
        if (epoch !== undefined && epoch < state.activeEpoch) return;
        state.user = null;
        state.status = "unauthenticated";
        state.isInitialized = true;
        state.error = null;
      })

      .addCase(loginUser.pending, (state) => {
        state.status = "loading";
        state.demoLoadingRole = null;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        if (action.payload.epoch < state.activeEpoch) return;
        state.user = action.payload.user;
        state.status = "authenticated";
        state.demoLoadingRole = null;
        state.isInitialized = true;
        state.error = null;
        state.activeEpoch = action.payload.epoch;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.user = null;
        state.status = "unauthenticated";
        state.demoLoadingRole = null;
        state.isInitialized = true;
        state.error = action.payload?.message || "Unable to sign in";
      })

      .addCase(demoLoginUser.pending, (state, action) => {
        state.status = "loading";
        state.demoLoadingRole = action.meta.arg || null;
        state.error = null;
      })
      .addCase(demoLoginUser.fulfilled, (state, action) => {
        if (action.payload.epoch < state.activeEpoch) return;
        state.user = action.payload.user;
        state.status = "authenticated";
        state.demoLoadingRole = null;
        state.isInitialized = true;
        state.error = null;
        state.activeEpoch = action.payload.epoch;
      })
      .addCase(demoLoginUser.rejected, (state, action) => {
        state.user = null;
        state.status = "unauthenticated";
        state.demoLoadingRole = null;
        state.isInitialized = true;
        state.error = action.payload?.message || "Unable to start demo session";
      })

      .addCase(changePasswordUser.fulfilled, (state, action) => {
        if (action.payload.epoch < state.activeEpoch) return;
        state.user = action.payload.user;
        state.status = "authenticated";
        state.error = null;
        state.activeEpoch = action.payload.epoch;
      })
      .addCase(changePasswordUser.rejected, (state, action) => {
        state.error = action.payload?.message || "Unable to change password";
      })

      .addCase(logoutUser.pending, (state) => {
        state.user = null;
        state.status = "unauthenticated";
        state.demoLoadingRole = null;
        state.error = null;
      })
      .addCase(logoutUser.fulfilled, (state, action) => {
        state.user = null;
        state.status = "unauthenticated";
        state.demoLoadingRole = null;
        state.isInitialized = true;
        state.error = null;
        state.activeEpoch = Math.max(state.activeEpoch, action.payload.epoch);
      });
  },
});

export const { clearAuthError, setAuthenticatedUser, sessionExpired } =
  authSlice.actions;
export default authSlice.reducer;
