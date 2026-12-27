import { axiosClient } from "../../../api/axiosClient";

function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined
    )
  );
}

export async function fetchEmployees(params = {}) {
  const response = await axiosClient.get("/employees", {
    params: cleanParams(params),
  });
  return response.data.data;
}

export async function fetchEmployeeById(id) {
  const response = await axiosClient.get(`/employees/${id}`);
  return response.data.data;
}

export async function createEmployee(payload) {
  const response = await axiosClient.post("/employees", payload);
  return response.data.data;
}

export async function updateEmployee({ id, payload }) {
  const response = await axiosClient.patch(`/employees/${id}`, payload);
  return response.data.data;
}

export async function updateOwnProfile(payload) {
  const response = await axiosClient.patch("/employees/me", payload);
  return response.data.data;
}

export async function uploadOwnAvatar(file, onUploadProgress) {
  const formData = new FormData();
  formData.append("avatar", file);
  const response = await axiosClient.post("/employees/me/avatar", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });
  return response.data.data;
}
