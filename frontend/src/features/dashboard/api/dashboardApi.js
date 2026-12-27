import { axiosClient } from "../../../api/axiosClient";

export async function fetchDashboardStats() {
  const response = await axiosClient.get("/dashboard/stats");
  return response.data.data;
}
