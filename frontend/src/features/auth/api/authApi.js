import { axiosClient } from "../../../api/axiosClient";

export async function fetchCurrentUser() {
  const response = await axiosClient.get("/auth/me");
  return response.data.data;
}

export async function loginRequest(credentials) {
  const response = await axiosClient.post("/auth/login", credentials);
  return response.data.data;
}

export async function demoLoginRequest(role) {
  const response = await axiosClient.post("/auth/demo-login", { role });
  return response.data.data;
}

export async function logoutRequest() {
  const response = await axiosClient.post("/auth/logout");
  return response.data;
}

export async function changePasswordRequest(payload) {
  const response = await axiosClient.patch("/auth/change-password", payload);
  return response.data.data;
}
