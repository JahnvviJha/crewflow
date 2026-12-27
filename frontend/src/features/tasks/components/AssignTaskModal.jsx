import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import Avatar from "../../../components/ui/Avatar";
import { useToast } from "../../../hooks/useToast";
import { getErrorMessage } from "../../../utils/formatters";
import { useTaskMutations } from "../hooks/useTasks";

export default function AssignTaskModal({
  task,
  activeEmployees = [],
  onClose,
}) {
  const { showToast } = useToast();
  const { assignMutation } = useTaskMutations();
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!task) return;
    setSelectedId(task.assignedTo?._id || "");
    setSearch("");
    setErrorMsg("");
  }, [task]);

  if (!task) return null;

  const filtered = activeEmployees.filter((emp) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      emp.name.toLowerCase().includes(q) ||
      emp.email.toLowerCase().includes(q) ||
      (emp.department?.name || "").toLowerCase().includes(q)
    );
  });

  const handleAssign = async () => {
    setErrorMsg("");
    try {
      await assignMutation.mutateAsync({ id: task._id, assignedTo: selectedId });
      showToast("success", "Task reassigned");
      onClose();
    } catch (error) {
      setErrorMsg(getErrorMessage(error));
    }
  };

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title="Reassign task"
      subtitle={task.title}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {errorMsg && (
          <p
            role="alert"
            className="rounded-lg border border-[var(--cf-danger)]/30 bg-[var(--cf-danger-soft)] px-3 py-2 text-sm text-[var(--cf-danger)]"
          >
            {errorMsg}
          </p>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cf-text-muted)]" />
          <input
            type="search"
            aria-label="Search active employees"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search active employees..."
            className="h-9 w-full rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] pl-9 pr-3 text-sm text-[var(--cf-text)] outline-none focus:border-[var(--cf-primary)]"
          />
        </div>

        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {filtered.map((emp) => {
            const isSelected = selectedId === emp._id;
            return (
              <label
                key={emp._id}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                  isSelected
                    ? "border-[var(--cf-primary)] bg-[var(--cf-primary-soft)]/60"
                    : "border-[var(--cf-border)] hover:bg-[var(--cf-surface-muted)]"
                }`}
              >
                <input
                  type="radio"
                  name="assignee"
                  value={emp._id}
                  checked={isSelected}
                  onChange={() => setSelectedId(emp._id)}
                  className="accent-[var(--cf-primary)]"
                />
                <Avatar name={emp.name} src={emp.avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--cf-text)]">
                    {emp.name}
                  </p>
                  <p className="truncate text-xs text-[var(--cf-text-muted)]">
                    {emp.department?.name || "Unassigned"}
                  </p>
                </div>
              </label>
            );
          })}

          {filtered.length === 0 && (
            <p className="py-6 text-center text-sm text-[var(--cf-text-muted)]">
              No active employees match your search.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[var(--cf-border)] pt-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleAssign}
            isLoading={assignMutation.isPending}
            disabled={!selectedId || selectedId === task.assignedTo?._id}
          >
            Reassign
          </Button>
        </div>
      </div>
    </Modal>
  );
}
