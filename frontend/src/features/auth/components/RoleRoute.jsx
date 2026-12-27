import { useSelector } from "react-redux";
import { Navigate, Outlet } from "react-router";

export default function RoleRoute({ allowedRoles = [] }) {
  const { user } = useSelector((state) => state.auth);

  if (!user || !Array.isArray(allowedRoles) || !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
