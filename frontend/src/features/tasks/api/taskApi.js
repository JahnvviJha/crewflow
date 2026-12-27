import { axiosClient } from "../../../api/axiosClient";

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined
    )
  );
}

export async function fetchTasks(params = {}) {
  const response = await axiosClient.get("/tasks", {
    params: cleanParams(params),
  });
  return response.data.data;
}

export async function fetchKanbanTasks() {
  const response = await axiosClient.get("/tasks/kanban");
  return response.data.data;
}

export async function fetchTaskAnalytics() {
  const response = await axiosClient.get("/tasks/analytics");
  return response.data.data;
}

export async function fetchTaskById(taskId) {
  const response = await axiosClient.get(`/tasks/${taskId}`);
  return response.data.data;
}

export async function createTask(payload) {
  const response = await axiosClient.post("/tasks", payload);
  return response.data.data;
}

export async function updateTask({ id, payload }) {
  const response = await axiosClient.patch(`/tasks/${id}`, payload);
  return response.data.data;
}

export async function updateTaskStatus({ id, status }) {
  const response = await axiosClient.patch(`/tasks/${id}/status`, { status });
  return response.data.data;
}

export async function assignTask({ id, assignedTo }) {
  const response = await axiosClient.patch(`/tasks/${id}/assign`, {
    assignedTo,
  });
  return response.data.data;
}

export async function deleteTask(id) {
  const response = await axiosClient.delete(`/tasks/${id}`);
  return response.data.data;
}

export async function fetchTaskComments({ taskId, page = 1, limit = 20 }) {
  const response = await axiosClient.get(`/tasks/${taskId}/comments`, {
    params: { page, limit },
  });
  return response.data.data;
}

export async function createTaskComment({ taskId, body }) {
  const response = await axiosClient.post(`/tasks/${taskId}/comments`, { body });
  return response.data.data;
}

export async function deleteTaskComment(commentId) {
  const response = await axiosClient.delete(`/comments/${commentId}`);
  return response.data.data;
}

export async function fetchTaskActivities({ taskId, page = 1, limit = 20 }) {
  const response = await axiosClient.get(`/tasks/${taskId}/activities`, {
    params: { page, limit },
  });
  return response.data.data;
}
