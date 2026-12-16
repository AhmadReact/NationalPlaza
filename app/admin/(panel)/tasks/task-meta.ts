import type {
  Task,
  TaskActivity,
  TaskPriority,
  TaskStatus,
  TaskType,
  TaskUser,
} from "@/app/admin/(panel)/tasks/store/taskAPI";

export const TASK_STATUSES: TaskStatus[] = [
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
];

export const TASK_PRIORITIES: TaskPriority[] = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
];

export const TASK_TYPES: TaskType[] = ["TASK", "STORY", "BUG", "IMPROVEMENT"];

export const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  DONE: "Done",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export const TYPE_LABEL: Record<TaskType, string> = {
  TASK: "Task",
  STORY: "Story",
  BUG: "Bug",
  IMPROVEMENT: "Improvement",
};

/** Tailwind classes per status: dot, bar segment, column tint. */
export const STATUS_STYLE: Record<
  TaskStatus,
  { dot: string; bar: string; column: string; pill: string }
> = {
  TODO: {
    dot: "bg-slate-400",
    bar: "bg-slate-300",
    column: "bg-slate-100/70",
    pill: "bg-slate-100 text-slate-700",
  },
  IN_PROGRESS: {
    dot: "bg-brand-500",
    bar: "bg-brand-500",
    column: "bg-brand-50/70",
    pill: "bg-brand-50 text-brand-800",
  },
  IN_REVIEW: {
    dot: "bg-gold-500",
    bar: "bg-gold-400",
    column: "bg-gold-50/80",
    pill: "bg-gold-100 text-gold-800",
  },
  DONE: {
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    column: "bg-emerald-50/70",
    pill: "bg-emerald-50 text-emerald-700",
  },
};

export const PRIORITY_STYLE: Record<TaskPriority, string> = {
  CRITICAL: "text-red-600",
  HIGH: "text-orange-500",
  MEDIUM: "text-brand-600",
  LOW: "text-slate-400",
};

export const TYPE_STYLE: Record<TaskType, string> = {
  TASK: "bg-brand-500",
  STORY: "bg-emerald-500",
  BUG: "bg-red-500",
  IMPROVEMENT: "bg-violet-500",
};

export function userName(user: TaskUser | null | undefined): string {
  if (!user) return "Unassigned";
  return (
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.email
  );
}

export function userInitials(user: TaskUser | null | undefined): string {
  if (!user) return "?";
  const first = user.firstName?.trim().charAt(0) ?? "";
  const last = user.lastName?.trim().charAt(0) ?? "";
  return (first + last || user.email.charAt(0)).toUpperCase();
}

/** `YYYY-MM-DD` for the user's local "today". */
export function todayISODate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Due dates are date-only values stored at UTC midnight. */
export function dueDateInputValue(dueDate: string | null): string {
  return dueDate ? dueDate.slice(0, 10) : "";
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate) return "";
  return new Date(dueDate).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function isOverdue(task: Pick<Task, "dueDate" | "status">): boolean {
  if (!task.dueDate || task.status === "DONE") return false;
  return dueDateInputValue(task.dueDate) < todayISODate();
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatRelative(value: string): string {
  const diffMs = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDateTime(value);
}

function statusText(value: string | null): string {
  return value && value in STATUS_LABEL
    ? STATUS_LABEL[value as TaskStatus]
    : (value ?? "none");
}

function priorityText(value: string | null): string {
  return value && value in PRIORITY_LABEL
    ? PRIORITY_LABEL[value as TaskPriority]
    : (value ?? "none");
}

function typeText(value: string | null): string {
  return value && value in TYPE_LABEL
    ? TYPE_LABEL[value as TaskType]
    : (value ?? "none");
}

function dateText(value: string | null): string {
  return value ? formatDueDate(value) : "none";
}

/** One-line, human readable description of a history entry. */
export function describeActivity(activity: TaskActivity): string {
  const from = activity.fromValue;
  const to = activity.toValue;
  switch (activity.type) {
    case "CREATED":
      return "created this task";
    case "STATUS_CHANGED":
      return `moved it from ${statusText(from)} to ${statusText(to)}`;
    case "ASSIGNEE_CHANGED":
      if (!to) return `unassigned ${from ?? "the assignee"}`;
      return from
        ? `reassigned it from ${from} to ${to}`
        : `assigned it to ${to}`;
    case "PRIORITY_CHANGED":
      return `changed priority from ${priorityText(from)} to ${priorityText(to)}`;
    case "TYPE_CHANGED":
      return `changed type from ${typeText(from)} to ${typeText(to)}`;
    case "TITLE_CHANGED":
      return `renamed it from "${from ?? ""}" to "${to ?? ""}"`;
    case "DESCRIPTION_CHANGED":
      return "updated the description";
    case "DUE_DATE_CHANGED":
      return `changed the due date from ${dateText(from)} to ${dateText(to)}`;
    case "LABELS_CHANGED":
      return `changed labels from ${from || "none"} to ${to || "none"}`;
    default:
      return "updated this task";
  }
}
