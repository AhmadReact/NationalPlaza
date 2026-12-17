"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { selectAuthUser } from "@/app/admin/login/store/authSlice";
import {
  useGetTaskAssigneesQuery,
  useGetTasksQuery,
  useGetTaskSummaryQuery,
  useMoveTaskMutation,
  type Task,
  type TaskListParams,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from "@/app/admin/(panel)/tasks/store/taskAPI";
import {
  TaskDrawer,
  type DrawerState,
} from "@/app/admin/(panel)/tasks/task-drawer";
import { TaskBoard } from "@/app/admin/(panel)/tasks/task-board";
import { TaskList } from "@/app/admin/(panel)/tasks/task-list";
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  STATUS_STYLE,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  TYPE_LABEL,
  userName,
} from "@/app/admin/(panel)/tasks/task-meta";
import { AdminForbidden } from "@/components/admin/forbidden";
import { AdminPageHeader, AdminPrimaryButton } from "@/components/admin/ui";
import { getFetchErrorMessage } from "@/lib/api/errorMessage";
import { useAppSelector } from "@/lib/store/hooks";

type View = "board" | "list";

// The board needs every task at once, so it asks for the API maximum.
const TASK_FETCH_LIMIT = 500;

const selectClass =
  "rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-brand-950 outline-none focus:border-brand-600";

