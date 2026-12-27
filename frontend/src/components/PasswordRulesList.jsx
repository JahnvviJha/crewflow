import { Check, Circle } from "lucide-react";

export default function PasswordRulesList({ checks = [] }) {
  return (
    <ul
      aria-label="Password requirements"
      className="space-y-1.5 rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface-muted)] p-3"
    >
      {checks.map((rule) => (
        <li
          key={rule.label}
          className={`flex items-center gap-2 text-xs font-medium ${
            rule.met ? "text-[var(--cf-success)]" : "text-[var(--cf-text-muted)]"
          }`}
        >
          {rule.met ? (
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--cf-success-soft)] text-[var(--cf-success)]">
              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
            </span>
          ) : (
            <Circle className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
          )}
          <span>{rule.label}</span>
        </li>
      ))}
    </ul>
  );
}
