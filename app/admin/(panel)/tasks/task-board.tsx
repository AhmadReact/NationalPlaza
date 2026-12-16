"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type {
  Task,
  TaskStatus,
} from "@/app/admin/(panel)/tasks/store/taskAPI";
import {
  STATUS_LABEL,
  STATUS_STYLE,
  TASK_STATUSES,
  formatDueDate,
  isOverdue,
} from "@/app/admin/(panel)/tasks/task-meta";
import {
  LabelChip,
  PriorityIcon,
  TypeIcon,
  UserAvatar,
} from "@/app/admin/(panel)/tasks/task-ui";

type Columns = Record<TaskStatus, string[]>;

const POSITION_STEP = 1024;

function buildColumns(tasks: Task[]): Columns {
  const columns: Columns = {
    TODO: [],
    IN_PROGRESS: [],
    IN_REVIEW: [],
    DONE: [],
  };
  const sorted = [...tasks].sort(
    (a, b) =>
      a.position - b.position ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  for (const task of sorted) columns[task.status].push(task.id);
  return columns;
}

function isColumnId(columns: Columns, id: string): id is TaskStatus {
  return id in columns;
}

function findContainer(columns: Columns, id: string): TaskStatus | null {
  if (isColumnId(columns, id)) return id;
  return (
    TASK_STATUSES.find((status) => columns[status].includes(id)) ?? null
  );
}

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

function TaskCardBody({ task }: { task: Task }) {
  const overdue = isOverdue(task);
  const visibleLabels = task.labels.slice(0, 2);
  const hiddenLabels = task.labels.length - visibleLabels.length;

  return (
    <>
      <p className="line-clamp-3 text-sm font-medium leading-snug text-brand-950">
        {task.title}
      </p>

      {task.labels.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {visibleLabels.map((label) => (
            <LabelChip key={label} label={label} />
          ))}
          {hiddenLabels > 0 ? (
            <span className="text-[11px] font-medium text-slate-400">
              +{hiddenLabels}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TypeIcon type={task.type} />
          <span className="truncate text-xs font-semibold text-slate-500">
            {task.key}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {task.dueDate ? (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                overdue
                  ? "bg-red-50 text-red-700"
                  : "bg-slate-100 text-slate-600"
              }`}
              title={overdue ? "Overdue" : "Due date"}
            >
              {formatDueDate(task.dueDate)}
            </span>
          ) : null}
          {task.commentCount > 0 ? (
            <span
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-500"
              title={`${task.commentCount} comment${task.commentCount === 1 ? "" : "s"}`}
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
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              {task.commentCount}
            </span>
          ) : null}
          <PriorityIcon priority={task.priority} />
          <UserAvatar user={task.assignee} size="sm" />
        </div>
      </div>
    </>
  );
}

function SortableTaskCard({
  task,
  onOpen,
}: {
  task: Task;
  onOpen: (task: Task) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(task)}
      onKeyDown={(event) => {
        listeners?.onKeyDown?.(event);
        if (event.key === "Enter" && !isDragging) {
          event.preventDefault();
          onOpen(task);
        }
      }}
      aria-label={`${task.key}: ${task.title}. Press Enter to open, Space to pick up and move.`}
      className={`cursor-grab touch-manipulation rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm shadow-brand-950/5 outline-none transition-shadow hover:border-brand-200 hover:shadow-md focus-visible:ring-2 focus-visible:ring-brand-500 active:cursor-grabbing ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <TaskCardBody task={task} />
    </div>
  );
}

function BoardColumn({
  status,
  ids,
  tasksById,
  onOpen,
  onCreate,
}: {
  status: TaskStatus;
  ids: string[];
  tasksById: Map<string, Task>;
  onOpen: (task: Task) => void;
  onCreate: (status: TaskStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const style = STATUS_STYLE[status];

  return (
    <section
      aria-label={`${STATUS_LABEL[status]} column`}
      className={`flex min-w-[17rem] flex-1 flex-col rounded-2xl border border-slate-200/80 ${style.column}`}
    >
      <header className="flex items-center justify-between gap-2 px-3 py-3">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {STATUS_LABEL[status]}
          </h2>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-500">
            {ids.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onCreate(status)}
          aria-label={`Add task to ${STATUS_LABEL[status]}`}
          className="grid h-7 w-7 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-brand-900"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </header>

      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`mx-2 mb-2 flex min-h-28 flex-1 flex-col gap-2 rounded-xl p-1 transition-colors ${
            isOver ? "bg-brand-100/60" : ""
          }`}
        >
          {ids.map((id) => {
            const task = tasksById.get(id);
            return task ? (
              <SortableTaskCard key={id} task={task} onOpen={onOpen} />
            ) : null;
          })}
          {ids.length === 0 ? (
            <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-slate-300/80 px-3 py-6 text-center text-xs text-slate-400">
              Drop tasks here
            </p>
          ) : null}
        </div>
      </SortableContext>
    </section>
  );
}

export function TaskBoard({
  tasks,
  onOpen,
  onCreate,
  onMove,
}: {
  tasks: Task[];
  onOpen: (task: Task) => void;
  onCreate: (status: TaskStatus) => void;
  onMove: (move: { id: string; status: TaskStatus; position: number }) => void;
}) {
  const tasksById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );
  const serverColumns = useMemo(() => buildColumns(tasks), [tasks]);

  // While dragging we work on a local copy so cards can hop between columns
  // before the drop is persisted.
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = dragColumns ?? serverColumns;
  const activeTask = activeId ? (tasksById.get(activeId) ?? null) : null;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: {
        start: ["Space"],
        cancel: ["Escape"],
        end: ["Space"],
      },
    }),
  );

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
    setDragColumns(serverColumns);
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeKey = String(active.id);
    const overKey = String(over.id);

    setDragColumns((prev) => {
      if (!prev) return prev;
      const from = findContainer(prev, activeKey);
      const to = findContainer(prev, overKey);
      if (!from || !to || from === to) return prev;

      const overItems = prev[to];
      let index: number;
      if (isColumnId(prev, overKey)) {
        index = overItems.length;
      } else {
        const overIndex = overItems.indexOf(overKey);
        const activeRect = active.rect.current.translated;
        const below =
          activeRect !== null &&
          activeRect.top > over.rect.top + over.rect.height / 2;
        index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : overItems.length;
      }

      return {
        ...prev,
        [from]: prev[from].filter((id) => id !== activeKey),
        [to]: [...overItems.slice(0, index), activeKey, ...overItems.slice(index)],
      };
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const working = dragColumns;
    setActiveId(null);
    setDragColumns(null);
    if (!working || !over) return;

    const activeKey = String(active.id);
    const overKey = String(over.id);
    const from = findContainer(working, activeKey);
    const to = findContainer(working, overKey);
    if (!from || !to) return;

    let finalItems = working[to];
    if (from === to) {
      const oldIndex = working[from].indexOf(activeKey);
      const newIndex = isColumnId(working, overKey)
        ? working[to].length - 1
        : working[to].indexOf(overKey);
      if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
        finalItems = arrayMove(working[to], oldIndex, newIndex);
      }
    }

    // Dropped back where it started: nothing to persist.
    if (sameOrder(finalItems, serverColumns[to]) && tasksById.get(activeKey)?.status === to) {
      return;
    }

    const index = finalItems.indexOf(activeKey);
    const before = tasksById.get(finalItems[index - 1] ?? "")?.position;
    const after = tasksById.get(finalItems[index + 1] ?? "")?.position;

    let position: number;
    if (before !== undefined && after !== undefined) {
      position = (before + after) / 2;
    } else if (before !== undefined) {
      position = before + POSITION_STEP;
    } else if (after !== undefined) {
      position = after - POSITION_STEP;
    } else {
      position = POSITION_STEP;
    }

    onMove({ id: activeKey, status: to, position });
  }

  function handleDragCancel() {
    setActiveId(null);
    setDragColumns(null);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex items-stretch gap-4 overflow-x-auto pb-3">
        {TASK_STATUSES.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            ids={columns[status]}
            tasksById={tasksById}
            onOpen={onOpen}
            onCreate={onCreate}
          />
        ))}
      </div>
      <DragOverlay>
        {activeTask ? (
          <div className="rotate-1 cursor-grabbing rounded-xl border border-brand-300 bg-white p-3 shadow-xl">
            <TaskCardBody task={activeTask} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
