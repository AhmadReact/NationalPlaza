"use client";

import { useMemo, useState } from "react";
import type {
  Task,
  TaskStatus,
} from "@/app/admin/(panel)/tasks/store/taskAPI";
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  TASK_PRIORITIES,
  TASK_STATUSES,
  formatDueDate,
  formatRelative,
  isOverdue,
  userName,
} from "@/app/admin/(panel)/tasks/task-meta";
import {
  LabelChip,
  PriorityIcon,
  TypeIcon,
  UserAvatar,
} from "@/app/admin/(panel)/tasks/task-ui";

type SortKey = "key" | "status" | "priority" | "assignee" | "dueDate" | "updated";
type SortState = { key: SortKey; direction: "asc" | "desc" };

const STATUS_ORDER = Object.fromEntries(
  TASK_STATUSES.map((status, index) => [status, index]),
) as Record<TaskStatus, number>;

// TASK_PRIORITIES is ordered critical -> low, so a smaller index is more urgent.
const PRIORITY_ORDER = Object.fromEntries(
  TASK_PRIORITIES.map((priority, index) => [priority, index]),
) as Record<Task["priority"], number>;

function compare(a: Task, b: Task, key: SortKey): number {
  switch (key) {
    case "key":
      return a.number - b.number;
    case "status":
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    case "priority":
      return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    case "assignee":
      return userName(a.assignee).localeCompare(userName(b.assignee));
    case "dueDate": {
      // Tasks without a due date always sort last (handled by the caller).
      return (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
    }
    case "updated":
      return (
        new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
      );
  }
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  className = "",
}: {
  label: string;
  sortKey: SortKey;
  sort: SortState;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  return (
    <th
      scope="col"
      aria-sort={
        active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"
      }
      className={`px-4 py-3 font-semibold ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-brand-900 ${
          active ? "text-brand-900" : ""
        }`}
      >
        {label}
        <span aria-hidden className="text-[10px]">
          {active ? (sort.direction === "asc" ? "▲" : "▼") : ""}
        </span>
      </button>
    </th>
  );
}

export function TaskList({
  tasks,
  onOpen,
  onStatusChange,
  isUpdatingId,
}: {
  tasks: Task[];
  onOpen: (task: Task) => void;
  onStatusChange: (task: Task, status: TaskStatus) => void;
  isUpdatingId?: string | null;
}) {
  const [sort, setSort] = useState<SortState>({
    key: "updated",
    direction: "desc",
  });

  const sorted = useMemo(() => {
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...tasks].sort((a, b) => {
      if (sort.key === "dueDate") {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
      }
      return compare(a, b, sort.key) * factor;
    });
  }, [tasks, sort]);

  function handleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "updated" ? "desc" : "asc" },
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm shadow-brand-950/5">
      <table className="w-full min-w-[860px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/80 text-xs text-slate-500">
            <SortHeader label="Key" sortKey="key" sort={sort} onSort={handleSort} />
            <th scope="col" className="px-4 py-3 font-semibold uppercase tracking-wider">
              Summary
            </th>
            <SortHeader label="Status" sortKey="status" sort={sort} onSort={handleSort} />
            <SortHeader label="Priority" sortKey="priority" sort={sort} onSort={handleSort} />
            <SortHeader label="Assignee" sortKey="assignee" sort={sort} onSort={handleSort} />
            <SortHeader label="Due" sortKey="dueDate" sort={sort} onSort={handleSort} />
            <SortHeader label="Updated" sortKey="updated" sort={sort} onSort={handleSort} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((task) => {
            const overdue = isOverdue(task);
            return (
              <tr
                key={task.id}
                onClick={() => onOpen(task)}
                className="cursor-pointer border-b border-slate-50 last:border-0 hover:bg-brand-50/40"
              >
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="inline-flex items-center gap-2">
                    <TypeIcon type={task.type} />
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(task);
                      }}
                      className="text-xs font-semibold text-slate-600 hover:text-brand-800 hover:underline"
                    >
                      {task.key}
                    </button>
                  </span>
                </td>
                <td className="max-w-md px-4 py-3">
                  <p className="truncate font-medium text-brand-950">
                    {task.title}
                  </p>
                  {task.labels.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {task.labels.map((label) => (
                        <LabelChip key={label} label={label} />
                      ))}
                    </div>
                  ) : null}
                </td>
                <td
                  className="px-4 py-3"
                  onClick={(event) => event.stopPropagation()}
                >
                  <select
                    value={task.status}
                    disabled={isUpdatingId === task.id}
                    onChange={(event) =>
                      onStatusChange(task, event.target.value as TaskStatus)
                    }
                    aria-label={`Status of ${task.key}`}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-brand-950 outline-none focus:border-brand-600 disabled:opacity-60"
                  >
                    {TASK_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABEL[status]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <PriorityIcon priority={task.priority} />
                    {PRIORITY_LABEL[task.priority]}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <UserAvatar user={task.assignee} size="sm" />
                    {userName(task.assignee)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs">
                  {task.dueDate ? (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-semibold ${
                        overdue
                          ? "bg-red-50 text-red-700"
                          : "text-slate-600"
                      }`}
                    >
                      {formatDueDate(task.dueDate)}
                    </span>
                  ) : (
                    <span className="text-slate-300">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                  {formatRelative(task.updatedAt)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
