export function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getErrorMessage(error, fallback = "Something went wrong") {
  const apiErrors = error?.response?.data?.errors;
  if (Array.isArray(apiErrors) && apiErrors.length > 0 && apiErrors[0].message) {
    return apiErrors[0].message;
  }
  return error?.response?.data?.message || error?.message || fallback;
}

/**
 * Ensures post-login redirects only target safe internal application paths.
 */
export function sanitizeInternalPath(candidate, fallback = "/") {
  if (typeof candidate !== "string" || !candidate.trim()) {
    return fallback;
  }
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (
    trimmed.startsWith("/login") ||
    trimmed.startsWith("/change-password") ||
    trimmed.startsWith("/unauthorized")
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Format date-only backend fields (dueDate, joiningDate) in UTC so local browser
 * timezones never shift the displayed calendar day.
 */
export function formatDateUTC(value, fallback = "—") {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function toDateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function fromDateInputValue(ymd) {
  if (!ymd) return null;
  return `${ymd}T00:00:00.000Z`;
}

export function formatDateTime(value, fallback = "—") {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
