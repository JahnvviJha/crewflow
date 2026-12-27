import { forwardRef, useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const PasswordInput = forwardRef(function PasswordInput(
  { label, error, hint, id, className = "", required = false, ...props },
  ref
) {
  const [visible, setVisible] = useState(false);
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
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={visible ? "text" : "password"}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`h-10 w-full rounded-lg border bg-[var(--cf-surface)] pl-3 pr-10 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
            error
              ? "border-[var(--cf-danger)] focus:border-[var(--cf-danger)]"
              : "border-[var(--cf-border)] hover:border-[var(--cf-border-strong)] focus:border-[var(--cf-primary)]"
          } ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--cf-text-muted)] hover:bg-[var(--cf-surface-muted)] hover:text-[var(--cf-text)] cursor-pointer"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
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

export default PasswordInput;
