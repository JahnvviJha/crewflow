import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router";
import { AlertCircle } from "lucide-react";
import BrandLogo from "../../../components/BrandLogo";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import PasswordInput from "../../../components/ui/PasswordInput";
import { EMAIL_PATTERN } from "../../../utils/validation";
import { sanitizeInternalPath } from "../../../utils/formatters";
import { useToast } from "../../../hooks/useToast";
import { clearAuthError } from "../state/authSlice";
import { loginUser } from "../state/authThunks";

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { clearToasts } = useToast();
  const { status, error } = useSelector((state) => state.auth);
  const isSubmitting = status === "loading";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: {
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    return () => {
      dispatch(clearAuthError());
    };
  }, [dispatch]);

  const onSubmit = async (values) => {
    clearToasts();
    const result = await dispatch(
      loginUser({
        email: values.email.trim(),
        password: values.password,
      })
    );

    if (loginUser.fulfilled.match(result)) {
      const loggedUser = result.payload.user;
      if (loggedUser.mustChangePassword) {
        navigate("/change-password", { replace: true });
        return;
      }
      const destination = sanitizeInternalPath(location.state?.from, "/");
      navigate(destination, { replace: true });
    }
  };

  return (
    <div className="w-full max-w-[420px]">
      <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 shadow-[var(--cf-shadow-sm)] sm:p-8">
        <div className="mb-6">
          <BrandLogo showSubtitle />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-[var(--cf-text)]">
            Sign in to your workspace
          </h1>
          <p className="mt-1.5 text-sm text-[var(--cf-text-muted)]">
            Manage employees, departments, and assigned work in one place.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-lg border border-[var(--cf-danger)]/30 bg-[var(--cf-danger-soft)] px-3.5 py-3 text-sm text-[var(--cf-danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label="Work email"
            type="email"
            autoComplete="email"
            placeholder="name@company.com"
            required
            error={errors.email?.message}
            {...register("email", {
              required: "Email is required",
              pattern: {
                value: EMAIL_PATTERN,
                message: "Enter a valid email address",
              },
            })}
          />

          <PasswordInput
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            required
            error={errors.password?.message}
            {...register("password", {
              required: "Password is required",
            })}
          />

          <Button
            type="submit"
            fullWidth
            size="lg"
            isLoading={isSubmitting}
            className="mt-2"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <p className="mt-6 border-t border-[var(--cf-border)] pt-4 text-center text-xs text-[var(--cf-text-muted)]">
          Accounts are provisioned by your workspace administrator.
        </p>
      </div>
    </div>
  );
}
