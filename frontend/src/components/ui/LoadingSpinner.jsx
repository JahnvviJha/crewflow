import { Loader2 } from "lucide-react";

export default function LoadingSpinner({ label = "Loading...", fullScreen = false }) {
  if (fullScreen) {
    return (
      <div
        role="status"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--cf-bg)] text-[var(--cf-text-muted)]"
      >
        <Loader2 className="h-6 w-6 animate-spin text-[var(--cf-primary)]" aria-hidden="true" />
        <p className="text-sm font-medium">{label}</p>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--cf-text-muted)]"
    >
      <Loader2 className="h-4 w-4 animate-spin text-[var(--cf-primary)]" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
