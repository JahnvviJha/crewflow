import { Loader2 } from "lucide-react";

const VARIANT_CLASSES = {
  primary:
    "bg-[var(--cf-primary)] text-white hover:bg-[var(--cf-primary-hover)] border border-transparent",
  secondary:
    "bg-[var(--cf-surface)] text-[var(--cf-text)] border border-[var(--cf-border)] hover:bg-[var(--cf-surface-muted)]",
  ghost:
    "bg-transparent text-[var(--cf-text-secondary)] border border-transparent hover:bg-[var(--cf-surface-muted)] hover:text-[var(--cf-text)]",
  danger:
    "bg-[var(--cf-danger)] text-white border border-transparent hover:opacity-90",
};

const SIZE_CLASSES = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
};

export default function Button({
  children,
  type = "button",
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled = false,
  fullWidth = false,
  className = "",
  ...props
}) {
  const isDisabled = disabled || isLoading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center rounded-lg font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {isLoading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
