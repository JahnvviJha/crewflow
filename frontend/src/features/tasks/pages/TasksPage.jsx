import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router";
import {
  AlertTriangle,
  ClipboardList,
  Eye,
  KanbanSquare,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
} from "lucide-react";
import Button from "../../../components/ui/Button";
import Badge from "../../../components/ui/Badge";
import Avatar from "../../../components/ui/Avatar";
import Select from "../../../components/ui/Select";
import ConfirmModal from "../../../components/ui/ConfirmModal";
import EmptyState from "../../../components/ui/EmptyState";
import ErrorState from "../../../components/ui/ErrorState";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import Pagination from "../../../components/ui/Pagination";
import { useDebounce } from "../../../hooks/useDebounce";
import { useToast } from "../../../hooks/useToast";
import { ROLES, TASK_PRIORITIES, TASK_STATUSES } from "../../../utils/constants";
import { formatDateUTC, getErrorMessage } from "../../../utils/formatters";
import { useActiveEmployees } from "../../employees/hooks/useEmployees";
import {
  useKanbanTasks,
  useTaskAnalytics,
  useTaskMutations,
  useTasks,
} from "../hooks/useTasks";
import { TaskPriorityBadge, TaskStatusSelect } from "../components/TaskBadges";
import KanbanBoard from "../components/KanbanBoard";
import TaskFormModal from "../components/TaskFormModal";
import AssignTaskModal from "../components/AssignTaskModal";
import TaskDetailsModal from "../components/TaskDetailsModal";

