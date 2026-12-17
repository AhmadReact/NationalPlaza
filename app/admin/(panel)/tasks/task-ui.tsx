import type {
  TaskPriority,
  TaskStatus,
  TaskType,
  TaskUser,
} from "@/app/admin/(panel)/tasks/store/taskAPI";
import {
  PRIORITY_LABEL,
  PRIORITY_STYLE,
  STATUS_LABEL,
  STATUS_STYLE,
  TYPE_LABEL,
  TYPE_STYLE,
  userInitials,
  userName,
} from "@/app/admin/(panel)/tasks/task-meta";

export function UserAvatar({
  user,
  size = "md",
}: {
  user: TaskUser | null | undefined;
  size?: "sm" | "md";
}) {
  const dimension = size === "sm" ? "h-6 w-6 text-[10px]" : "h-8 w-8 text-xs";

  if (!user) {
    return (
      <span
        title="Unassigned"
        className={`inline-grid shrink-0 place-items-center rounded-full border border-dashed border-slate-300 text-slate-400 ${dimension}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
        </svg>
      </span>
    );
  }

  if (user.avatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote avatar URL of arbitrary origin
      <img
        src={user.avatar}
        alt=""
        title={userName(user)}
        className={`inline-block shrink-0 rounded-full object-cover ${dimension}`}
      />
    );
  }

  return (
    <span
      title={userName(user)}
      className={`inline-grid shrink-0 place-items-center rounded-full bg-brand-900 font-semibold text-white ${dimension}`}
    >
      {userInitials(user)}
    </span>
  );
}

export function PriorityIcon({
  priority,
  withLabel = false,
}: {
  priority: TaskPriority;
  withLabel?: boolean;
}) {
  // Chevrons stacked like Jira: critical = double up, low = down.
  const paths: Record<TaskPriority, string[]> = {
    CRITICAL: ["m6 11 6-6 6 6", "m6 18 6-6 6 6"],
    HIGH: ["m6 15 6-6 6 6"],
    MEDIUM: ["M5 9h14", "M5 15h14"],
    LOW: ["m6 9 6 6 6-6"],
  };

  return (
    <span
      className={`inline-flex items-center gap-1 ${PRIORITY_STYLE[priority]}`}
      title={`${PRIORITY_LABEL[priority]} priority`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {paths[priority].map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      {withLabel ? (
        <span className="text-xs font-semibold text-slate-700">
          {PRIORITY_LABEL[priority]}
        </span>
      ) : (
        <span className="sr-only">{PRIORITY_LABEL[priority]} priority</span>
      )}
    </span>
  );
}

export function TypeIcon({
  type,
  withLabel = false,
}: {
  type: TaskType;
  withLabel?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5" title={TYPE_LABEL[type]}>
      <span
        className={`grid h-4 w-4 place-items-center rounded-[4px] ${TYPE_STYLE[type]}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3 w-3 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          {type === "TASK" ? <path d="m5 12 5 5 9-10" /> : null}
          {type === "STORY" ? <path d="M7 4h10v16l-5-4-5 4z" /> : null}
          {type === "BUG" ? <circle cx="12" cy="12" r="4" /> : null}
          {type === "IMPROVEMENT" ? <path d="M12 19V5M6 11l6-6 6 6" /> : null}
        </svg>
      </span>
      {withLabel ? (
        <span className="text-xs font-semibold text-slate-700">
          {TYPE_LABEL[type]}
        </span>
      ) : (
        <span className="sr-only">{TYPE_LABEL[type]}</span>
      )}
    </span>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status].pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[status].dot}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function LabelChip({ label }: { label: string }) {
  return (
    <span className="inline-flex max-w-[8rem] truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
      {label}
    </span>
  );
}
