import { forwardRef, useId } from "react";

const Input = forwardRef(function Input(
  { label, error, hint, id, className = "", required = false, ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[var(--cf-text)]"
        >
          {label}
          {required && <span className="ml-0.5 text-[var(--cf-danger)]">*</span>}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={`h-10 w-full rounded-lg border bg-[var(--cf-surface)] px-3 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
          error
            ? "border-[var(--cf-danger)] focus:border-[var(--cf-danger)]"
            : "border-[var(--cf-border)] hover:border-[var(--cf-border-strong)] focus:border-[var(--cf-primary)]"
        } ${className}`}
        {...props}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-[var(--cf-danger)]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-[var(--cf-text-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export default Input;
