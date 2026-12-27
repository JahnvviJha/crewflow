export const ROLES = {
  ADMIN: "admin",
  EMPLOYEE: "employee",
};

export const TASK_STATUSES = [
  { value: "todo", label: "To Do", column: "todo", tone: "neutral" },
  { value: "in-progress", label: "In Progress", column: "inProgress", tone: "info" },
  { value: "completed", label: "Completed", column: "completed", tone: "success" },
];

export const TASK_PRIORITIES = [
  { value: "low", label: "Low", tone: "success" },
  { value: "medium", label: "Medium", tone: "warning" },
  { value: "high", label: "High", tone: "danger" },
];

export const THEME_STORAGE_KEY = "crewflow_theme";
export const MAX_BCRYPT_BYTES = 72;
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
