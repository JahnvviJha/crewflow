import { createSlice } from "@reduxjs/toolkit";
import { THEME_STORAGE_KEY } from "../utils/constants";

function getInitialTheme() {
  if (typeof window === "undefined") return "light";
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark") {
    return saved;
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

const themeSlice = createSlice({
  name: "theme",
  initialState: {
    mode: getInitialTheme(),
  },
  reducers: {
    setTheme(state, action) {
      if (action.payload === "light" || action.payload === "dark") {
        state.mode = action.payload;
        window.localStorage.setItem(THEME_STORAGE_KEY, action.payload);
      }
    },
    toggleTheme(state) {
      state.mode = state.mode === "dark" ? "light" : "dark";
      window.localStorage.setItem(THEME_STORAGE_KEY, state.mode);
    },
  },
});

export const { setTheme, toggleTheme } = themeSlice.actions;
export default themeSlice.reducer;
