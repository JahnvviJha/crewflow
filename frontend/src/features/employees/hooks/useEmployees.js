import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createEmployee,
  fetchEmployeeById,
  fetchEmployees,
  updateEmployee,
} from "../api/employeeApi";

export function useEmployees(params) {
  return useQuery({
    queryKey: ["employees", "list", params],
    queryFn: () => fetchEmployees(params),
    placeholderData: (previous) => previous,
  });
}

export function useActiveEmployees(enabled = true) {
  return useQuery({
    queryKey: ["employees", "active-options"],
    queryFn: () => fetchEmployees({ page: 1, limit: 100, status: "active" }),
    enabled,
    staleTime: 60 * 1000,
  });
}

export function useEmployeeDetails(id) {
  return useQuery({
    queryKey: ["employees", "detail", id],
    queryFn: () => fetchEmployeeById(id),
    enabled: Boolean(id),
  });
}

export function useEmployeeMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["employees"] });
    queryClient.invalidateQueries({ queryKey: ["departments"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
  };

  return {
    createMutation: useMutation({
      mutationFn: createEmployee,
      onSuccess: invalidate,
    }),
    updateMutation: useMutation({
      mutationFn: updateEmployee,
      onSuccess: invalidate,
    }),
  };
}
