const TONE_CLASSES = {
  neutral:
    "bg-[var(--cf-surface-muted)] text-[var(--cf-text-secondary)] border-[var(--cf-border)]",
  primary:
    "bg-[var(--cf-primary-soft)] text-[var(--cf-primary-text)] border-transparent",
  success:
    "bg-[var(--cf-success-soft)] text-[var(--cf-success)] border-transparent",
  warning:
    "bg-[var(--cf-warning-soft)] text-[var(--cf-warning)] border-transparent",
  danger:
    "bg-[var(--cf-danger-soft)] text-[var(--cf-danger)] border-transparent",
  info: "bg-[var(--cf-info-soft)] text-[var(--cf-info)] border-transparent",
};

export default function Badge({ children, tone = "neutral", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
