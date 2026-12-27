import { lazy, Suspense } from "react";
import { createBrowserRouter } from "react-router";
import AuthLayout from "../layouts/AuthLayout";
import DashboardLayout from "../layouts/DashboardLayout";
import PublicRoute from "../features/auth/components/PublicRoute";
import ProtectedRoute from "../features/auth/components/ProtectedRoute";
import RoleRoute from "../features/auth/components/RoleRoute";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import { ROLES } from "../utils/constants";

// Route-level code splitting keeps the initial shell bundle lean.
const LoginPage = lazy(() => import("../features/auth/pages/LoginPage"));
const ForcePasswordChangePage = lazy(
  () => import("../features/auth/pages/ForcePasswordChangePage")
);
const DashboardPage = lazy(
  () => import("../features/dashboard/pages/DashboardPage")
);
const EmployeesPage = lazy(
  () => import("../features/employees/pages/EmployeesPage")
);
const DepartmentsPage = lazy(
  () => import("../features/departments/pages/DepartmentsPage")
);
const TasksPage = lazy(() => import("../features/tasks/pages/TasksPage"));
const ProfilePage = lazy(() => import("../features/profile/pages/ProfilePage"));
const SettingsPage = lazy(
  () => import("../features/settings/pages/SettingsPage")
);
const UnauthorizedPage = lazy(() => import("../pages/UnauthorizedPage"));
const NotFoundPage = lazy(() => import("../pages/NotFoundPage"));

// Defined at module scope so the router instance is never recreated on re-render.
export const router = createBrowserRouter([
  {
    element: <PublicRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [{ path: "/login", element: <LoginPage /> }],
      },
    ],
  },
  {
    element: <ProtectedRoute allowPasswordChangePending />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: "/change-password", element: <ForcePasswordChangePage /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <DashboardLayout />,
        children: [
          { path: "/", element: <DashboardPage /> },
          { path: "/profile", element: <ProfilePage /> },
          { path: "/settings", element: <SettingsPage /> },
          { path: "/unauthorized", element: <UnauthorizedPage /> },
          {
            element: <RoleRoute allowedRoles={[ROLES.ADMIN]} />,
            children: [
              { path: "/tasks", element: <TasksPage /> },
              { path: "/employees", element: <EmployeesPage /> },
              { path: "/departments", element: <DepartmentsPage /> },
            ],
          },
          {
            element: <RoleRoute allowedRoles={[ROLES.EMPLOYEE]} />,
            children: [{ path: "/my-tasks", element: <TasksPage /> }],
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: (
      <Suspense fallback={<LoadingSpinner fullScreen label="Loading page..." />}>
        <NotFoundPage />
      </Suspense>
    ),
  },
]);
