import { axiosClient } from "../../../api/axiosClient";

export async function fetchDepartments(search = "") {
  const params = search ? { search } : undefined;
  const response = await axiosClient.get("/departments", { params });
  return response.data.data;
}

export async function fetchDepartmentById(id) {
  const response = await axiosClient.get(`/departments/${id}`);
  return response.data.data;
}

export async function createDepartment(payload) {
  const response = await axiosClient.post("/departments", payload);
  return response.data.data;
}

export async function updateDepartment({ id, payload }) {
  const response = await axiosClient.patch(`/departments/${id}`, payload);
  return response.data.data;
}

export async function deleteDepartment(id) {
  const response = await axiosClient.delete(`/departments/${id}`);
  return response.data.data;
}
