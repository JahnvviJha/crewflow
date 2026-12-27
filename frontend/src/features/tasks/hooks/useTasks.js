import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TASK_STATUSES } from "../../../utils/constants";
import {
  assignTask,
  createTask,
  createTaskComment,
  deleteTask,
  deleteTaskComment,
  fetchKanbanTasks,
  fetchTaskActivities,
  fetchTaskAnalytics,
  fetchTaskById,
  fetchTaskComments,
  fetchTasks,
  updateTask,
  updateTaskStatus,
} from "../api/taskApi";

const KANBAN_KEY = ["tasks", "kanban"];
const STATUS_MUTATION_KEY = ["tasks", "statusUpdate"];

export function useTasks(params, enabled = true) {
  return useQuery({
    queryKey: ["tasks", "list", params],
    queryFn: () => fetchTasks(params),
    enabled,
    placeholderData: (previous) => previous,
  });
}

export function useKanbanTasks(enabled = true) {
  return useQuery({
    queryKey: KANBAN_KEY,
    queryFn: fetchKanbanTasks,
    enabled,
  });
}

export function useTaskAnalytics() {
  return useQuery({
    queryKey: ["tasks", "analytics"],
    queryFn: fetchTaskAnalytics,
  });
}

export function useTaskDetail(taskId) {
  return useQuery({
    queryKey: ["tasks", "detail", taskId],
    queryFn: () => fetchTaskById(taskId),
    enabled: Boolean(taskId),
  });
}

export function useTaskComments(taskId, page = 1, limit = 20) {
  return useQuery({
    queryKey: ["tasks", "comments", taskId, page, limit],
    queryFn: () => fetchTaskComments({ taskId, page, limit }),
    enabled: Boolean(taskId),
  });
}

export function useTaskActivities(taskId, page = 1, limit = 20) {
  return useQuery({
    queryKey: ["tasks", "activities", taskId, page, limit],
    queryFn: () => fetchTaskActivities({ taskId, page, limit }),
    enabled: Boolean(taskId),
  });
}

export function useTaskMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const statusMutation = useMutation({
    mutationKey: STATUS_MUTATION_KEY,
    mutationFn: updateTaskStatus,
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: KANBAN_KEY });
      const currentKanban = queryClient.getQueryData(KANBAN_KEY);

      let movedTask = null;
      let previousColumn = null;
      const targetMeta = TASK_STATUSES.find((meta) => meta.value === status);

      if (currentKanban && targetMeta) {
        const nextBoard = { ...currentKanban };

        for (const meta of TASK_STATUSES) {
          const list = currentKanban[meta.column] || [];
          nextBoard[meta.column] = list.filter((item) => {
            if (item._id === id) {
              movedTask = item;
              previousColumn = meta.column;
              return false;
            }
            return true;
          });
        }

        if (movedTask) {
          const updatedTask = {
            ...movedTask,
            status,
            completedAt:
              status === "completed" ? new Date().toISOString() : null,
            isOverdue: status === "completed" ? false : movedTask.isOverdue,
          };
          nextBoard[targetMeta.column] = [
            updatedTask,
            ...(nextBoard[targetMeta.column] || []),
          ];
          queryClient.setQueryData(KANBAN_KEY, nextBoard);
        }
      }

      return { movedTask, previousColumn };
    },
    onError: (_error, { id }, context) => {
      // Revert only the failed task so concurrent moves of other tasks are preserved.
      if (!context?.movedTask || !context?.previousColumn) return;
      queryClient.setQueryData(KANBAN_KEY, (board) => {
        if (!board) return board;
        const nextBoard = { ...board };
        for (const meta of TASK_STATUSES) {
          nextBoard[meta.column] = (board[meta.column] || []).filter(
            (item) => item._id !== id
          );
        }
        nextBoard[context.previousColumn] = [
          context.movedTask,
          ...(nextBoard[context.previousColumn] || []),
        ];
        return nextBoard;
      });
    },
    onSettled: () => {
      // Avoid refetching mid-flight while another task's optimistic move is still pending.
      if (queryClient.isMutating({ mutationKey: STATUS_MUTATION_KEY }) <= 1) {
        invalidateAll();
      }
    },
  });

  return {
    createMutation: useMutation({
      mutationFn: createTask,
      onSuccess: invalidateAll,
    }),
    updateMutation: useMutation({
      mutationFn: updateTask,
      onSuccess: invalidateAll,
    }),
    statusMutation,
    assignMutation: useMutation({
      mutationFn: assignTask,
      onSuccess: invalidateAll,
    }),
    deleteMutation: useMutation({
      mutationFn: deleteTask,
      onSuccess: invalidateAll,
    }),
    createCommentMutation: useMutation({
      mutationFn: createTaskComment,
      onSuccess: (_data, variables) => {
        queryClient.invalidateQueries({
          queryKey: ["tasks", "comments", variables.taskId],
        });
        queryClient.invalidateQueries({
          queryKey: ["tasks", "activities", variables.taskId],
        });
      },
    }),
    deleteCommentMutation: useMutation({
      mutationFn: ({ commentId }) => deleteTaskComment(commentId),
      onSuccess: (_data, variables) => {
        queryClient.invalidateQueries({
          queryKey: ["tasks", "comments", variables.taskId],
        });
        queryClient.invalidateQueries({
          queryKey: ["tasks", "activities", variables.taskId],
        });
      },
    }),
  };
}
