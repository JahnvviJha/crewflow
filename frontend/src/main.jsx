import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { QueryClientProvider } from "@tanstack/react-query";
import "./index.css";

import App from "./app/App";
import { store } from "./app/store";
import { queryClient } from "./app/queryClient";
import {
  advanceAuthEpoch,
  configureAuthInterceptor,
  setDemoSessionMode,
} from "./api/axiosClient";
import { ToastProvider } from "./components/ui/Toast";
import { sessionExpired } from "./features/auth/state/authSlice";

configureAuthInterceptor({
  onExpired: () => {
    advanceAuthEpoch();
    setDemoSessionMode(false);
    queryClient.cancelQueries();
    queryClient.clear();
    store.dispatch(sessionExpired());
  },
});

createRoot(document.getElementById("root")).render(
  <QueryClientProvider client={queryClient}>
    <Provider store={store}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </Provider>
  </QueryClientProvider>
);