function ViewToggle({
  view,
  onChange,
}: {
  view: View;
  onChange: (view: View) => void;
}) {
  const options: Array<{ id: View; label: string }> = [
    { id: "board", label: "Board" },
    { id: "list", label: "List" },
  ];
  return (
    <div
      role="group"
      aria-label="View"
      className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={view === option.id}
          onClick={() => onChange(option.id)}
          className={`rounded-[10px] px-3.5 py-2 text-sm font-semibold transition-colors ${
            view === option.id
              ? "bg-brand-900 text-white"
              : "text-slate-600 hover:bg-brand-50"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function AdminTasksPage() {
  const currentUser = useAppSelector(selectAuthUser);
  const isAdmin = currentUser?.role?.toUpperCase() === "ADMIN";

  const [view, setView] = useState<View>("board");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "">("");
  const [typeFilter, setTypeFilter] = useState<TaskType | "">("");
  const [drawer, setDrawer] = useState<DrawerState | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  const queryArgs = useMemo<TaskListParams>(
    () => ({
      limit: TASK_FETCH_LIMIT,
      sortBy: "position",
      sortOrder: "asc",
      search: search || undefined,
      assigneeId: assigneeFilter || undefined,
      priority: priorityFilter || undefined,
      type: typeFilter || undefined,
    }),
    [search, assigneeFilter, priorityFilter, typeFilter],
  );

  const { data, isLoading, isFetching, isError, error, refetch } =
    useGetTasksQuery(queryArgs);
  const { data: summaryData } = useGetTaskSummaryQuery();
  const { data: assigneesData } = useGetTaskAssigneesQuery();
  const [moveTask, { isLoading: isMoving, originalArgs: movingArgs }] =
    useMoveTaskMutation();

  const tasks = useMemo(() => data?.data ?? [], [data]);
  const total = data?.meta?.total ?? tasks.length;
  const summary = summaryData?.data;
  const assignees = useMemo(() => assigneesData?.data ?? [], [assigneesData]);
  const hasFilters = Boolean(
    search || assigneeFilter || priorityFilter || typeFilter,
  );

  const errorStatus =
    isError && error && typeof error === "object" && "status" in error
      ? (error as { status?: number | string }).status
      : undefined;

  const closeDrawer = useCallback(() => setDrawer(null), []);

  const handleMove = useCallback(
    (move: { id: string; status: TaskStatus; position?: number }) => {
      // Failures are toasted by the shared base query; the cache patch is
      // rolled back in the mutation's onQueryStarted.
      void moveTask({ ...move, queryArgs });
    },
    [moveTask, queryArgs],
  );

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setAssigneeFilter("");
    setPriorityFilter("");
    setTypeFilter("");
  }

  if (errorStatus === 403) {
    return <AdminForbidden permission="TASKS" />;
  }

  return (
    <>
      <AdminPageHeader
        title="Tasks"
        description="Plan work, assign it to your team and track progress from to-do to done."
        action={
          <AdminPrimaryButton
            onClick={() => setDrawer({ mode: "create", status: "TODO" })}
          >
            Create task
          </AdminPrimaryButton>
        }
      />

      {summary ? (
        <section
          aria-label="Progress summary"
          className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-brand-950/5 sm:p-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Overall progress
              </p>
              <p className="font-display text-2xl font-extrabold text-brand-950">
                {summary.completionRate}%
                <span className="ml-2 text-sm font-medium text-slate-500">
                  {summary.byStatus.DONE} of {summary.total} done
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span
                className={`rounded-full px-2.5 py-1 ${
                  summary.overdue > 0
                    ? "bg-red-50 text-red-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {summary.overdue} overdue
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
                {summary.unassigned} unassigned
              </span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={summary.completionRate}
            aria-label="Tasks completed"
            className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100"
          >
            {summary.total > 0
              ? TASK_STATUSES.map((status) => {
                  const count = summary.byStatus[status];
                  if (!count) return null;
                  return (
                    <div
                      key={status}
                      className={STATUS_STYLE[status].bar}
                      style={{ width: `${(count / summary.total) * 100}%` }}
                      title={`${STATUS_LABEL[status]}: ${count}`}
                    />
                  );
                })
              : null}
          </div>

          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
            {TASK_STATUSES.map((status) => (
              <li key={status} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${STATUS_STYLE[status].dot}`}
                />
                {STATUS_LABEL[status]}{" "}
                <span className="font-semibold text-brand-950">
                  {summary.byStatus[status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search title, label or key…"
            aria-label="Search tasks"
            className="w-full rounded-xl border-2 border-brand-900/10 bg-white px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-slate-400 focus:border-brand-600 sm:w-64"
          />
          <select
            value={assigneeFilter}
            onChange={(event) => setAssigneeFilter(event.target.value)}
            aria-label="Filter by assignee"
            className={selectClass}
          >
            <option value="">All assignees</option>
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
            {assignees.map((user) => (
              <option key={user.id} value={user.id}>
                {userName(user)}
              </option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(event) =>
              setPriorityFilter(event.target.value as TaskPriority | "")
            }
            aria-label="Filter by priority"
            className={selectClass}
          >
            <option value="">All priorities</option>
            {TASK_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABEL[priority]}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(event.target.value as TaskType | "")
            }
            aria-label="Filter by type"
            className={selectClass}
          >
            <option value="">All types</option>
            {TASK_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABEL[type]}
              </option>
            ))}
          </select>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="px-2 text-sm font-semibold text-brand-800 hover:underline"
            >
              Clear filters
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-950 transition-colors hover:bg-brand-50 disabled:opacity-60"
          >
            {isFetching ? "Refreshing…" : "Refresh"}
          </button>
          <ViewToggle view={view} onChange={setView} />
        </div>
      </div>

      {isLoading ? (
        <p className="py-16 text-center text-sm text-slate-500">
          Loading tasks…
        </p>
      ) : null}

      {!isLoading && isError ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-6 text-center">
          <p className="text-sm font-medium text-red-700">
            {getFetchErrorMessage(
              error as {
                status?: number | string;
                data?: unknown;
                error?: string;
              },
              "Failed to load tasks.",
            )}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 text-sm font-semibold text-brand-800 hover:underline"
          >
            Try again
          </button>
        </div>
      ) : null}

      {!isLoading && !isError ? (
        <>
          {total > tasks.length ? (
            <p
              role="status"
              className="mb-3 rounded-xl border border-gold-200 bg-gold-50 px-4 py-2.5 text-sm text-gold-800"
            >
              Showing the first {tasks.length} of {total} tasks. Use the filters
              to narrow things down.
            </p>
          ) : null}

          {tasks.length === 0 && view === "list" ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
              <p className="text-sm text-slate-500">
                {hasFilters
                  ? "No tasks match your filters."
                  : "No tasks yet. Create the first one to get started."}
              </p>
            </div>
          ) : null}

          {view === "board" ? (
            <TaskBoard
              tasks={tasks}
              onOpen={(task: Task) =>
                setDrawer({ mode: "edit", taskId: task.id })
              }
              onCreate={(status) => setDrawer({ mode: "create", status })}
              onMove={handleMove}
            />
          ) : null}

          {view === "list" && tasks.length > 0 ? (
            <TaskList
              tasks={tasks}
              onOpen={(task) => setDrawer({ mode: "edit", taskId: task.id })}
              onStatusChange={(task, status) => {
                if (status !== task.status) handleMove({ id: task.id, status });
              }}
              isUpdatingId={isMoving ? (movingArgs?.id ?? null) : null}
            />
          ) : null}
        </>
      ) : null}

      {drawer ? (
        <TaskDrawer
          // Re-mount per task so form state never leaks between tasks.
          key={drawer.mode === "edit" ? drawer.taskId : `create-${drawer.status}`}
          state={drawer}
          assignees={assignees}
          currentUserId={currentUser?.id}
          isAdmin={isAdmin}
          onClose={closeDrawer}
        />
      ) : null}
    </>
  );
}
