import { useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";

export default function ProtectedRoute({ allowPasswordChangePending = false }) {
  const { user, isInitialized } = useSelector((state) => state.auth);
  const location = useLocation();

  if (!isInitialized) {
    return <LoadingSpinner fullScreen label="Restoring your session..." />;
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (user.mustChangePassword && !allowPasswordChangePending) {
    return <Navigate to="/change-password" replace />;
  }

  if (!user.mustChangePassword && allowPasswordChangePending) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
