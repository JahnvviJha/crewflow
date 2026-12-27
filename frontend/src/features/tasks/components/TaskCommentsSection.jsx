import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { MessageSquare, Send, Trash2 } from "lucide-react";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import ErrorState from "../../../components/ui/ErrorState";
import { useToast } from "../../../hooks/useToast";
import { formatDateTime, getErrorMessage } from "../../../utils/formatters";
import { ROLES } from "../../../utils/constants";
import { useTaskComments, useTaskMutations } from "../hooks/useTasks";

export default function TaskCommentsSection({ taskId, onAccessRevoked }) {
  const user = useSelector((state) => state.auth.user);
  const isAdmin = user?.role === ROLES.ADMIN;
  const isDemo = Boolean(user?.isDemo);
  const { showToast } = useToast();

  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const [commentError, setCommentError] = useState("");

  const commentsQuery = useTaskComments(taskId, page, 20);
  const { createCommentMutation, deleteCommentMutation } = useTaskMutations();

  const status = commentsQuery.error?.response?.status;
  useEffect(() => {
    if (status === 403 || status === 404) {
      onAccessRevoked?.(commentsQuery.error);
    }
  }, [status, commentsQuery.error, onAccessRevoked]);

  if (status === 403 || status === 404) {
    return null;
  }

  const comments = commentsQuery.data?.comments || [];
  const pagination = commentsQuery.data?.pagination;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isDemo) {
      showToast("info", "Read-only demo mode — posting comments is disabled.");
      return;
    }
    setCommentError("");
    const trimmed = body.trim();
    if (!trimmed) {
      setCommentError("Write a comment before posting.");
      return;
    }
    if (trimmed.length > 1000) {
      setCommentError("Comment must be at most 1000 characters.");
      return;
    }

    try {
      await createCommentMutation.mutateAsync({ taskId, body: trimmed });
      setBody("");
      showToast("success", "Comment posted");
    } catch (error) {
      const code = error?.response?.status;
      if (code === 403 || code === 404) {
        onAccessRevoked?.(error);
        return;
      }
      setCommentError(getErrorMessage(error));
    }
  };

  const handleDelete = async (commentId) => {
    if (isDemo) {
      showToast("info", "Read-only demo mode — deleting comments is disabled.");
      return;
    }
    try {
      await deleteCommentMutation.mutateAsync({ commentId, taskId });
      showToast("success", "Comment deleted");
    } catch (error) {
      const code = error?.response?.status;
      if (code === 403 || code === 404) {
        onAccessRevoked?.(error);
        return;
      }
      showToast("error", getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="space-y-2">
        <label htmlFor="task-comment-input" className="sr-only">
          Add a comment
        </label>
        <textarea
          id="task-comment-input"
          rows={2}
          maxLength={1000}
          disabled={isDemo}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (commentError) setCommentError("");
          }}
          placeholder={
            isDemo
              ? "Posting comments is disabled in read-only demo mode."
              : "Add a comment for this task..."
          }
          className="w-full resize-y rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-sm text-[var(--cf-text)] placeholder:text-[var(--cf-text-muted)] outline-none focus:border-[var(--cf-primary)] disabled:cursor-not-allowed disabled:opacity-60"
        />
        {commentError && (
          <p role="alert" className="text-xs text-[var(--cf-danger)]">
            {commentError}
          </p>
        )}
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--cf-text-muted)]">
            {isDemo ? "Read-only demo mode" : `${body.length}/1000`}
          </span>
          <Button
            type="submit"
            size="sm"
            disabled={isDemo}
            title={isDemo ? "Disabled in read-only demo mode" : undefined}
            isLoading={createCommentMutation.isPending}
          >
            <Send className="h-3.5 w-3.5" />
            Post comment
          </Button>
        </div>
      </form>

      {commentsQuery.isPending ? (
        <LoadingSpinner label="Loading comments..." />
      ) : commentsQuery.isError ? (
        <ErrorState
          message={getErrorMessage(commentsQuery.error)}
          onRetry={commentsQuery.refetch}
        />
      ) : comments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--cf-border)] py-8 text-center">
          <MessageSquare className="mb-2 h-5 w-5 text-[var(--cf-text-muted)]" />
          <p className="text-sm text-[var(--cf-text-muted)]">
            No comments yet. Start the discussion above.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {comments.map((comment) => {
            const canDelete =
              isAdmin || comment.author?._id === user?._id;
            return (
              <li
                key={comment._id}
                className="rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface-muted)] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      name={comment.author?.name || "?"}
                      src={comment.author?.avatar}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--cf-text)]">
                        {comment.author?.name || "Unknown user"}
                      </p>
                      <p className="text-[11px] text-[var(--cf-text-muted)]">
                        {formatDateTime(comment.createdAt)}
                      </p>
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      title={isDemo ? "Disabled in read-only demo mode" : "Delete comment"}
                      aria-label="Delete comment"
                      disabled={isDemo || deleteCommentMutation.isPending}
                      onClick={() => handleDelete(comment._id)}
                      className="rounded p-1 text-[var(--cf-text-muted)] hover:bg-[var(--cf-danger-soft)] hover:text-[var(--cf-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cf-primary)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--cf-text-secondary)]">
                  {comment.body}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-[var(--cf-text-muted)]">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
            comments)
          </span>
          <div className="flex gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
