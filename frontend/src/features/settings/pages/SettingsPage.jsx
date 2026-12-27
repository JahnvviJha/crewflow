import { useState } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import { AlertCircle, LogOut, Moon, Sun } from "lucide-react";
import Button from "../../../components/ui/Button";
import Badge from "../../../components/ui/Badge";
import PasswordInput from "../../../components/ui/PasswordInput";
import PasswordRulesList from "../../../components/PasswordRulesList";
import { setTheme } from "../../../state/themeSlice";
import { changePasswordUser, logoutUser } from "../../auth/state/authThunks";
import {
  getPasswordRuleChecks,
  validateNewPassword,
} from "../../../utils/validation";
import { useToast } from "../../../hooks/useToast";

export default function SettingsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { showToast, clearToasts } = useToast();

  const user = useSelector((state) => state.auth.user);
  const isDemo = Boolean(user?.isDemo);
  const mode = useSelector((state) => state.theme.mode);

  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const currentPasswordValue = watch("currentPassword") || "";
  const newPasswordValue = watch("newPassword") || "";
  const ruleChecks = getPasswordRuleChecks(newPasswordValue, currentPasswordValue);

  const onChangePassword = async (values) => {
    setSubmitError("");
    setIsSubmitting(true);

    const result = await dispatch(
      changePasswordUser({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      })
    );

    setIsSubmitting(false);

    if (changePasswordUser.fulfilled.match(result)) {
      reset({ currentPassword: "", newPassword: "", confirmPassword: "" });
      showToast("success", "Password updated. Your session has been refreshed.");
    } else {
      setSubmitError(result.payload?.message || "Unable to change password");
    }
  };

  const handleLogout = async () => {
    clearToasts();
    await dispatch(logoutUser());
    showToast("info", "Signed out");
    navigate("/login", { replace: true });
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[var(--cf-text)]">
          Settings
        </h2>
        <p className="mt-0.5 text-sm text-[var(--cf-text-muted)]">
          Manage appearance preferences, account security, and session access.
        </p>
      </div>

      {/* Appearance */}
      <section className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]">
        <h3 className="text-sm font-semibold text-[var(--cf-text)]">
          Appearance
        </h3>
        <p className="mt-0.5 text-xs text-[var(--cf-text-muted)]">
          Choose how CrewFlow looks in this browser.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { value: "light", label: "Light", icon: Sun, desc: "Clean slate light theme" },
            { value: "dark", label: "Dark", icon: Moon, desc: "Low-glare dark slate theme" },
          ].map((option) => {
            const Icon = option.icon;
            const active = mode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => dispatch(setTheme(option.value))}
                className={`flex items-center gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--cf-primary)] bg-[var(--cf-primary-soft)]"
                    : "border-[var(--cf-border)] bg-[var(--cf-surface)] hover:bg-[var(--cf-surface-muted)]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[var(--cf-primary-text)]" : "text-[var(--cf-text-muted)]"
                  }`}
                />
                <div>
                  <p className="text-sm font-medium text-[var(--cf-text)]">
                    {option.label}
                  </p>
                  <p className="text-xs text-[var(--cf-text-muted)]">{option.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voluntary Password Change */}
      <section className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]">
        <h3 className="text-sm font-semibold text-[var(--cf-text)]">
          Change password
        </h3>
        <p className="mt-0.5 text-xs text-[var(--cf-text-muted)]">
          {isDemo
            ? "Password changes are disabled in read-only demo mode."
            : "Updating your password invalidates older access and refresh tokens and issues a fresh session."}
        </p>

        {submitError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-[var(--cf-danger)]/30 bg-[var(--cf-danger-soft)] px-3.5 py-3 text-sm text-[var(--cf-danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit(onChangePassword)}
          noValidate
          className="mt-4 space-y-4"
        >
          <PasswordInput
            label="Current password"
            autoComplete="current-password"
            placeholder="Enter current password"
            disabled={isDemo}
            required
            error={errors.currentPassword?.message}
            {...register("currentPassword", {
              required: "Current password is required",
            })}
          />

          <PasswordInput
            label="New password"
            autoComplete="new-password"
            placeholder="Enter new password"
            disabled={isDemo}
            required
            error={errors.newPassword?.message}
            {...register("newPassword", {
              validate: (value) =>
                validateNewPassword(value, currentPasswordValue),
            })}
          />

          <PasswordRulesList checks={ruleChecks} />

          <PasswordInput
            label="Confirm new password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            disabled={isDemo}
            required
            error={errors.confirmPassword?.message}
            {...register("confirmPassword", {
              required: "Please confirm your new password",
              validate: (value) =>
                value === newPasswordValue || "Passwords do not match",
            })}
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              isLoading={isSubmitting}
              disabled={isDemo}
              title={isDemo ? "Disabled in read-only demo mode" : undefined}
            >
              Update password
            </Button>
          </div>
        </form>
      </section>

      {/* Account & Sign Out */}
      <section className="flex flex-col gap-4 rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[var(--cf-text)]">Account</h3>
          <p className="mt-0.5 text-xs text-[var(--cf-text-muted)]">
            Signed in as <strong className="text-[var(--cf-text)]">{user?.email}</strong>
          </p>
          <div className="mt-2 flex gap-1.5">
            <Badge tone="primary" className="capitalize">
              {user?.role}
            </Badge>
            <Badge
              tone={user?.status === "active" ? "success" : "neutral"}
              className="capitalize"
            >
              {user?.status}
            </Badge>
          </div>
        </div>

        <Button variant="secondary" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </section>
    </div>
  );
}
