import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { RouterProvider } from "react-router";
import { router } from "./router";
import { useThemeSync } from "../hooks/useThemeSync";
import { initializeSession } from "../features/auth/state/authThunks";

export default function App() {
  const dispatch = useDispatch();
  useThemeSync();

  useEffect(() => {
    dispatch(initializeSession());
  }, [dispatch]);

  return <RouterProvider router={router} />;
}
