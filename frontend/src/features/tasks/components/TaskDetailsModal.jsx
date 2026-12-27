import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  History,
  MessageSquare,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import Badge from "../../../components/ui/Badge";
import Avatar from "../../../components/ui/Avatar";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import ErrorState from "../../../components/ui/ErrorState";
import { formatDateTime, formatDateUTC, getErrorMessage } from "../../../utils/formatters";
import { useTaskDetail } from "../hooks/useTasks";
import { TaskPriorityBadge, TaskStatusSelect } from "./TaskBadges";
import TaskCommentsSection from "./TaskCommentsSection";
import TaskActivitySection from "./TaskActivitySection";

export default function TaskDetailsModal({
  taskId,
  isAdmin,
  isDemo = false,
  isUpdatingStatus,
  onClose,
  onStatusChange,
  onEdit,
  onAssign,
  onDelete,
}) {
  const [tab, setTab] = useState("comments");
  const [revokedMessage, setRevokedMessage] = useState("");

  useEffect(() => {
    setTab("comments");
    setRevokedMessage("");
  }, [taskId]);

  const detailQuery = useTaskDetail(taskId);
  const task = detailQuery.data;

  const accessErrorStatus = detailQuery.error?.response?.status;
  const accessLost =
    Boolean(revokedMessage) ||
    accessErrorStatus === 403 ||
    accessErrorStatus === 404;

  const handleAccessRevoked = (err) => {
    setRevokedMessage(
      getErrorMessage(
        err,
        "You no longer have access to this task, or it was deleted."
      )
    );
  };

  return (
    <Modal
      open={Boolean(taskId)}
      onClose={onClose}
      title={accessLost ? "Task unavailable" : task?.title || "Task details"}
      subtitle={
        !accessLost && task?.department?.name
          ? `Current assignee department: ${task.department.name}`
          : undefined
      }
      maxWidth="max-w-2xl"
    >
      {accessLost ? (
        <ErrorState
          title="Task no longer accessible"
          message={
            revokedMessage ||
            getErrorMessage(
              detailQuery.error,
              "This task was reassigned or deleted."
            )
          }
        />
      ) : detailQuery.isPending ? (
        <LoadingSpinner label="Loading task..." />
      ) : detailQuery.isError ? (
        <ErrorState
          message={getErrorMessage(detailQuery.error)}
          onRetry={detailQuery.refetch}
        />
      ) : (
        <div className="space-y-5">
          {/* Status / Priority / Flags */}
          <div className="flex flex-wrap items-center gap-2">
            <TaskStatusSelect
              value={task.status}
              disabled={isUpdatingStatus}
              onChange={(status) => onStatusChange(task, status)}
            />
            <TaskPriorityBadge priority={task.priority} />
            {task.isOverdue && (
              <Badge tone="danger">
                <AlertTriangle className="h-3 w-3" />
                Overdue
              </Badge>
            )}
            {isAdmin && task.assigneeInactive && (
              <Badge tone="warning">Assignee inactive</Badge>
            )}
          </div>

          {/* Description */}
          <div className="rounded-lg bg-[var(--cf-surface-muted)] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--cf-text-muted)]">
              Description
            </p>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--cf-text-secondary)]">
              {task.description || "No description provided."}
            </p>
          </div>

          {/* Metadata grid */}
          <dl className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--cf-border)] p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Assigned to</dt>
              <dd className="mt-1.5 flex items-center gap-2">
                <Avatar
                  name={task.assignedTo?.name || "?"}
                  src={task.assignedTo?.avatar}
                  size="sm"
                />
                <span className="truncate font-medium text-[var(--cf-text)]">
                  {task.assignedTo?.name || "Unknown"}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Created by</dt>
              <dd className="mt-1.5 flex items-center gap-2">
                <Avatar
                  name={task.createdBy?.name || "?"}
                  src={task.createdBy?.avatar}
                  size="sm"
                />
                <span className="truncate font-medium text-[var(--cf-text)]">
                  {task.createdBy?.name || "Unknown"}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Due date (UTC)</dt>
              <dd
                className={`mt-1 flex items-center gap-1.5 font-medium ${
                  task.isOverdue
                    ? "text-[var(--cf-danger)]"
                    : "text-[var(--cf-text)]"
                }`}
              >
                <CalendarDays className="h-4 w-4" />
                {formatDateUTC(task.dueDate, "No due date")}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Completed at</dt>
              <dd className="mt-1 flex items-center gap-1.5 font-medium text-[var(--cf-text)]">
                <CheckCircle2
                  className={`h-4 w-4 ${
                    task.completedAt
                      ? "text-[var(--cf-success)]"
                      : "text-[var(--cf-text-muted)]"
                  }`}
                />
                {task.completedAt ? formatDateTime(task.completedAt) : "Not completed"}
              </dd>
            </div>
          </dl>

          {/* Admin actions */}
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--cf-border)] pb-4">
              <Button
                variant="secondary"
                size="sm"
                disabled={isDemo}
                title={isDemo ? "Disabled in read-only demo mode" : undefined}
                onClick={() => onEdit(task)}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit task
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isDemo}
                title={isDemo ? "Disabled in read-only demo mode" : undefined}
                onClick={() => onAssign(task)}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Reassign
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={isDemo}
                title={isDemo ? "Disabled in read-only demo mode" : undefined}
                className="ml-auto text-[var(--cf-danger)] hover:bg-[var(--cf-danger-soft)] hover:text-[var(--cf-danger)]"
                onClick={() => onDelete(task)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          )}

          {/* Tabs */}
          <div>
            <div
              role="tablist"
              aria-label="Task details sections"
              className="mb-4 flex gap-1 border-b border-[var(--cf-border)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "comments"}
                onClick={() => setTab("comments")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  tab === "comments"
                    ? "border-[var(--cf-primary)] text-[var(--cf-primary-text)]"
                    : "border-transparent text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
                }`}
              >
                <MessageSquare className="h-4 w-4" />
                Comments
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "activity"}
                onClick={() => setTab("activity")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  tab === "activity"
                    ? "border-[var(--cf-primary)] text-[var(--cf-primary-text)]"
                    : "border-transparent text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]"
                }`}
              >
                <History className="h-4 w-4" />
                Activity
              </button>
            </div>

            {tab === "comments" ? (
              <TaskCommentsSection
                taskId={task._id}
                onAccessRevoked={handleAccessRevoked}
              />
            ) : (
              <TaskActivitySection
                taskId={task._id}
                onAccessRevoked={handleAccessRevoked}
              />
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
