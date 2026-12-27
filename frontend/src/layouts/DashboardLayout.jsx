import { Suspense, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import {
  ChevronDown,
  Eye,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  User,
  X,
} from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import { getNavGroupsForRole, getPageTitle } from "../app/navigation";
import { toggleTheme } from "../state/themeSlice";
import { logoutUser } from "../features/auth/state/authThunks";
import { useToast } from "../hooks/useToast";

function SidebarContent({ groups, onNavigate }) {
  return (
    <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-5 px-3 py-4">
      {groups.map((group) => (
        <div key={group.heading} className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--cf-text-muted)]">
            {group.heading}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={Boolean(item.end)}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[var(--cf-primary-soft)] text-[var(--cf-primary-text)]"
                      : "text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] hover:text-[var(--cf-text)]"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export default function DashboardLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast, clearToasts } = useToast();

  const user = useSelector((state) => state.auth.user);
  const mode = useSelector((state) => state.theme.mode);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const menuButtonRef = useRef(null);
  const closeDrawerButtonRef = useRef(null);
  const wasMobileMenuOpenRef = useRef(false);

  const navGroups = getNavGroupsForRole(user?.role);
  const pageTitle = getPageTitle(location.pathname, user?.role);

  useEffect(() => {
    if (mobileMenuOpen) {
      closeDrawerButtonRef.current?.focus();
    } else if (wasMobileMenuOpenRef.current) {
      menuButtonRef.current?.focus?.();
    }
    wasMobileMenuOpenRef.current = mobileMenuOpen;
  }, [mobileMenuOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    clearToasts();
    await dispatch(logoutUser());
    showToast("info", "Signed out");
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[var(--cf-bg)] text-[var(--cf-text)]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col border-r border-[var(--cf-border)] bg-[var(--cf-surface)]">
        <div className="flex h-16 items-center border-b border-[var(--cf-border)] px-5">
          <BrandLogo compact />
        </div>
        <SidebarContent groups={navGroups} />
        <div className="border-t border-[var(--cf-border)] p-3">
          <div className="flex items-center gap-2.5 rounded-lg bg-[var(--cf-surface-muted)] px-3 py-2.5">
            <Avatar name={user?.name} src={user?.avatar} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--cf-text)]">
                {user?.name}
              </p>
              <p className="truncate text-[11px] capitalize text-[var(--cf-text-muted)]">
                {user?.role}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-[var(--cf-border)] bg-[var(--cf-surface)] shadow-[var(--cf-shadow-md)]"
          >
            <div className="flex h-16 items-center justify-between border-b border-[var(--cf-border)] px-5">
              <BrandLogo compact />
              <button
                ref={closeDrawerButtonRef}
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[var(--cf-text-muted)] hover:bg-[var(--cf-surface-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarContent
              groups={navGroups}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--cf-border)] bg-[var(--cf-surface)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--cf-border)] text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate text-base font-semibold text-[var(--cf-text)]">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => dispatch(toggleTheme())}
              title={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
              aria-label={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--cf-border)] text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] hover:text-[var(--cf-text)] cursor-pointer"
            >
              {mode === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-lg border border-[var(--cf-border)] py-1 pl-1.5 pr-2.5 text-sm hover:bg-[var(--cf-surface-muted)] cursor-pointer"
              >
                <Avatar name={user?.name} src={user?.avatar} size="sm" />
                <span className="hidden max-w-[140px] truncate text-sm font-medium text-[var(--cf-text)] sm:inline">
                  {user?.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--cf-text-muted)]" />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-1.5 shadow-[var(--cf-shadow-md)]"
                >
                  <div className="border-b border-[var(--cf-border)] px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-[var(--cf-text)]">
                      {user?.name}
                    </p>
                    <p className="truncate text-xs text-[var(--cf-text-muted)]">
                      {user?.email}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone="primary" className="capitalize">
                        {user?.role}
                      </Badge>
                      {user?.isDemo && (
                        <Badge tone="warning">Demo</Badge>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/profile");
                    }}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] hover:text-[var(--cf-text)] cursor-pointer"
                  >
                    <User className="h-4 w-4" />
                    Profile
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/settings");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] hover:text-[var(--cf-text)] cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                    Settings
                  </button>
                  <div className="my-1 border-t border-[var(--cf-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--cf-danger)] hover:bg-[var(--cf-danger-soft)] cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {user?.isDemo && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-b border-[var(--cf-warning)]/30 bg-[var(--cf-warning-soft)] px-4 py-1.5 text-center text-xs text-[var(--cf-warning)]"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Read-only demo mode
            </span>
            <span className="text-[var(--cf-text-secondary)]">
              Explore fictional sample data freely &mdash; creating, editing, and deleting records are disabled.
            </span>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          <Suspense fallback={<LoadingSpinner label="Loading page..." />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
