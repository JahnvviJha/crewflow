import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Textarea from "../../../components/ui/Textarea";
import Select from "../../../components/ui/Select";
import { TASK_PRIORITIES, TASK_STATUSES } from "../../../utils/constants";
import {
  fromDateInputValue,
  getErrorMessage,
  toDateInputValue,
} from "../../../utils/formatters";
import { useToast } from "../../../hooks/useToast";
import { useTaskMutations } from "../hooks/useTasks";

export default function TaskFormModal({
  open,
  task,
  activeEmployees = [],
  isLoadingEmployees = false,
  onClose,
}) {
  const isEdit = Boolean(task);
  const { showToast } = useToast();
  const { createMutation, updateMutation } = useTaskMutations();
  const [formError, setFormError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      title: "",
      description: "",
      status: "todo",
      priority: "medium",
      assignedTo: "",
      dueDate: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setFormError("");
    reset({
      title: task?.title || "",
      description: task?.description || "",
      status: task?.status || "todo",
      priority: task?.priority || "medium",
      assignedTo: task?.assignedTo?._id || "",
      dueDate: toDateInputValue(task?.dueDate),
    });
  }, [open, task, reset]);

  const isPending = createMutation.isPending || updateMutation.isPending;

  const hasCurrentInactiveAssignee =
    isEdit &&
    task?.assignedTo?._id &&
    !activeEmployees.some((emp) => emp._id === task.assignedTo._id);

  const onSubmit = async (values) => {
    setFormError("");
    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      status: values.status,
      priority: values.priority,
      assignedTo: values.assignedTo,
      dueDate: values.dueDate ? fromDateInputValue(values.dueDate) : null,
    };

    try {
      if (isEdit) {
        await updateMutation.mutateAsync({ id: task._id, payload });
        showToast("success", "Task updated");
      } else {
        await createMutation.mutateAsync(payload);
        showToast("success", "Task created");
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
      title={isEdit ? "Edit task" : "Create task"}
      subtitle={
        isEdit
          ? "Only changed values will be recorded in task activity history."
          : "Assign work to an active team member."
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

        <Input
          label="Title"
          placeholder="e.g. Review Q2 onboarding checklist"
          required
          error={errors.title?.message}
          {...register("title", {
            required: "Task title is required",
            minLength: { value: 2, message: "At least 2 characters" },
            maxLength: { value: 120, message: "At most 120 characters" },
          })}
        />

        <Textarea
          label="Description"
          placeholder="Add context, acceptance criteria, or links..."
          rows={3}
          error={errors.description?.message}
          {...register("description", {
            maxLength: { value: 1000, message: "At most 1000 characters" },
          })}
        />

        <Select
          label="Assignee"
          required
          disabled={isLoadingEmployees}
          error={errors.assignedTo?.message}
          {...register("assignedTo", {
            required: "Please choose an assignee",
          })}
        >
          <option value="">
            {isLoadingEmployees ? "Loading employees..." : "Select active employee"}
          </option>
          {hasCurrentInactiveAssignee && (
            <option value={task.assignedTo._id}>
              {task.assignedTo.name} (inactive — current)
            </option>
          )}
          {activeEmployees.map((emp) => (
            <option key={emp._id} value={emp._id}>
              {emp.name}
              {emp.department?.name ? ` — ${emp.department.name}` : ""}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select label="Status" {...register("status")}>
            {TASK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>

          <Select label="Priority" {...register("priority")}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>

          <Input
            label="Due date (UTC)"
            type="date"
            error={errors.dueDate?.message}
            {...register("dueDate")}
          />
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending}>
            {isEdit ? "Save changes" : "Create task"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
