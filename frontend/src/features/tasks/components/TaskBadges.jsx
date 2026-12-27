import { ChevronDown, Flag } from "lucide-react";
import Badge from "../../../components/ui/Badge";
import { TASK_PRIORITIES, TASK_STATUSES } from "../../../utils/constants";

export function TaskStatusBadge({ status }) {
  const meta = TASK_STATUSES.find((s) => s.value === status) || TASK_STATUSES[0];
  return (
    <Badge tone={meta.tone}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

export function TaskPriorityBadge({ priority }) {
  const meta =
    TASK_PRIORITIES.find((p) => p.value === priority) || TASK_PRIORITIES[1];
  return (
    <Badge tone={meta.tone}>
      <Flag className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

export function TaskStatusSelect({ value, onChange, disabled, label = "Change task status" }) {
  return (
    <div className="relative inline-flex">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 appearance-none rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] pl-2.5 pr-7 text-xs font-medium text-[var(--cf-text)] outline-none hover:border-[var(--cf-border-strong)] focus:border-[var(--cf-primary)] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
      >
        {TASK_STATUSES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cf-text-muted)]"
        aria-hidden="true"
      />
    </div>
  );
}