export default function TasksPage() {
  const user = useSelector((state) => state.auth.user);
  const isAdmin = user?.role === ROLES.ADMIN;
  const isDemo = Boolean(user?.isDemo);
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [view, setView] = useState("list");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [overdue, setOverdue] = useState(
    searchParams.get("overdue") === "true" ? "true" : ""
  );
  const [inactiveAssignee, setInactiveAssignee] = useState(
    searchParams.get("inactiveAssignee") === "true" ? "true" : ""
  );
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [assigningTask, setAssigningTask] = useState(null);
  const [viewingTaskId, setViewingTaskId] = useState(
    searchParams.get("task") || null
  );
  const [deletingTask, setDeletingTask] = useState(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [pendingTaskIds, setPendingTaskIds] = useState(() => new Set());

  const debouncedSearch = useDebounce(search, 350);

  const notifyDemoBlocked = (message = "Read-only demo mode — task updates are disabled.") => {
    showToast("info", message);
  };

  useEffect(() => {
    if (isAdmin && !isDemo && searchParams.get("new") === "1") {
      setEditingTask(null);
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
    const taskParam = searchParams.get("task");
    if (taskParam) {
      setViewingTaskId(taskParam);
      const next = new URLSearchParams(searchParams);
      next.delete("task");
      setSearchParams(next, { replace: true });
    }
  }, [isAdmin, isDemo, searchParams, setSearchParams]);

  const analyticsQuery = useTaskAnalytics();
  const activeEmployeesQuery = useActiveEmployees(isAdmin);
  const activeEmployees = activeEmployeesQuery.data?.employees || [];

  const listQuery = useTasks(
    {
      page,
      limit: 10,
      search: debouncedSearch,
      status,
      priority,
      ...(isAdmin ? { assignedTo, inactiveAssignee } : {}),
      overdue,
      sortBy,
      sortOrder,
    },
    view === "list"
  );

  const kanbanQuery = useKanbanTasks(view === "board");
  const { statusMutation, deleteMutation } = useTaskMutations();

  const activeFilterCount = [
    search,
    status,
    priority,
    assignedTo,
    overdue,
    inactiveAssignee,
  ].filter(Boolean).length;
  const hasFilters = activeFilterCount > 0;

  const resetFilters = () => {
    setSearch("");
    setStatus("");
    setPriority("");
    setAssignedTo("");
    setOverdue("");
    setInactiveAssignee("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleStatusChange = async (task, nextStatus) => {
    if (isDemo) {
      notifyDemoBlocked();
      return;
    }
    if (task.status === nextStatus || pendingTaskIds.has(task._id)) return;
    setPendingTaskIds((prev) => {
      const next = new Set(prev);
      next.add(task._id);
      return next;
    });
    try {
      await statusMutation.mutateAsync({ id: task._id, status: nextStatus });
      const label =
        TASK_STATUSES.find((s) => s.value === nextStatus)?.label || nextStatus;
      showToast("success", `Moved "${task.title}" to ${label}`);
    } catch (error) {
      showToast("error", getErrorMessage(error));
    } finally {
      setPendingTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task._id);
        return next;
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingTask) return;
    if (isDemo) {
      setDeletingTask(null);
      notifyDemoBlocked("Read-only demo mode — deleting tasks is disabled.");
      return;
    }
    try {
      await deleteMutation.mutateAsync(deletingTask._id);
      if (viewingTaskId === deletingTask._id) {
        setViewingTaskId(null);
      }
      showToast("success", "Task deleted");
      setDeletingTask(null);
    } catch (error) {
      showToast("error", getErrorMessage(error));
      setDeletingTask(null);
    }
  };

  const analytics = analyticsQuery.data;
  const tasks = listQuery.data?.tasks || [];
  const pagination = listQuery.data?.pagination;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--cf-text)]">
            {isAdmin ? "Tasks" : "My Tasks"}
          </h2>
          <p className="mt-0.5 text-sm text-[var(--cf-text-muted)]">
            {isAdmin
              ? "Create, assign, filter, and track tasks across the team."
              : "Track your assigned work, update statuses, and collaborate via comments."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="View mode"
            className="inline-flex rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setView("list")}
              aria-pressed={view === "list"}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                view === "list"
                  ? "bg-[var(--cf-primary-soft)] text-[var(--cf-primary-text)]"
                  : "text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setView("board")}
              aria-pressed={view === "board"}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                view === "board"
                  ? "bg-[var(--cf-primary-soft)] text-[var(--cf-primary-text)]"
                  : "text-[var(--cf-text-secondary)] hover:text-[var(--cf-text)]"
              }`}
            >
              <KanbanSquare className="h-3.5 w-3.5" />
              Board
            </button>
          </div>

          {isAdmin && (
            <Button
              size="sm"
              disabled={isDemo}
              title={isDemo ? "Disabled in read-only demo mode" : undefined}
              onClick={() => {
                if (isDemo) {
                  notifyDemoBlocked("Read-only demo mode — creating tasks is disabled.");
                  return;
                }
                setEditingTask(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New task
            </Button>
          )}
        </div>
      </div>

      {/* Live analytics strip */}
      {analytics && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-3">
            <p className="text-xs text-[var(--cf-text-muted)]">Total</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--cf-text)]">
              {analytics.total}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-3">
            <p className="text-xs text-[var(--cf-text-muted)]">Pending</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--cf-info)]">
              {analytics.pending}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-3">
            <p className="text-xs text-[var(--cf-text-muted)]">Completed</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--cf-success)]">
              {analytics.completed}{" "}
              <span className="text-xs font-normal text-[var(--cf-text-muted)]">
                ({analytics.completionRate}%)
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 py-3">
            <p className="text-xs text-[var(--cf-text-muted)]">Overdue</p>
            <p
              className={`mt-1 text-xl font-semibold tabular-nums ${
                analytics.overdue > 0
                  ? "text-[var(--cf-danger)]"
                  : "text-[var(--cf-text)]"
              }`}
            >
              {analytics.overdue}
            </p>
          </div>
        </div>
      )}

      {/* List view */}
      {view === "list" && (
        <>
          <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 shadow-[var(--cf-shadow-sm)]">
            <div className="flex items-center gap-2 md:hidden">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cf-text-muted)]" />
                <input
                  type="search"
                  aria-label="Search tasks"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search tasks..."
                  className="h-10 w-full rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] pl-9 pr-3 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] outline-none focus:border-[var(--cf-primary)]"
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="h-10 shrink-0"
                aria-expanded={mobileFiltersOpen}
                aria-controls="task-filter-controls"
                onClick={() => setMobileFiltersOpen((open) => !open)}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-[var(--cf-primary-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cf-primary-text)]">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </div>

            <div
              id="task-filter-controls"
              className={`${mobileFiltersOpen ? "mt-3 block" : "hidden"} md:mt-0 md:block`}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative hidden md:block sm:col-span-2 lg:col-span-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cf-text-muted)]" />
                  <input
                    type="search"
                    aria-label="Search tasks"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search title or description..."
                    className="h-10 w-full rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] pl-9 pr-3 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] outline-none focus:border-[var(--cf-primary)]"
                  />
                </div>

                <Select
                  aria-label="Filter by status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All statuses</option>
                  {TASK_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by priority"
                  value={priority}
                  onChange={(e) => {
                    setPriority(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All priorities</option>
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by overdue"
                  value={overdue}
                  onChange={(e) => {
                    setOverdue(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All due states</option>
                  <option value="true">Overdue only</option>
                  <option value="false">Not overdue</option>
                </Select>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                {isAdmin && (
                  <>
                    <div className="w-full sm:w-52">
                      <Select
                        aria-label="Filter by assignee"
                        value={assignedTo}
                        onChange={(e) => {
                          setAssignedTo(e.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="">All active assignees</option>
                        {activeEmployees.map((emp) => (
                          <option key={emp._id} value={emp._id}>
                            {emp.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--cf-text-secondary)]">
                      <input
                        type="checkbox"
                        checked={inactiveAssignee === "true"}
                        onChange={(e) => {
                          setInactiveAssignee(e.target.checked ? "true" : "");
                          setPage(1);
                        }}
                        className="rounded accent-[var(--cf-primary)]"
                      />
                      Inactive assignee only
                    </label>
                  </>
                )}

                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <Select
                    aria-label="Sort by"
                    value={`${sortBy}:${sortOrder}`}
                    onChange={(e) => {
                      const [field, order] = e.target.value.split(":");
                      setSortBy(field);
                      setSortOrder(order);
                      setPage(1);
                    }}
                  >
                    <option value="createdAt:desc">Newest first</option>
                    <option value="createdAt:asc">Oldest first</option>
                    <option value="dueDate:asc">Due date (earliest)</option>
                    <option value="dueDate:desc">Due date (latest)</option>
                    <option value="title:asc">Title (A–Z)</option>
                    <option value="priority:asc">Priority (A–Z)</option>
                  </Select>

                  {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={resetFilters}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] shadow-[var(--cf-shadow-sm)]">
            {listQuery.isPending ? (
              <LoadingSpinner label="Loading tasks..." />
            ) : listQuery.isError ? (
              <div className="p-6">
                <ErrorState
                  message={getErrorMessage(listQuery.error)}
                  onRetry={listQuery.refetch}
                />
              </div>
            ) : tasks.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<ClipboardList className="h-5 w-5" />}
                  title="No tasks found"
                  description={
                    hasFilters
                      ? "Adjust your filters or clear them to view more tasks."
                      : isAdmin
                        ? "Create your first task to assign work."
                        : "Nothing is currently assigned to you."
                  }
                  action={
                    hasFilters ? (
                      <Button variant="secondary" onClick={resetFilters}>
                        Clear filters
                      </Button>
                    ) : isAdmin ? (
                      <Button
                        onClick={() => {
                          setEditingTask(null);
                          setFormOpen(true);
                        }}
                      >
                        <Plus className="h-4 w-4" />
                        New task
                      </Button>
                    ) : null
                  }
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="border-b border-[var(--cf-border)] bg-[var(--cf-surface-muted)] text-xs uppercase tracking-wider text-[var(--cf-text-muted)]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Task</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Priority</th>
                        {isAdmin && (
                          <th className="px-4 py-3 font-semibold">Assignee</th>
                        )}
                        <th className="px-4 py-3 font-semibold">Due Date</th>
                        <th className="px-4 py-3 text-right font-semibold">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cf-border)]">
                      {tasks.map((task) => (
                        <tr
                          key={task._id}
                          className="transition-colors hover:bg-[var(--cf-surface-muted)]/60"
                        >
                          <td className="max-w-[280px] px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setViewingTaskId(task._id)}
                              className="block max-w-full truncate text-left font-medium text-[var(--cf-text)] hover:text-[var(--cf-primary-text)] cursor-pointer"
                            >
                              {task.title}
                            </button>
                            {task.description && (
                              <p className="mt-0.5 truncate text-xs text-[var(--cf-text-muted)]">
                                {task.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <TaskStatusSelect
                              value={task.status}
                              label={`Change status for ${task.title}`}
                              disabled={pendingTaskIds.has(task._id)}
                              onChange={(nextStatus) =>
                                handleStatusChange(task, nextStatus)
                              }
                            />
                          </td>
                          <td className="px-4 py-3">
                            <TaskPriorityBadge priority={task.priority} />
                          </td>
                          {isAdmin && (
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <Avatar
                                  name={task.assignedTo?.name || "?"}
                                  src={task.assignedTo?.avatar}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-[var(--cf-text)]">
                                    {task.assignedTo?.name || "Unassigned"}
                                  </p>
                                  {task.assigneeInactive && (
                                    <Badge tone="warning" className="mt-0.5">
                                      Inactive
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </td>
                          )}
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`text-xs ${
                                  task.isOverdue
                                    ? "font-semibold text-[var(--cf-danger)]"
                                    : "text-[var(--cf-text-secondary)]"
                                }`}
                              >
                                {formatDateUTC(task.dueDate, "No due date")}
                              </span>
                              {task.isOverdue && (
                                <Badge tone="danger">
                                  <AlertTriangle className="h-3 w-3" />
                                  Overdue
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                title="View task details"
                                aria-label={`View ${task.title}`}
                                onClick={() => setViewingTaskId(task._id)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {isAdmin && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isDemo}
                                    title={isDemo ? "Disabled in read-only demo mode" : "Edit task"}
                                    aria-label={`Edit ${task.title}`}
                                    onClick={() => {
                                      setEditingTask(task);
                                      setFormOpen(true);
                                    }}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isDemo}
                                    title={isDemo ? "Disabled in read-only demo mode" : "Reassign task"}
                                    aria-label={`Reassign ${task.title}`}
                                    onClick={() => setAssigningTask(task)}
                                  >
                                    <UserPlus className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isDemo}
                                    title={isDemo ? "Disabled in read-only demo mode" : "Delete task"}
                                    aria-label={`Delete ${task.title}`}
                                    className="text-[var(--cf-danger)] hover:bg-[var(--cf-danger-soft)] hover:text-[var(--cf-danger)]"
                                    onClick={() => setDeletingTask(task)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination pagination={pagination} onPageChange={setPage} />
              </>
            )}
          </div>
        </>
      )}

      {/* Kanban board view */}
      {view === "board" &&
        (kanbanQuery.isError ? (
          <ErrorState
            message={getErrorMessage(kanbanQuery.error)}
            onRetry={kanbanQuery.refetch}
          />
        ) : (
          <KanbanBoard
            board={kanbanQuery.data}
            isPending={kanbanQuery.isPending}
            isAdmin={isAdmin}
            isDemo={isDemo}
            pendingTaskIds={pendingTaskIds}
            onView={(task) => setViewingTaskId(task._id)}
            onStatusChange={handleStatusChange}
          />
        ))}

      {/* Modals */}
      {isAdmin && (
        <TaskFormModal
          open={formOpen}
          task={editingTask}
          activeEmployees={activeEmployees}
          isLoadingEmployees={activeEmployeesQuery.isPending}
          onClose={() => setFormOpen(false)}
        />
      )}

      {isAdmin && (
        <AssignTaskModal
          task={assigningTask}
          activeEmployees={activeEmployees}
          onClose={() => setAssigningTask(null)}
        />
      )}

      <TaskDetailsModal
        taskId={viewingTaskId}
        isAdmin={isAdmin}
        isDemo={isDemo}
        isUpdatingStatus={pendingTaskIds.has(viewingTaskId)}
        onClose={() => setViewingTaskId(null)}
        onStatusChange={handleStatusChange}
        onEdit={(task) => {
          setViewingTaskId(null);
          setEditingTask(task);
          setFormOpen(true);
        }}
        onAssign={(task) => {
          setViewingTaskId(null);
          setAssigningTask(task);
        }}
        onDelete={(task) => setDeletingTask(task)}
      />

      {isAdmin && (
        <ConfirmModal
          open={Boolean(deletingTask)}
          onClose={() => setDeletingTask(null)}
          onConfirm={handleDeleteConfirm}
          isLoading={deleteMutation.isPending}
          title="Delete task?"
          confirmLabel="Delete task"
          message={
            deletingTask
              ? `Permanently delete "${deletingTask.title}" along with its comments and task-scoped activity history?`
              : ""
          }
        />
      )}
    </div>
  );
}
