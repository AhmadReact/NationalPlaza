"use client";

import { useEffect, useMemo, useState } from "react";
import {
  useAddTaskCommentMutation,
  useCreateTaskMutation,
  useDeleteTaskCommentMutation,
  useDeleteTaskMutation,
  useGetTaskByIdQuery,
  useUpdateTaskCommentMutation,
  useUpdateTaskMutation,
  type TaskActivity,
  type TaskComment,
  type TaskDetail,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
  type TaskUser,
} from "@/app/admin/(panel)/tasks/store/taskAPI";
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  TYPE_LABEL,
  describeActivity,
  dueDateInputValue,
  formatDateTime,
  formatRelative,
  userName,
} from "@/app/admin/(panel)/tasks/task-meta";
import {
  StatusBadge,
  TypeIcon,
  UserAvatar,
} from "@/app/admin/(panel)/tasks/task-ui";
import { getFetchErrorMessage } from "@/lib/api/errorMessage";
import { useAppDispatch } from "@/lib/store/hooks";
import { toast } from "@/lib/store/snackbarSlice";

export type DrawerState =
  | { mode: "create"; status: TaskStatus }
  | { mode: "edit"; taskId: string };

type FormState = {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  type: TaskType;
  assigneeId: string;
  dueDate: string;
  labels: string[];
};

const MAX_LABELS = 10;
const MAX_LABEL_LENGTH = 30;

const inputClass =
  "w-full rounded-xl border-2 border-brand-900/10 bg-white px-3 py-2 text-sm text-brand-950 outline-none transition-colors placeholder:text-slate-400 focus:border-brand-600 disabled:opacity-60";
const labelClass =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500";

function rtkError(error: unknown, fallback: string): string {
  return getFetchErrorMessage(
    error as { status?: number | string; data?: unknown; error?: string },
    fallback,
  );
}

function emptyForm(status: TaskStatus): FormState {
  return {
    title: "",
    description: "",
    status,
    priority: "MEDIUM",
    type: "TASK",
    assigneeId: "",
    dueDate: "",
    labels: [],
  };
}

function formFromTask(task: TaskDetail): FormState {
  return {
    title: task.title,
    description: task.description ?? "",
    status: task.status,
    priority: task.priority,
    type: task.type,
    assigneeId: task.assignee?.id ?? "",
    dueDate: dueDateInputValue(task.dueDate),
    labels: [...task.labels],
  };
}

function sameForm(a: FormState, b: FormState): boolean {
  return (
    a.title === b.title &&
    a.description === b.description &&
    a.status === b.status &&
    a.priority === b.priority &&
    a.type === b.type &&
    a.assigneeId === b.assigneeId &&
    a.dueDate === b.dueDate &&
    a.labels.length === b.labels.length &&
    a.labels.every((label, i) => label === b.labels[i])
  );
}

