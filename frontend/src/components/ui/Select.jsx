import { forwardRef, useId } from "react";
import { ChevronDown } from "lucide-react";

const Select = forwardRef(function Select(
  { label, error, id, children, className = "", required = false, ...props },
  ref
) {
  const generatedId = useId();
  const selectId = id || generatedId;
  const errorId = `${selectId}-error`;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-[var(--cf-text)]"
        >
          {label}
          {required && <span className="ml-0.5 text-[var(--cf-danger)]">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`h-10 w-full appearance-none rounded-lg border bg-[var(--cf-surface)] pl-3 pr-9 text-sm text-[var(--cf-text)] transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
            error
              ? "border-[var(--cf-danger)]"
              : "border-[var(--cf-border)] hover:border-[var(--cf-border-strong)] focus:border-[var(--cf-primary)]"
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cf-text-muted)]"
          aria-hidden="true"
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-[var(--cf-danger)]">
          {error}
        </p>
      )}
    </div>
  );
});

export default Select;
