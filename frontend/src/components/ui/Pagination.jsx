import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.total === 0) {
    return null;
  }

  const { page, limit, total, totalPages } = pagination;
  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  if (totalPages <= 1) {
    return (
      <div className="border-t border-[var(--cf-border)] px-4 py-3 text-xs text-[var(--cf-text-muted)]">
        Showing {start}–{end} of {total}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--cf-border)] px-4 py-3 sm:flex-row">
      <p className="text-xs text-[var(--cf-text-muted)]">
        Showing <span className="font-medium text-[var(--cf-text)]">{start}–{end}</span> of{" "}
        <span className="font-medium text-[var(--cf-text)]">{total}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cf-border)] text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-2 text-xs font-medium text-[var(--cf-text)]">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cf-border)] text-[var(--cf-text-secondary)] hover:bg-[var(--cf-surface-muted)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