function LabelsInput({
  labels,
  onChange,
  disabled,
}: {
  labels: string[];
  onChange: (labels: string[]) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");

  function commit(raw: string) {
    const next = raw.trim().slice(0, MAX_LABEL_LENGTH);
    setDraft("");
    if (!next) return;
    if (labels.length >= MAX_LABELS) return;
    if (labels.some((label) => label.toLowerCase() === next.toLowerCase())) {
      return;
    }
    onChange([...labels, next]);
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 rounded-xl border-2 border-brand-900/10 bg-white px-2 py-1.5 focus-within:border-brand-600 ${
        disabled ? "opacity-60" : ""
      }`}
    >
      {labels.map((label) => (
        <span
          key={label}
          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700"
        >
          {label}
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(labels.filter((item) => item !== label))}
            aria-label={`Remove label ${label}`}
            className="text-slate-400 hover:text-red-600"
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        disabled={disabled || labels.length >= MAX_LABELS}
        maxLength={MAX_LABEL_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            commit(draft);
          } else if (event.key === "Backspace" && !draft && labels.length) {
            onChange(labels.slice(0, -1));
          }
        }}
        onBlur={() => commit(draft)}
        placeholder={labels.length ? "" : "Add label, press Enter"}
        aria-label="Add label"
        className="min-w-24 flex-1 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-slate-400"
      />
    </div>
  );
}

function CommentItem({
  taskId,
  comment,
  canEdit,
  canDelete,
}: {
  taskId: string;
  comment: TaskComment;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const dispatch = useAppDispatch();
  const [updateComment, { isLoading: isSaving }] = useUpdateTaskCommentMutation();
  const [deleteComment, { isLoading: isDeleting }] = useDeleteTaskCommentMutation();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState(comment.body);

  const edited =
    new Date(comment.updatedAt).getTime() -
      new Date(comment.createdAt).getTime() >
    1000;

  async function save() {
    const body = draft.trim();
    if (!body || body === comment.body) {
      setEditing(false);
      return;
    }
    try {
      await updateComment({ taskId, commentId: comment.id, body }).unwrap();
      setEditing(false);
    } catch (err) {
      dispatch(toast.error(rtkError(err, "Could not update the comment.")));
    }
  }

  async function remove() {
    try {
      await deleteComment({ taskId, commentId: comment.id }).unwrap();
    } catch (err) {
      dispatch(toast.error(rtkError(err, "Could not delete the comment.")));
      setConfirming(false);
    }
  }

  return (
    <li className="flex gap-3">
      <UserAvatar user={comment.author} />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-500">
          <span className="font-semibold text-brand-950">
            {userName(comment.author)}
          </span>{" "}
          <span title={formatDateTime(comment.createdAt)}>
            · {formatRelative(comment.createdAt)}
          </span>
          {edited ? <span> · edited</span> : null}
        </p>

        {editing ? (
          <div className="mt-1.5 space-y-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={3}
              maxLength={5000}
              autoFocus
              className={inputClass}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={save}
                disabled={isSaving || !draft.trim()}
                className="rounded-lg bg-brand-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {isSaving ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraft(comment.body);
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-brand-950 hover:bg-brand-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">
            {comment.body}
          </p>
        )}

        {!editing && (canEdit || canDelete) ? (
          <div className="mt-1.5 flex items-center gap-3 text-xs font-semibold">
            {canEdit ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-slate-500 hover:text-brand-800"
              >
                Edit
              </button>
            ) : null}
            {canDelete ? (
              confirming ? (
                <span className="inline-flex items-center gap-2 text-slate-600">
                  Delete this comment?
                  <button
                    type="button"
                    onClick={remove}
                    disabled={isDeleting}
                    className="text-red-600 hover:underline disabled:opacity-60"
                  >
                    {isDeleting ? "Deleting…" : "Yes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="text-slate-500 hover:underline"
                  >
                    No
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="text-slate-500 hover:text-red-600"
                >
                  Delete
                </button>
              )
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function CommentsPanel({
  taskId,
  comments,
  currentUserId,
  isAdmin,
}: {
  taskId: string;
  comments: TaskComment[];
  currentUserId: string | undefined;
  isAdmin: boolean;
}) {
  const dispatch = useAppDispatch();
  const [addComment, { isLoading }] = useAddTaskCommentMutation();
  const [draft, setDraft] = useState("");

  async function submit() {
    const body = draft.trim();
    if (!body || isLoading) return;
    try {
      await addComment({ taskId, body }).unwrap();
      setDraft("");
    } catch (err) {
      dispatch(toast.error(rtkError(err, "Could not add the comment.")));
    }
  }

  return (
    <div className="space-y-5">
      {comments.length === 0 ? (
        <p className="text-sm text-slate-500">
          No comments yet. Start the conversation below.
        </p>
      ) : (
        <ul className="space-y-5">
          {comments.map((comment) => {
            const own = comment.author.id === currentUserId;
            return (
              <CommentItem
                key={comment.id}
                taskId={taskId}
                comment={comment}
                canEdit={own}
                canDelete={own || isAdmin}
              />
            );
          })}
        </ul>
      )}

      <div className="space-y-2">
        <label htmlFor="new-task-comment" className="sr-only">
          Add a comment
        </label>
        <textarea
          id="new-task-comment"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              void submit();
            }
          }}
          rows={3}
          maxLength={5000}
          placeholder="Add a comment… (Ctrl+Enter to send)"
          className={inputClass}
        />
        <button
          type="button"
          onClick={submit}
          disabled={isLoading || !draft.trim()}
          className="rounded-xl bg-brand-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? "Posting…" : "Comment"}
        </button>
      </div>
    </div>
  );
}

function HistoryPanel({ activities }: { activities: TaskActivity[] }) {
  if (activities.length === 0) {
    return <p className="text-sm text-slate-500">No history yet.</p>;
  }

  return (
    <ol className="space-y-4">
      {activities.map((activity) => (
        <li key={activity.id} className="flex gap-3">
          <UserAvatar user={activity.actor} size="sm" />
          <div className="min-w-0 flex-1 text-sm text-slate-700">
            <p className="break-words">
              <span className="font-semibold text-brand-950">
                {userName(activity.actor)}
              </span>{" "}
              {describeActivity(activity)}
            </p>
            <p
              className="text-xs text-slate-400"
              title={formatDateTime(activity.createdAt)}
            >
              {formatRelative(activity.createdAt)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function TaskForm({
  mode,
  task,
  initialStatus,
  assignees,
  currentUserId,
  isAdmin,
  onClose,
}: {
  mode: "create" | "edit";
  task: TaskDetail | null;
  initialStatus: TaskStatus;
  assignees: TaskUser[];
  currentUserId: string | undefined;
  isAdmin: boolean;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const initial = useMemo(
    () => (task ? formFromTask(task) : emptyForm(initialStatus)),
    [task, initialStatus],
  );
  const [form, setForm] = useState<FormState>(initial);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"comments" | "history">("comments");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [createTask, { isLoading: isCreating }] = useCreateTaskMutation();
  const [updateTask, { isLoading: isUpdating }] = useUpdateTaskMutation();
  const [deleteTask, { isLoading: isDeleting }] = useDeleteTaskMutation();
  const isSaving = isCreating || isUpdating;
  const dirty = mode === "create" ? true : !sameForm(form, initial);

  const assigneeOptions = useMemo(() => {
    const options = [...assignees];
    if (task?.assignee && !options.some((u) => u.id === task.assignee?.id)) {
      options.push(task.assignee);
    }
    return options;
  }, [assignees, task]);

  function patch<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const title = form.title.trim();
    if (!title) {
      setError("Title is required.");
      return;
    }

    try {
      if (mode === "create") {
        const result = await createTask({
          title,
          description: form.description.trim() || undefined,
          status: form.status,
          priority: form.priority,
          type: form.type,
          assigneeId: form.assigneeId || undefined,
          dueDate: form.dueDate || undefined,
          labels: form.labels,
        }).unwrap();
        dispatch(toast.success(result.message || "Task created"));
        onClose();
      } else if (task) {
        const result = await updateTask({
          id: task.id,
          title,
          description: form.description.trim() || null,
          status: form.status,
          priority: form.priority,
          type: form.type,
          assigneeId: form.assigneeId || null,
          dueDate: form.dueDate || null,
          labels: form.labels,
        }).unwrap();
        dispatch(toast.success(result.message || "Task updated"));
      }
    } catch (err) {
      setError(
        rtkError(
          err,
          mode === "create" ? "Failed to create task." : "Failed to update task.",
        ),
      );
    }
  }

  async function handleDelete() {
    if (!task) return;
    try {
      const result = await deleteTask(task.id).unwrap();
      dispatch(toast.success(result.message || "Task deleted"));
      onClose();
    } catch (err) {
      dispatch(toast.error(rtkError(err, "Failed to delete task.")));
      setConfirmDelete(false);
    }
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto">
        <form id="task-form" onSubmit={handleSubmit} className="space-y-5 p-5">
          <div>
            <label htmlFor="task-title" className={labelClass}>
              Title *
            </label>
            <input
              id="task-title"
              required
              maxLength={200}
              autoFocus={mode === "create"}
              value={form.title}
              onChange={(event) => patch("title", event.target.value)}
              placeholder="What needs to be done?"
              className={`${inputClass} text-base font-semibold`}
            />
          </div>

          <div>
            <label htmlFor="task-description" className={labelClass}>
              Description
            </label>
            <textarea
              id="task-description"
              rows={5}
              maxLength={10000}
              value={form.description}
              onChange={(event) => patch("description", event.target.value)}
              placeholder="Add more detail, links or acceptance criteria…"
              className={inputClass}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="task-status" className={labelClass}>
                Status
              </label>
              <select
                id="task-status"
                value={form.status}
                onChange={(event) =>
                  patch("status", event.target.value as TaskStatus)
                }
                className={inputClass}
              >
                {TASK_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABEL[status]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-assignee" className={labelClass}>
                Assignee
              </label>
              <select
                id="task-assignee"
                value={form.assigneeId}
                onChange={(event) => patch("assigneeId", event.target.value)}
                className={inputClass}
              >
                <option value="">Unassigned</option>
                {assigneeOptions.map((user) => (
                  <option key={user.id} value={user.id}>
                    {userName(user)}
                    {user.id === currentUserId ? " (me)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-priority" className={labelClass}>
                Priority
              </label>
              <select
                id="task-priority"
                value={form.priority}
                onChange={(event) =>
                  patch("priority", event.target.value as TaskPriority)
                }
                className={inputClass}
              >
                {TASK_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABEL[priority]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-type" className={labelClass}>
                Type
              </label>
              <select
                id="task-type"
                value={form.type}
                onChange={(event) =>
                  patch("type", event.target.value as TaskType)
                }
                className={inputClass}
              >
                {TASK_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABEL[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-due" className={labelClass}>
                Due date
              </label>
              <input
                id="task-due"
                type="date"
                value={form.dueDate}
                onChange={(event) => patch("dueDate", event.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <span className={labelClass}>Labels</span>
              <LabelsInput
                labels={form.labels}
                onChange={(labels) => patch("labels", labels)}
              />
            </div>
          </div>

          {task ? (
            <p className="text-xs text-slate-400">
              Reported by {userName(task.reporter)} ·{" "}
              {formatDateTime(task.createdAt)}
              {task.completedAt
                ? ` · Completed ${formatDateTime(task.completedAt)}`
                : ""}
            </p>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          ) : null}
        </form>

        {mode === "edit" && task ? (
          <div className="border-t border-slate-100 px-5 pb-6 pt-4">
            <div
              role="tablist"
              aria-label="Task activity"
              className="mb-4 flex gap-1 border-b border-slate-100"
            >
              {(
                [
                  ["comments", `Comments (${task.comments.length})`],
                  ["history", `History (${task.activities.length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`task-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={`task-panel-${id}`}
                  onClick={() => setTab(id)}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${
                    tab === id
                      ? "border-brand-700 text-brand-900"
                      : "border-transparent text-slate-500 hover:text-brand-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              id={`task-panel-${tab}`}
              aria-labelledby={`task-tab-${tab}`}
            >
              {tab === "comments" ? (
                <CommentsPanel
                  taskId={task.id}
                  comments={task.comments}
                  currentUserId={currentUserId}
                  isAdmin={isAdmin}
                />
              ) : (
                <HistoryPanel activities={task.activities} />
              )}
            </div>
          </div>
        ) : null}
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-3">
        {mode === "edit" ? (
          confirmDelete ? (
            <span className="flex items-center gap-2 text-sm text-slate-600">
              Delete this task?
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {isDeleting ? "Deleting…" : "Delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-brand-950 hover:bg-brand-50"
              >
                Keep
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="rounded-xl border border-red-100 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
            >
              Delete
            </button>
          )
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-brand-950 hover:bg-brand-50 disabled:opacity-60"
          >
            {mode === "edit" ? "Close" : "Cancel"}
          </button>
          <button
            type="submit"
            form="task-form"
            disabled={isSaving || !dirty}
            className="rounded-xl bg-brand-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving
              ? "Saving…"
              : mode === "create"
                ? "Create task"
                : "Save changes"}
          </button>
        </div>
      </footer>
    </>
  );
}

export function TaskDrawer({
  state,
  assignees,
  currentUserId,
  isAdmin,
  onClose,
}: {
  state: DrawerState;
  assignees: TaskUser[];
  currentUserId: string | undefined;
  isAdmin: boolean;
  onClose: () => void;
}) {
  const taskId = state.mode === "edit" ? state.taskId : null;
  const { currentData, isLoading, isError, error, refetch } =
    useGetTaskByIdQuery(taskId ?? "", { skip: !taskId });
  const task = currentData?.data ?? null;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const title =
    state.mode === "create" ? "Create task" : (task?.key ?? "Task");

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close task panel"
        className="absolute inset-0 cursor-default bg-brand-950/40"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-drawer-title"
        className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {task ? <TypeIcon type={task.type} /> : null}
            <h2
              id="task-drawer-title"
              className="truncate font-display text-lg font-bold text-brand-950"
            >
              {title}
            </h2>
            {task ? <StatusBadge status={task.status} /> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-500 hover:bg-slate-50 hover:text-brand-950"
          >
            Close
          </button>
        </header>

        {state.mode === "edit" && isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Loading task…
          </p>
        ) : null}

        {state.mode === "edit" && !isLoading && isError ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-red-700">
              {rtkError(error, "Could not load this task.")}
            </p>
            <div className="mt-3 flex justify-center gap-3 text-sm font-semibold">
              <button
                type="button"
                onClick={() => refetch()}
                className="text-brand-800 hover:underline"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-500 hover:underline"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}

        {state.mode === "create" ? (
          <TaskForm
            mode="create"
            task={null}
            initialStatus={state.status}
            assignees={assignees}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onClose={onClose}
          />
        ) : null}

        {state.mode === "edit" && task ? (
          <TaskForm
            // Reset the form whenever the server row changes (save, board move).
            key={`${task.id}:${task.updatedAt}`}
            mode="edit"
            task={task}
            initialStatus={task.status}
            assignees={assignees}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onClose={onClose}
          />
        ) : null}
      </aside>
    </div>
  );
}
