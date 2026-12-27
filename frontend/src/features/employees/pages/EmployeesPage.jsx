import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router";
import {
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import PasswordInput from "../../../components/ui/PasswordInput";
import Select from "../../../components/ui/Select";
import Textarea from "../../../components/ui/Textarea";
import Badge from "../../../components/ui/Badge";
import Avatar from "../../../components/ui/Avatar";
import Modal from "../../../components/ui/Modal";
import ConfirmModal from "../../../components/ui/ConfirmModal";
import EmptyState from "../../../components/ui/EmptyState";
import ErrorState from "../../../components/ui/ErrorState";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import Pagination from "../../../components/ui/Pagination";
import PasswordRulesList from "../../../components/PasswordRulesList";
import { useDebounce } from "../../../hooks/useDebounce";
import { useToast } from "../../../hooks/useToast";
import { useDepartments } from "../../departments/hooks/useDepartments";
import { setAuthenticatedUser } from "../../auth/state/authSlice";
import {
  formatDateUTC,
  fromDateInputValue,
  getErrorMessage,
  toDateInputValue,
} from "../../../utils/formatters";
import {
  EMAIL_PATTERN,
  getPasswordRuleChecks,
  validateNewPassword,
} from "../../../utils/validation";
import { useEmployeeMutations, useEmployees } from "../hooks/useEmployees";

function EmployeeFormModal({ open, employee, departments, onClose }) {
  const isEdit = Boolean(employee);
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth.user);
  const { showToast } = useToast();
  const { createMutation, updateMutation } = useEmployeeMutations();
  const [formError, setFormError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm({
    defaultValues: {
      name: "",
      email: "",
      temporaryPassword: "",
      role: "employee",
      jobTitle: "",
      bio: "",
      department: "",
      joiningDate: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setFormError("");
    reset({
      name: employee?.name || "",
      email: employee?.email || "",
      temporaryPassword: "",
      role: employee?.role || "employee",
      jobTitle: employee?.jobTitle || "",
      bio: employee?.bio || "",
      department: employee?.department?._id || "",
      joiningDate: toDateInputValue(employee?.joiningDate),
    });
  }, [open, employee, reset]);

  const tempPw = watch("temporaryPassword") || "";
  const ruleChecks = getPasswordRuleChecks(tempPw);
  const isPending = createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (values) => {
    setFormError("");
    try {
      if (isEdit) {
        const updated = await updateMutation.mutateAsync({
          id: employee._id,
          payload: {
            name: values.name.trim(),
            role: values.role,
            jobTitle: values.jobTitle.trim(),
            bio: values.bio.trim(),
            department: values.department || null,
            ...(values.joiningDate
              ? { joiningDate: fromDateInputValue(values.joiningDate) }
              : {}),
          },
        });
        if (updated._id === currentUser?._id) {
          dispatch(setAuthenticatedUser(updated));
        }
        showToast("success", "Employee updated");
      } else {
        await createMutation.mutateAsync({
          name: values.name.trim(),
          email: values.email.trim(),
          temporaryPassword: values.temporaryPassword,
          role: values.role,
          jobTitle: values.jobTitle.trim(),
          bio: values.bio.trim(),
          department: values.department || null,
          ...(values.joiningDate
            ? { joiningDate: fromDateInputValue(values.joiningDate) }
            : {}),
        });
        showToast(
          "success",
          "Employee onboarded. They must change their temporary password on first sign-in."
        );
      }
      reset({
        name: "",
        email: "",
        temporaryPassword: "",
        role: "employee",
        jobTitle: "",
        bio: "",
        department: "",
        joiningDate: "",
      });
      onClose();
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit employee" : "Onboard employee"}
      subtitle={
        isEdit
          ? "Update profile details, role, or department assignment."
          : "The employee will be required to change their temporary password on first login."
      }
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {formError && (
          <p
            role="alert"
            className="rounded-lg border border-[var(--cf-danger)]/30 bg-[var(--cf-danger-soft)] px-3 py-2.5 text-sm text-[var(--cf-danger)]"
          >
            {formError}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Full name"
            placeholder="e.g. Priya Sharma"
            required
            error={errors.name?.message}
            {...register("name", {
              required: "Full name is required",
              minLength: { value: 2, message: "At least 2 characters" },
              maxLength: { value: 80, message: "At most 80 characters" },
            })}
          />
          <Input
            label="Work email"
            type="email"
            placeholder="name@company.com"
            required={!isEdit}
            disabled={isEdit}
            error={errors.email?.message}
            {...register(
              "email",
              isEdit
                ? {}
                : {
                    required: "Email is required",
                    pattern: {
                      value: EMAIL_PATTERN,
                      message: "Enter a valid email",
                    },
                  }
            )}
          />
        </div>

        {!isEdit && (
          <div className="space-y-2">
            <PasswordInput
              label="Temporary password"
              autoComplete="new-password"
              placeholder="Set initial temporary password"
              required
              error={errors.temporaryPassword?.message}
              {...register("temporaryPassword", {
                validate: (value) => validateNewPassword(value),
              })}
            />
            <PasswordRulesList checks={ruleChecks} />
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Role" required {...register("role")}>
            <option value="employee">Employee</option>
            <option value="admin">Administrator</option>
          </Select>
          <Select label="Department" {...register("department")}>
            <option value="">Unassigned</option>
            {departments.map((dept) => (
              <option key={dept._id} value={dept._id}>
                {dept.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Job title"
            placeholder="e.g. Backend Engineer"
            error={errors.jobTitle?.message}
            {...register("jobTitle", {
              maxLength: { value: 80, message: "At most 80 characters" },
            })}
          />
          <Input
            label="Joining date"
            type="date"
            error={errors.joiningDate?.message}
            {...register("joiningDate")}
          />
        </div>

        <Textarea
          label="Bio"
          placeholder="Optional role summary"
          rows={2}
          error={errors.bio?.message}
          {...register("bio", {
            maxLength: { value: 400, message: "At most 400 characters" },
          })}
        />

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending}>
            {isEdit ? "Save changes" : "Create employee"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EmployeeDetailsModal({ employee, isDemo = false, onClose, onEdit }) {
  return (
    <Modal
      open={Boolean(employee)}
      onClose={onClose}
      title="Employee profile"
      maxWidth="max-w-lg"
    >
      {employee && (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={employee.name} src={employee.avatar} size="lg" />
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-[var(--cf-text)]">
                {employee.name}
              </h3>
              <p className="truncate text-sm text-[var(--cf-text-muted)]">
                {employee.jobTitle || "No job title"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="primary" className="capitalize">
                  {employee.role}
                </Badge>
                <Badge
                  tone={employee.status === "active" ? "success" : "neutral"}
                  className="capitalize"
                >
                  {employee.status}
                </Badge>
                {employee.mustChangePassword && (
                  <Badge tone="warning">Temp password pending</Badge>
                )}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 rounded-lg bg-[var(--cf-surface-muted)] p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Work email</dt>
              <dd className="mt-0.5 truncate font-medium text-[var(--cf-text)]">
                {employee.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Department</dt>
              <dd className="mt-0.5 truncate font-medium text-[var(--cf-text)]">
                {employee.department?.name || "Unassigned"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Joined</dt>
              <dd className="mt-0.5 font-medium text-[var(--cf-text)]">
                {formatDateUTC(employee.joiningDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--cf-text-muted)]">Created</dt>
              <dd className="mt-0.5 font-medium text-[var(--cf-text)]">
                {formatDateUTC(employee.createdAt)}
              </dd>
            </div>
          </dl>

          {employee.bio && (
            <div>
              <p className="text-xs font-medium text-[var(--cf-text-muted)]">Bio</p>
              <p className="mt-1 text-sm text-[var(--cf-text-secondary)]">
                {employee.bio}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[var(--cf-border)] pt-4">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button
              disabled={isDemo}
              title={isDemo ? "Disabled in read-only demo mode" : undefined}
              onClick={() => {
                onClose();
                onEdit(employee);
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit employee
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function EmployeesPage() {
  const user = useSelector((state) => state.auth.user);
  const isDemo = Boolean(user?.isDemo);
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");

  const debouncedSearch = useDebounce(search, 350);

  const [formOpen, setFormOpen] = useState(!isDemo && searchParams.get("new") === "1");
  const [editingEmp, setEditingEmp] = useState(null);
  const [viewingEmp, setViewingEmp] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      if (!isDemo) setFormOpen(true);
      searchParams.delete("new");
      setSearchParams(searchParams, { replace: true });
    }
  }, [isDemo, searchParams, setSearchParams]);

  const departmentsQuery = useDepartments("");
  const departments = departmentsQuery.data || [];

  const employeesQuery = useEmployees({
    page,
    limit: 10,
    search: debouncedSearch,
    role,
    department,
    status,
  });
  const { updateMutation } = useEmployeeMutations();

  const hasFilters = Boolean(search || role || department || status);

  const resetFilters = () => {
    setSearch("");
    setRole("");
    setDepartment("");
    setStatus("");
    setPage(1);
  };

  const handleStatusConfirm = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.status === "active" ? "inactive" : "active";
    try {
      await updateMutation.mutateAsync({
        id: statusTarget._id,
        payload: { status: nextStatus },
      });
      showToast(
        "success",
        `${statusTarget.name} marked as ${nextStatus}`
      );
      setStatusTarget(null);
    } catch (error) {
      showToast("error", getErrorMessage(error));
      setStatusTarget(null);
    }
  };

  const employees = employeesQuery.data?.employees || [];
  const pagination = employeesQuery.data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--cf-text)]">
            Employees
          </h2>
          <p className="mt-0.5 text-sm text-[var(--cf-text-muted)]">
            Onboard team members, assign departments, and manage account status.
          </p>
        </div>
        <Button
          disabled={isDemo}
          title={isDemo ? "Disabled in read-only demo mode" : undefined}
          onClick={() => {
            setEditingEmp(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add employee
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 shadow-[var(--cf-shadow-sm)]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cf-text-muted)]" />
            <input
              type="search"
              aria-label="Search employees"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, or title..."
              className="h-10 w-full rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] pl-9 pr-3 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] outline-none focus:border-[var(--cf-primary)]"
            />
          </div>

          <Select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="employee">Employee</option>
          </Select>

          <Select
            aria-label="Filter by department"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All departments</option>
            <option value="unassigned">Unassigned</option>
            {departments.map((dept) => (
              <option key={dept._id} value={dept._id}>
                {dept.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>

          {hasFilters && (
            <Button variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-4 w-4" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] shadow-[var(--cf-shadow-sm)]">
        {employeesQuery.isPending ? (
          <LoadingSpinner label="Loading employees..." />
        ) : employeesQuery.isError ? (
          <div className="p-6">
            <ErrorState
              message={getErrorMessage(employeesQuery.error)}
              onRetry={employeesQuery.refetch}
            />
          </div>
        ) : employees.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No employees found"
              description={
                hasFilters
                  ? "No employees match your current filters."
                  : "Onboard your first team member to get started."
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" onClick={resetFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Button
                    onClick={() => {
                      setEditingEmp(null);
                      setFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add employee
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-[var(--cf-border)] bg-[var(--cf-surface-muted)] text-xs uppercase tracking-wider text-[var(--cf-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Employee</th>
                    <th className="px-4 py-3 font-semibold">Department</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cf-border)]">
                  {employees.map((emp) => (
                    <tr
                      key={emp._id}
                      className="transition-colors hover:bg-[var(--cf-surface-muted)]/60"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={emp.name} src={emp.avatar} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--cf-text)]">
                              {emp.name}
                            </p>
                            <p className="truncate text-xs text-[var(--cf-text-muted)]">
                              {emp.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--cf-text-secondary)]">
                        {emp.department?.name || (
                          <span className="text-[var(--cf-text-muted)]">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={emp.role === "admin" ? "primary" : "neutral"}
                          className="capitalize"
                        >
                          {emp.role}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={emp.status === "active" ? "success" : "neutral"}
                          className="capitalize"
                        >
                          {emp.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`View ${emp.name}`}
                            onClick={() => setViewingEmp(emp)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isDemo}
                            title={isDemo ? "Disabled in read-only demo mode" : `Edit ${emp.name}`}
                            aria-label={`Edit ${emp.name}`}
                            onClick={() => {
                              setEditingEmp(emp);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isDemo}
                            title={
                              isDemo
                                ? "Disabled in read-only demo mode"
                                : emp.status === "active"
                                  ? `Deactivate ${emp.name}`
                                  : `Reactivate ${emp.name}`
                            }
                            aria-label={
                              emp.status === "active"
                                ? `Deactivate ${emp.name}`
                                : `Reactivate ${emp.name}`
                            }
                            className={
                              emp.status === "active"
                                ? "text-[var(--cf-warning)] hover:bg-[var(--cf-warning-soft)] hover:text-[var(--cf-warning)]"
                                : "text-[var(--cf-success)] hover:bg-[var(--cf-success-soft)] hover:text-[var(--cf-success)]"
                            }
                            onClick={() => setStatusTarget(emp)}
                          >
                            {emp.status === "active" ? (
                              <UserX className="h-4 w-4" />
                            ) : (
                              <UserCheck className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <EmployeeFormModal
        open={formOpen}
        employee={editingEmp}
        departments={departments}
        onClose={() => setFormOpen(false)}
      />

      <EmployeeDetailsModal
        employee={viewingEmp}
        isDemo={isDemo}
        onClose={() => setViewingEmp(null)}
        onEdit={(emp) => {
          setEditingEmp(emp);
          setFormOpen(true);
        }}
      />

      <ConfirmModal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleStatusConfirm}
        isLoading={updateMutation.isPending}
        variant={statusTarget?.status === "active" ? "danger" : "primary"}
        title={
          statusTarget?.status === "active"
            ? "Deactivate employee?"
            : "Reactivate employee?"
        }
        confirmLabel={
          statusTarget?.status === "active" ? "Deactivate" : "Reactivate"
        }
        message={
          statusTarget?.status === "active"
            ? `${statusTarget.name} will be signed out immediately and unable to log in. Their historical tasks, comments, and manager role cleanup will be handled safely.`
            : `${statusTarget?.name} will be able to sign in again with their existing password.`
        }
      />
    </div>
  );
}
