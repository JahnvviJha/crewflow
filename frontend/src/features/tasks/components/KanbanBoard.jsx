import { useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  GripVertical,
} from "lucide-react";
import Avatar from "../../../components/ui/Avatar";
import Badge from "../../../components/ui/Badge";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import { TASK_STATUSES } from "../../../utils/constants";
import { formatDateUTC } from "../../../utils/formatters";
import { TaskPriorityBadge } from "./TaskBadges";

const COLUMN_DOT = {
  todo: "bg-slate-400 dark:bg-slate-500",
  "in-progress": "bg-sky-500",
  completed: "bg-emerald-500",
};

function KanbanCard({
  task,
  statusIndex,
  isAdmin,
  isDemo,
  isPending,
  onView,
  onStatusChange,
}) {
  const prevStatus = TASK_STATUSES[statusIndex - 1];
  const nextStatus = TASK_STATUSES[statusIndex + 1];
  const canDrag = !isPending && !isDemo;

  return (
    <article
      draggable={canDrag}
      onDragStart={(event) => {
        if (!canDrag) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.setData("text/plain", task._id);
        event.dataTransfer.effectAllowed = "move";
      }}
      className={`rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3.5 shadow-[var(--cf-shadow-sm)] transition-colors hover:border-[var(--cf-border-strong)] ${
        isPending
          ? "opacity-70"
          : isDemo
            ? ""
            : "cursor-grab active:cursor-grabbing"
      }`}
    >
      <div className="flex items-start gap-1.5">
        {!isDemo && (
          <GripVertical
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cf-text-muted)] opacity-60"
            aria-hidden="true"
          />
        )}
        <button
          type="button"
          onClick={() => onView(task)}
          className="flex-1 text-left text-sm font-medium leading-snug text-[var(--cf-text)] hover:text-[var(--cf-primary-text)] cursor-pointer"
        >
          {task.title}
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <TaskPriorityBadge priority={task.priority} />
        {task.isOverdue && (
          <Badge tone="danger">
            <AlertTriangle className="h-3 w-3" />
            Overdue
          </Badge>
        )}
        {isAdmin && task.assigneeInactive && (
          <Badge tone="warning">Inactive assignee</Badge>
        )}
      </div>

      {task.dueDate && (
        <p
          className={`mt-2.5 flex items-center gap-1.5 text-xs ${
            task.isOverdue
              ? "font-medium text-[var(--cf-danger)]"
              : "text-[var(--cf-text-muted)]"
          }`}
        >
          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
          Due {formatDateUTC(task.dueDate)}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--cf-border)] pt-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar
            name={task.assignedTo?.name || "?"}
            src={task.assignedTo?.avatar}
            size="sm"
            className="!h-6 !w-6 !text-[10px]"
          />
          <span className="truncate text-xs text-[var(--cf-text-secondary)]">
            {task.assignedTo?.name || "Unassigned"}
          </span>
        </div>

        {/* Accessible keyboard and mobile alternative to drag-and-drop */}
        <div className="flex shrink-0 items-center gap-1">
          {prevStatus && (
            <button
              type="button"
              disabled={isPending}
              aria-disabled={isDemo || undefined}
              title={isDemo ? "Disabled in read-only demo mode" : `Move to ${prevStatus.label}`}
              aria-label={`Move "${task.title}" to ${prevStatus.label}`}
              onClick={() => onStatusChange(task, prevStatus.value)}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--cf-border)] text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] disabled:opacity-40 cursor-pointer ${
                isDemo ? "opacity-50" : ""
              }`}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          )}
          {nextStatus && (
            <button
              type="button"
              disabled={isPending}
              aria-disabled={isDemo || undefined}
              title={isDemo ? "Disabled in read-only demo mode" : `Move to ${nextStatus.label}`}
              aria-label={`Move "${task.title}" to ${nextStatus.label}`}
              onClick={() => onStatusChange(task, nextStatus.value)}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--cf-border)] text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] disabled:opacity-40 cursor-pointer ${
                isDemo ? "opacity-50" : ""
              }`}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function KanbanBoard({
  board,
  isPending,
  isAdmin,
  isDemo = false,
  pendingTaskIds,
  onView,
  onStatusChange,
}) {
  const [dragOverCol, setDragOverCol] = useState(null);

  if (isPending) {
    return <LoadingSpinner label="Loading Kanban board..." />;
  }

  const limit = board?.limitPerColumn || 100;
  const truncatedColumns = TASK_STATUSES.filter(
    (s) => (board?.[s.column]?.length || 0) >= limit
  );
  const allTasks = TASK_STATUSES.flatMap((s) => board?.[s.column] || []);

  const handleDrop = (event, targetStatus) => {
    event.preventDefault();
    setDragOverCol(null);
    if (isDemo) return;
    const taskId = event.dataTransfer.getData("text/plain");
    const task = allTasks.find((item) => item._id === taskId);
    if (task && task.status !== targetStatus && !pendingTaskIds?.has(task._id)) {
      onStatusChange(task, targetStatus);
    }
  };

  return (
    <div className="space-y-3">
      {truncatedColumns.length > 0 && (
        <div
          role="status"
          className="rounded-lg border border-[var(--cf-warning)]/30 bg-[var(--cf-warning-soft)] px-4 py-2.5 text-xs text-[var(--cf-text)]"
        >
          Showing up to {limit} tasks per column. Use List view with filters to
          browse older tasks in:{" "}
          <strong>{truncatedColumns.map((c) => c.label).join(", ")}</strong>.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-stretch">
        {TASK_STATUSES.map((col, colIndex) => {
          const tasks = board?.[col.column] || [];
          const isOver = dragOverCol === col.value;

          return (
            <section
              key={col.value}
              aria-label={`${col.label} column`}
              onDragOver={(event) => {
                if (isDemo) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDragOverCol(col.value);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  setDragOverCol(null);
                }
              }}
              onDrop={(event) => handleDrop(event, col.value)}
              className={`flex min-h-[340px] flex-col rounded-xl border p-3 transition-colors ${
                isOver
                  ? "border-dashed border-[var(--cf-primary)] bg-[var(--cf-primary-soft)]/60 ring-2 ring-[var(--cf-primary)]/20"
                  : "border-[var(--cf-border)] bg-[var(--cf-surface-muted)]"
              }`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${COLUMN_DOT[col.value]}`}
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-semibold text-[var(--cf-text)]">
                    {col.label}
                  </h3>
                </div>
                <span className="rounded-full bg-[var(--cf-surface)] px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--cf-text-muted)] border border-[var(--cf-border)]">
                  {tasks.length}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-2.5">
                {tasks.map((task) => (
                  <KanbanCard
                    key={task._id}
                    task={task}
                    statusIndex={colIndex}
                    isAdmin={isAdmin}
                    isDemo={isDemo}
                    isPending={Boolean(pendingTaskIds?.has(task._id))}
                    onView={onView}
                    onStatusChange={onStatusChange}
                  />
                ))}

                {tasks.length === 0 && (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--cf-border)] px-4 py-8 text-center text-xs text-[var(--cf-text-muted)]">
                    {isOver ? `Drop here to move to ${col.label}` : `No tasks in ${col.label}`}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
