import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useSelector } from "react-redux";
import {
  Building2,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Textarea from "../../../components/ui/Textarea";
import Select from "../../../components/ui/Select";
import Badge from "../../../components/ui/Badge";
import Avatar from "../../../components/ui/Avatar";
import Modal from "../../../components/ui/Modal";
import ConfirmModal from "../../../components/ui/ConfirmModal";
import EmptyState from "../../../components/ui/EmptyState";
import ErrorState from "../../../components/ui/ErrorState";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import { useDebounce } from "../../../hooks/useDebounce";
import { useToast } from "../../../hooks/useToast";
import { formatDateUTC, getErrorMessage } from "../../../utils/formatters";
import {
  useDepartmentDetails,
  useDepartmentMutations,
  useDepartments,
} from "../hooks/useDepartments";

function DepartmentFormModal({ open, department, onClose }) {
  const isEdit = Boolean(department);
  const { showToast } = useToast();
  const { createMutation, updateMutation } = useDepartmentMutations();
  const detailQuery = useDepartmentDetails(isEdit && open ? department._id : null);
  const [formError, setFormError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: { name: "", description: "", manager: "" },
  });

  useEffect(() => {
    if (!open) return;
    setFormError("");
    reset({
      name: department?.name || "",
      description: department?.description || "",
      manager: department?.manager?._id || "",
    });
  }, [open, department, reset]);

  const activeMembers = (detailQuery.data?.members || []).filter(
    (member) => member.status === "active"
  );

  const isPending = createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (values) => {
    setFormError("");
    try {
      if (isEdit) {
        await updateMutation.mutateAsync({
          id: department._id,
          payload: {
            name: values.name.trim(),
            description: values.description.trim(),
            manager: values.manager || null,
          },
        });
        showToast("success", "Department updated");
      } else {
        await createMutation.mutateAsync({
          name: values.name.trim(),
          description: values.description.trim(),
        });
        showToast("success", "Department created");
      }
      onClose();
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit department" : "Create department"}
      subtitle={
        isEdit
          ? "Update department details or assign an active member as manager."
          : "Assign employees to this department before choosing a manager."
      }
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

        <Input
          label="Department name"
          placeholder="e.g. Platform Engineering"
          required
          error={errors.name?.message}
          {...register("name", {
            required: "Department name is required",
            minLength: { value: 2, message: "At least 2 characters" },
            maxLength: { value: 80, message: "At most 80 characters" },
          })}
        />

        <Textarea
          label="Description"
          placeholder="Briefly describe this department's responsibilities"
          error={errors.description?.message}
          {...register("description", {
            maxLength: { value: 400, message: "At most 400 characters" },
          })}
        />

        {isEdit && (
          <Select
            label="Department manager"
            disabled={detailQuery.isPending}
            {...register("manager")}
          >
            <option value="">No manager assigned</option>
            {activeMembers.map((member) => (
              <option key={member._id} value={member._id}>
                {member.name}
                {member.jobTitle ? ` — ${member.jobTitle}` : ""}
              </option>
            ))}
          </Select>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending}>
            {isEdit ? "Save changes" : "Create department"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DepartmentDetailsModal({ departmentId, isDemo = false, onClose, onEdit }) {
  const { data, isPending, isError, error, refetch } =
    useDepartmentDetails(departmentId);

  return (
    <Modal
      open={Boolean(departmentId)}
      onClose={onClose}
      title={data?.name || "Department details"}
      subtitle={data?.description || "Department overview and assigned members"}
      maxWidth="max-w-2xl"
    >
      {isPending ? (
        <LoadingSpinner label="Loading department..." />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-[var(--cf-surface-muted)] p-3.5">
              <p className="text-xs text-[var(--cf-text-muted)]">Total members</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--cf-text)]">
                {data.memberCount}
              </p>
            </div>
            <div className="rounded-lg bg-[var(--cf-surface-muted)] p-3.5">
              <p className="text-xs text-[var(--cf-text-muted)]">Active members</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--cf-success)]">
                {data.activeMemberCount}
              </p>
            </div>
            <div className="rounded-lg bg-[var(--cf-surface-muted)] p-3.5">
              <p className="text-xs text-[var(--cf-text-muted)]">Created</p>
              <p className="mt-1 text-sm font-medium text-[var(--cf-text)]">
                {formatDateUTC(data.createdAt)}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--cf-border)] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--cf-text-muted)]">
              Department manager
            </p>
            {data.manager ? (
              <div className="mt-2.5 flex items-center gap-3">
                <Avatar name={data.manager.name} src={data.manager.avatar} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--cf-text)]">
                    {data.manager.name}
                  </p>
                  <p className="truncate text-xs text-[var(--cf-text-muted)]">
                    {data.manager.jobTitle || data.manager.email}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-[var(--cf-text-muted)]">
                No manager assigned yet.
              </p>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--cf-text)]">
                Members ({data.members.length})
              </h3>
              <span className="text-xs text-[var(--cf-text-muted)]">
                Reassign via Employees page
              </span>
            </div>
            {data.members.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--cf-border)] px-4 py-6 text-center text-sm text-[var(--cf-text-muted)]">
                No employees are assigned to this department.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--cf-border)] rounded-lg border border-[var(--cf-border)]">
                {data.members.map((member) => (
                  <li
                    key={member._id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={member.name} src={member.avatar} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--cf-text)]">
                          {member.name}
                        </p>
                        <p className="truncate text-xs text-[var(--cf-text-muted)]">
                          {member.jobTitle || member.email}
                        </p>
                      </div>
                    </div>
                    <Badge
                      tone={member.status === "active" ? "success" : "neutral"}
                      className="capitalize"
                    >
                      {member.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--cf-border)] pt-4">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button
              disabled={isDemo}
              title={isDemo ? "Disabled in read-only demo mode" : undefined}
              onClick={() => {
                onClose();
                onEdit(data);
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit department
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function DepartmentsPage() {
  const user = useSelector((state) => state.auth.user);
  const isDemo = Boolean(user?.isDemo);
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const [formOpen, setFormOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [viewingDeptId, setViewingDeptId] = useState(null);
  const [deletingDept, setDeletingDept] = useState(null);

  const { data: departments = [], isPending, isError, error, refetch } =
    useDepartments(debouncedSearch);
  const { deleteMutation } = useDepartmentMutations();

  const handleDelete = async () => {
    if (!deletingDept) return;
    try {
      await deleteMutation.mutateAsync(deletingDept._id);
      showToast("success", `"${deletingDept.name}" deleted`);
      setDeletingDept(null);
    } catch (err) {
      showToast("error", getErrorMessage(err));
      setDeletingDept(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--cf-text)]">
            Departments
          </h2>
          <p className="mt-0.5 text-sm text-[var(--cf-text-muted)]">
            Organize teams, assign active managers, and view live member counts.
          </p>
        </div>
        <Button
          disabled={isDemo}
          title={isDemo ? "Disabled in read-only demo mode" : undefined}
          onClick={() => {
            setEditingDept(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          New department
        </Button>
      </div>

      {/* Search bar */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cf-text-muted)]" />
        <input
          type="search"
          aria-label="Search departments"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search departments..."
          className="h-10 w-full rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] pl-9 pr-9 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] outline-none focus:border-[var(--cf-primary)]"
        />
        {search && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearch("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--cf-text-muted)] hover:text-[var(--cf-text)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isPending ? (
        <LoadingSpinner label="Loading departments..." />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : departments.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title={debouncedSearch ? "No matching departments" : "No departments yet"}
          description={
            debouncedSearch
              ? "Try a different search term or clear your filter."
              : "Create your first department to organize employees."
          }
          action={
            debouncedSearch ? (
              <Button variant="secondary" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : (
              <Button
                onClick={() => {
                  setEditingDept(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Create department
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((dept) => {
            const inactiveCount = dept.memberCount - dept.activeMemberCount;
            return (
              <article
                key={dept._id}
                className="flex flex-col rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--cf-primary-soft)] text-[var(--cf-primary-text)]">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[var(--cf-text)]">
                        {dept.name}
                      </h3>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--cf-text-muted)]">
                        <Users className="h-3.5 w-3.5" />
                        {dept.activeMemberCount} active
                        {inactiveCount > 0 ? ` · ${inactiveCount} inactive` : ""}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-[var(--cf-text-secondary)]">
                  {dept.description || "No description provided."}
                </p>

                <div className="mt-4 rounded-lg bg-[var(--cf-surface-muted)] px-3 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--cf-text-muted)]">
                    Manager
                  </p>
                  {dept.manager ? (
                    <div className="mt-1.5 flex items-center gap-2">
                      <Avatar
                        name={dept.manager.name}
                        src={dept.manager.avatar}
                        size="sm"
                      />
                      <span className="truncate text-xs font-medium text-[var(--cf-text)]">
                        {dept.manager.name}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-[var(--cf-text-muted)]">
                      Unassigned
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-[var(--cf-border)] pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setViewingDeptId(dept._id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isDemo}
                    title={isDemo ? "Disabled in read-only demo mode" : undefined}
                    onClick={() => {
                      setEditingDept(dept);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isDemo}
                    title={isDemo ? "Disabled in read-only demo mode" : `Delete ${dept.name}`}
                    className="ml-auto text-[var(--cf-danger)] hover:bg-[var(--cf-danger-soft)] hover:text-[var(--cf-danger)]"
                    aria-label={`Delete ${dept.name}`}
                    onClick={() => setDeletingDept(dept)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <DepartmentFormModal
        open={formOpen}
        department={editingDept}
        onClose={() => setFormOpen(false)}
      />

      <DepartmentDetailsModal
        departmentId={viewingDeptId}
        isDemo={isDemo}
        onClose={() => setViewingDeptId(null)}
        onEdit={(dept) => {
          setEditingDept(dept);
          setFormOpen(true);
        }}
      />

      <ConfirmModal
        open={Boolean(deletingDept)}
        onClose={() => setDeletingDept(null)}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
        title="Delete department?"
        confirmLabel="Delete department"
        message={
          deletingDept
            ? deletingDept.memberCount > 0
              ? `"${deletingDept.name}" currently has ${deletingDept.memberCount} assigned employee(s). Deletion is blocked until all active and inactive employees are reassigned.`
              : `Are you sure you want to permanently delete "${deletingDept.name}"? This cannot be undone.`
            : ""
        }
      />
    </div>
  );
}
