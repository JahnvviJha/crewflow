import { MAX_BCRYPT_BYTES } from "./constants";

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getUtf8ByteLength(value = "") {
  return new TextEncoder().encode(String(value)).length;
}

export function validateNewPassword(value, currentPassword = "") {
  if (!value) return "Password is required";
  if (value.length < 8) return "Password must be at least 8 characters";
  if (getUtf8ByteLength(value) > MAX_BCRYPT_BYTES) {
    return "Password is too long (maximum 72 standard characters / UTF-8 bytes)";
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return "Password must contain at least one letter and one number";
  }
  if (currentPassword && value === currentPassword) {
    return "New password must be different from your current password";
  }
  return true;
}

export function getPasswordRuleChecks(value = "", currentPassword = "") {
  const bytes = getUtf8ByteLength(value);
  return [
    { label: "At least 8 characters", met: value.length >= 8 },
    {
      label: "Up to 72 characters (72-byte limit for non-ASCII symbols)",
      met: value.length > 0 && bytes <= MAX_BCRYPT_BYTES,
    },
    {
      label: "Includes both a letter and a number",
      met: /[A-Za-z]/.test(value) && /\d/.test(value),
    },
    ...(currentPassword
      ? [
          {
            label: "Different from current password",
            met: value.length > 0 && value !== currentPassword,
          },
        ]
      : []),
  ];
}
