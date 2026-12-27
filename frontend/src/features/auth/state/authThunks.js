import { createAsyncThunk } from "@reduxjs/toolkit";
import {
  advanceAuthEpoch,
  getAuthEpoch,
} from "../../../api/axiosClient";
import { queryClient } from "../../../app/queryClient";
import { getErrorMessage } from "../../../utils/formatters";
import {
  changePasswordRequest,
  fetchCurrentUser,
  loginRequest,
  logoutRequest,
} from "../api/authApi";

export const initializeSession = createAsyncThunk(
  "auth/initializeSession",
  async (_, { rejectWithValue }) => {
    const epoch = getAuthEpoch();
    try {
      const user = await fetchCurrentUser();
      return { user, epoch };
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Not authenticated"),
        status: error?.response?.status || null,
        epoch,
      });
    }
  }
);

export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async (credentials, { rejectWithValue }) => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const epoch = advanceAuthEpoch();

    try {
      const user = await loginRequest(credentials);
      return { user, epoch };
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Unable to sign in"),
        status: error?.response?.status || null,
        epoch,
      });
    }
  }
);

export const changePasswordUser = createAsyncThunk(
  "auth/changePasswordUser",
  async (payload, { rejectWithValue }) => {
    const epoch = advanceAuthEpoch();

    try {
      const user = await changePasswordRequest(payload);
      return { user, epoch };
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Unable to change password"),
        status: error?.response?.status || null,
        epoch,
      });
    }
  }
);

export const logoutUser = createAsyncThunk(
  "auth/logoutUser",
  async () => {
    // Advance epoch immediately so any in-flight refresh or query cannot restore state.
    advanceAuthEpoch();
    await queryClient.cancelQueries();
    queryClient.clear();

    try {
      await logoutRequest();
    } catch {
      // Clear client auth state even if network/cookie revocation fails.
    }

    return { epoch: getAuthEpoch() };
  }
);
