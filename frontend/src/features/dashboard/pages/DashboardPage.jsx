import { Link } from "react-router";
import { useSelector } from "react-redux";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Plus,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import Button from "../../../components/ui/Button";
import Badge from "../../../components/ui/Badge";
import Avatar from "../../../components/ui/Avatar";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import ErrorState from "../../../components/ui/ErrorState";
import { ROLES, TASK_PRIORITIES, TASK_STATUSES } from "../../../utils/constants";
import { formatDateUTC, getErrorMessage } from "../../../utils/formatters";
import { useDashboardStats } from "../hooks/useDashboard";

function KpiCard({ label, value, hint, icon, tone = "primary" }) {
  const Icon = icon;
  const toneStyles = {
    primary: "bg-[var(--cf-primary-soft)] text-[var(--cf-primary-text)]",
    success: "bg-[var(--cf-success-soft)] text-[var(--cf-success)]",
    warning: "bg-[var(--cf-warning-soft)] text-[var(--cf-warning)]",
    danger: "bg-[var(--cf-danger-soft)] text-[var(--cf-danger)]",
    info: "bg-[var(--cf-info-soft)] text-[var(--cf-info)]",
  };

  return (
    <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 shadow-[var(--cf-shadow-sm)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--cf-text-muted)]">{label}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--cf-text)]">
            {value}
          </p>
          {hint && (
            <p className="mt-1 truncate text-xs text-[var(--cf-text-muted)]">
              {hint}
            </p>
          )}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${toneStyles[tone]}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function DistributionBar({ title, total, segments }) {
  return (
    <section className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--cf-text)]">{title}</h3>
        <span className="text-xs tabular-nums text-[var(--cf-text-muted)]">
          {total} total
        </span>
      </div>

      <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--cf-surface-muted)]">
        {total > 0 &&
          segments.map((seg) => {
            const pct = (seg.count / total) * 100;
            if (pct <= 0) return null;
            return (
              <div
                key={seg.label}
                style={{ width: `${pct}%` }}
                className={seg.barClass}
                title={`${seg.label}: ${seg.count} (${Math.round(pct)}%)`}
              />
            );
          })}
      </div>

      <ul className="mt-4 space-y-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <li
              key={seg.label}
              className="flex items-center justify-between text-xs"
            >
              <span className="flex items-center gap-2 text-[var(--cf-text-secondary)]">
                <span className={`h-2.5 w-2.5 rounded-full ${seg.barClass}`} />
                {seg.label}
              </span>
              <span className="font-medium tabular-nums text-[var(--cf-text)]">
                {seg.count}{" "}
                <span className="font-normal text-[var(--cf-text-muted)]">
                  ({pct}%)
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TaskListCard({ title, tasks = [], emptyText, viewAllTo, showAssignee }) {
  return (
    <section className="flex flex-col rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] shadow-[var(--cf-shadow-sm)]">
      <div className="flex items-center justify-between border-b border-[var(--cf-border)] px-5 py-3.5">
        <h3 className="text-sm font-semibold text-[var(--cf-text)]">{title}</h3>
        <Link
          to={viewAllTo}
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--cf-primary-text)] hover:underline"
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {tasks.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-[var(--cf-text-muted)]">
          {emptyText}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--cf-border)]">
          {tasks.map((task) => {
            const statusMeta =
              TASK_STATUSES.find((s) => s.value === task.status) || TASK_STATUSES[0];
            const priorityMeta =
              TASK_PRIORITIES.find((p) => p.value === task.priority) ||
              TASK_PRIORITIES[1];

            return (
              <li
                key={task._id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`${viewAllTo}?task=${task._id}`}
                      className="truncate text-sm font-medium text-[var(--cf-text)] hover:text-[var(--cf-primary-text)]"
                    >
                      {task.title}
                    </Link>
                    {task.isOverdue && (
                      <Badge tone="danger">
                        <AlertTriangle className="h-3 w-3" />
                        Overdue
                      </Badge>
                    )}
                    {task.assigneeInactive && showAssignee && (
                      <Badge tone="warning">Inactive assignee</Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--cf-text-muted)]">
                    {showAssignee && task.assignedTo && (
                      <span className="inline-flex items-center gap-1.5">
                        <Avatar
                          name={task.assignedTo.name}
                          src={task.assignedTo.avatar}
                          size="sm"
                          className="!h-4 !w-4 !text-[9px]"
                        />
                        {task.assignedTo.name}
                      </span>
                    )}
                    <span>
                      {task.dueDate
                        ? `Due ${formatDateUTC(task.dueDate)}`
                        : "No due date"}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge tone={priorityMeta.tone}>{priorityMeta.label}</Badge>
                  <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const user = useSelector((state) => state.auth.user);
  const isAdmin = user?.role === ROLES.ADMIN;
  const isDemo = Boolean(user?.isDemo);
  const tasksBasePath = isAdmin ? "/tasks" : "/my-tasks";

  const { data, isPending, isError, error, refetch } = useDashboardStats();

  if (isPending) {
    return <LoadingSpinner label="Loading workspace overview..." />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load dashboard"
        message={getErrorMessage(error)}
        onRetry={refetch}
      />
    );
  }

  const tasks = data.tasks;
  const statusSegments = [
    { label: "To Do", count: tasks.byStatus.todo, barClass: "bg-slate-400 dark:bg-slate-500" },
    { label: "In Progress", count: tasks.byStatus.inProgress, barClass: "bg-sky-500" },
    { label: "Completed", count: tasks.byStatus.completed, barClass: "bg-emerald-500" },
  ];
  const prioritySegments = [
    { label: "High", count: tasks.byPriority.high, barClass: "bg-rose-500" },
    { label: "Medium", count: tasks.byPriority.medium, barClass: "bg-amber-500" },
    { label: "Low", count: tasks.byPriority.low, barClass: "bg-emerald-500" },
  ];

  return (
    <div className="space-y-6">
      {/* Compact heading + quick actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--cf-text)]">
            {isAdmin ? "Workspace Overview" : `Hello, ${user?.name?.split(" ")[0]}`}
          </h2>
          <p className="mt-0.5 text-sm text-[var(--cf-text-muted)]">
            {isAdmin
              ? "Live headcount, department, and task delivery summary."
              : "Track your assigned work, upcoming deadlines, and progress."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            isDemo ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled
                  title="Disabled in read-only demo mode"
                >
                  <UserPlus className="h-4 w-4" />
                  Add employee
                </Button>
                <Button
                  size="sm"
                  disabled
                  title="Disabled in read-only demo mode"
                >
                  <Plus className="h-4 w-4" />
                  New task
                </Button>
              </>
            ) : (
              <>
                <Link to="/employees?new=1">
                  <Button variant="secondary" size="sm">
                    <UserPlus className="h-4 w-4" />
                    Add employee
                  </Button>
                </Link>
                <Link to="/tasks?new=1">
                  <Button size="sm">
                    <Plus className="h-4 w-4" />
                    New task
                  </Button>
                </Link>
              </>
            )
          ) : (
            <Link to="/my-tasks">
              <Button size="sm">
                <ClipboardList className="h-4 w-4" />
                Open My Tasks
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      {isAdmin ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Employees"
            value={data.employees.total}
            hint={`${data.employees.active} active · ${data.employees.inactive} inactive`}
            icon={Users}
            tone="primary"
          />
          <KpiCard
            label="Departments"
            value={data.departments.total}
            hint="Active organizational units"
            icon={Building2}
            tone="info"
          />
          <KpiCard
            label="Tasks"
            value={tasks.total}
            hint={`${tasks.pending} pending · ${tasks.completed} completed (${tasks.completionRate}%)`}
            icon={ClipboardList}
            tone="success"
          />
          <KpiCard
            label="Overdue Tasks"
            value={tasks.overdue}
            hint={
              tasks.inactiveAssigneeTasks > 0
                ? `${tasks.inactiveAssigneeTasks} assigned to inactive staff`
                : "No unassigned inactive tasks"
            }
            icon={tasks.overdue > 0 ? AlertTriangle : CheckCircle2}
            tone={tasks.overdue > 0 ? "danger" : "success"}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Assigned Tasks"
            value={tasks.total}
            hint={`${tasks.pending} active`}
            icon={ClipboardList}
            tone="primary"
          />
          <KpiCard
            label="Completed"
            value={tasks.completed}
            hint={`${tasks.completionRate}% completion rate`}
            icon={CheckCircle2}
            tone="success"
          />
          <KpiCard
            label="Upcoming"
            value={data.upcomingTasks.length}
            hint="Due today or later"
            icon={CalendarClock}
            tone="info"
          />
          <KpiCard
            label="Overdue"
            value={tasks.overdue}
            hint="Past due date (UTC)"
            icon={AlertTriangle}
            tone={tasks.overdue > 0 ? "danger" : "success"}
          />
        </div>
      )}

      {/* Inactive assignee alert (admin only) */}
      {isAdmin && tasks.inactiveAssigneeTasks > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--cf-warning)]/30 bg-[var(--cf-warning-soft)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-sm text-[var(--cf-text)]">
            <UserX className="h-4 w-4 shrink-0 text-[var(--cf-warning)]" />
            <span>
              <strong>{tasks.inactiveAssigneeTasks}</strong>{" "}
              {tasks.inactiveAssigneeTasks === 1 ? "task is" : "tasks are"}{" "}
              currently assigned to inactive employees and may need reassignment.
            </span>
          </div>
          <Link
            to="/tasks?inactiveAssignee=true"
            className="shrink-0 text-xs font-semibold text-[var(--cf-warning)] hover:underline"
          >
            Review tasks &rarr;
          </Link>
        </div>
      )}

      {/* Completion bar + Status & Priority breakdowns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DistributionBar
          title="Tasks by status"
          total={tasks.total}
          segments={statusSegments}
        />
        <DistributionBar
          title="Tasks by priority"
          total={tasks.total}
          segments={prioritySegments}
        />
      </div>

      {/* Overdue & Upcoming lists */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TaskListCard
          title="Overdue tasks"
          tasks={data.overdueTasks}
          emptyText="No overdue tasks. Everything is on schedule."
          viewAllTo={`${tasksBasePath}?overdue=true`}
          showAssignee={isAdmin}
        />
        <TaskListCard
          title="Upcoming deadlines"
          tasks={data.upcomingTasks}
          emptyText="No upcoming due dates scheduled."
          viewAllTo={tasksBasePath}
          showAssignee={isAdmin}
        />
      </div>

      {/* Recent tasks */}
      <TaskListCard
        title="Recent tasks"
        tasks={data.recentTasks}
        emptyText="No tasks have been created yet."
        viewAllTo={tasksBasePath}
        showAssignee={isAdmin}
      />
    </div>
  );
}
