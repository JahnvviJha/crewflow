import { useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import { sanitizeInternalPath } from "../../../utils/formatters";

export default function PublicRoute() {
  const { user, isInitialized } = useSelector((state) => state.auth);
  const location = useLocation();

  if (!isInitialized) {
    return <LoadingSpinner fullScreen label="Loading CrewFlow..." />;
  }

  if (user) {
    if (user.mustChangePassword) {
      return <Navigate to="/change-password" replace />;
    }
    const target = sanitizeInternalPath(location.state?.from, "/");
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
}
