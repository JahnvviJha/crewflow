import { useState } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import { AlertCircle, LogOut, ShieldAlert } from "lucide-react";
import BrandLogo from "../../../components/BrandLogo";
import PasswordRulesList from "../../../components/PasswordRulesList";
import Button from "../../../components/ui/Button";
import PasswordInput from "../../../components/ui/PasswordInput";
import {
  getPasswordRuleChecks,
  validateNewPassword,
} from "../../../utils/validation";
import { changePasswordUser, logoutUser } from "../state/authThunks";
import { useToast } from "../../../hooks/useToast";

export default function ForcePasswordChangePage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { showToast, clearToasts } = useToast();
  const user = useSelector((state) => state.auth.user);

  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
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

  const onSubmit = async (values) => {
    setSubmitError("");
    clearToasts();
    setIsSubmitting(true);

    const result = await dispatch(
      changePasswordUser({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      })
    );

    setIsSubmitting(false);

    if (changePasswordUser.fulfilled.match(result)) {
      showToast("success", "Password updated. Welcome to CrewFlow.");
      navigate("/", { replace: true });
    } else {
      setSubmitError(
        result.payload?.message || "Unable to update your password"
      );
    }
  };

  const handleLogout = async () => {
    clearToasts();
    await dispatch(logoutUser());
    navigate("/login", { replace: true });
  };

  return (
    <div className="w-full max-w-[460px]">
      <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 shadow-[var(--cf-shadow-sm)] sm:p-8">
        <BrandLogo compact />

        <div className="mt-5 flex items-start gap-3 rounded-lg border border-[var(--cf-warning)]/30 bg-[var(--cf-warning-soft)] p-3.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cf-warning)]" />
          <div className="text-xs leading-relaxed text-[var(--cf-text)]">
            <p className="font-semibold">Password update required</p>
            <p className="mt-0.5 text-[var(--cf-text-secondary)]">
              Hi {user?.name || "there"}, please replace your temporary password
              before accessing the workspace.
            </p>
          </div>
        </div>

        {submitError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-[var(--cf-danger)]/30 bg-[var(--cf-danger-soft)] px-3.5 py-3 text-sm text-[var(--cf-danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-5 space-y-4">
          <PasswordInput
            label="Current (temporary) password"
            autoComplete="current-password"
            placeholder="Enter temporary password"
            required
            error={errors.currentPassword?.message}
            {...register("currentPassword", {
              required: "Current password is required",
            })}
          />

          <PasswordInput
            label="New password"
            autoComplete="new-password"
            placeholder="Create a new password"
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
            required
            error={errors.confirmPassword?.message}
            {...register("confirmPassword", {
              required: "Please confirm your new password",
              validate: (value) =>
                value === newPasswordValue || "Passwords do not match",
            })}
          />

          <div className="flex flex-col gap-2.5 pt-2">
            <Button type="submit" fullWidth size="lg" isLoading={isSubmitting}>
              {isSubmitting ? "Updating password..." : "Update password & continue"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              fullWidth
              onClick={handleLogout}
              disabled={isSubmitting}
            >
              <LogOut className="h-4 w-4" />
              Sign out instead
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
