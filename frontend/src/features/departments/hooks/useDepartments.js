import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createDepartment,
  deleteDepartment,
  fetchDepartmentById,
  fetchDepartments,
  updateDepartment,
} from "../api/departmentApi";

export function useDepartments(search = "") {
  return useQuery({
    queryKey: ["departments", "list", search],
    queryFn: () => fetchDepartments(search),
  });
}

export function useDepartmentDetails(id) {
  return useQuery({
    queryKey: ["departments", "detail", id],
    queryFn: () => fetchDepartmentById(id),
    enabled: Boolean(id),
  });
}

export function useDepartmentMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["departments"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["employees"] });
  };

  return {
    createMutation: useMutation({
      mutationFn: createDepartment,
      onSuccess: invalidate,
    }),
    updateMutation: useMutation({
      mutationFn: updateDepartment,
      onSuccess: invalidate,
    }),
    deleteMutation: useMutation({
      mutationFn: deleteDepartment,
      onSuccess: invalidate,
    }),
  };
}
