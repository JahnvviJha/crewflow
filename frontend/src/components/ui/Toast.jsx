import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { ToastContext } from "../../hooks/useToast";

const TOAST_DURATION_MS = 4000;

const TOAST_STYLES = {
  success: {
    border: "border-[var(--cf-success)]/30",
    icon: <CheckCircle2 className="h-4 w-4 text-[var(--cf-success)] shrink-0" />,
  },
  error: {
    border: "border-[var(--cf-danger)]/30",
    icon: <AlertCircle className="h-4 w-4 text-[var(--cf-danger)] shrink-0" />,
  },
  info: {
    border: "border-[var(--cf-info)]/30",
    icon: <Info className="h-4 w-4 text-[var(--cf-info)] shrink-0" />,
  },
};

function ToastItem({ toast, onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;

  return (
    <div
      role="status"
      className={`pointer-events-auto flex items-center gap-2.5 rounded-lg border bg-[var(--cf-surface)] px-3.5 py-2.5 text-sm text-[var(--cf-text)] shadow-[var(--cf-shadow-md)] ${style.border}`}
    >
      {style.icon}
      <span className="flex-1 break-words">{toast.message}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        title="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        className="rounded p-0.5 text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cf-primary)] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearToasts = useCallback(() => {
    setToasts([]);
  }, []);

  const showToast = useCallback((type, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismiss, clearToasts }}>
      {children}
      {/* Anchor to the top on narrow viewports so mobile bottom buttons/forms stay unobstructed */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 top-3 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:top-auto sm:bottom-4 sm:right-4 sm:w-full sm:max-w-sm"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
