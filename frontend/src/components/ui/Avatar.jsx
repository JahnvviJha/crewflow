import { getInitials } from "../../utils/formatters";

const SIZE_CLASSES = {
  sm: "h-7 w-7 text-[11px]",
  md: "h-9 w-9 text-xs",
  lg: "h-12 w-12 text-sm",
};

export default function Avatar({ name = "", src = "", size = "md", className = "" }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name || "User avatar"}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover border border-[var(--cf-border)] ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name || "User avatar"}
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--cf-primary-soft)] font-semibold text-[var(--cf-primary-text)] ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}
