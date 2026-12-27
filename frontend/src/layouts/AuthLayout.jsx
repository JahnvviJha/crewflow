import { Suspense } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Outlet } from "react-router";
import { Moon, Sun } from "lucide-react";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import { toggleTheme } from "../state/themeSlice";

export default function AuthLayout() {
  const dispatch = useDispatch();
  const mode = useSelector((state) => state.theme.mode);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--cf-bg)] text-[var(--cf-text)]">
      <header className="flex items-center justify-end px-5 py-4 sm:px-8">
        <button
          type="button"
          onClick={() => dispatch(toggleTheme())}
          title={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
          aria-label={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] hover:text-[var(--cf-text)] cursor-pointer"
        >
          {mode === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-10 pt-2">
        <Suspense fallback={<LoadingSpinner label="Loading..." />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="px-5 py-4 text-center text-xs text-[var(--cf-text-muted)]">
        CrewFlow &middot; Employee &amp; Task Management Platform
      </footer>
    </div>
  );
}
