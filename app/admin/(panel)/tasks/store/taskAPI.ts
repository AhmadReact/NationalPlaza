import { createApi } from "@reduxjs/toolkit/query/react";
import { baseQueryWithInterceptor } from "@/lib/store/baseQuery";
import type {
  ApiListResponse,
  ApiMutationResponse,
} from "@/app/admin/(panel)/users/store/userAPI";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TaskType = "TASK" | "BUG" | "STORY" | "IMPROVEMENT";

export type TaskActivityType =
  | "CREATED"
  | "STATUS_CHANGED"
  | "ASSIGNEE_CHANGED"
  | "PRIORITY_CHANGED"
  | "TYPE_CHANGED"
  | "TITLE_CHANGED"
  | "DESCRIPTION_CHANGED"
  | "DUE_DATE_CHANGED"
  | "LABELS_CHANGED";

export type TaskUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatar: string | null;
};

export type Task = {
  id: string;
  number: number;
  /** Human readable key, e.g. TSK-12 */
  key: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  type: TaskType;
  labels: string[];
  /** ISO timestamp (date-only values are stored at UTC midnight) */
  dueDate: string | null;
  position: number;
  assignee: TaskUser | null;
  reporter: TaskUser;
  commentCount: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TaskComment = {
  id: string;
  taskId: string;
  body: string;
  author: TaskUser;
  createdAt: string;
  updatedAt: string;
};

export type TaskActivity = {
  id: string;
  type: TaskActivityType;
  fromValue: string | null;
  toValue: string | null;
  actor: TaskUser;
  createdAt: string;
};

export type TaskDetail = Task & {
  comments: TaskComment[];
  activities: TaskActivity[];
};

export type TaskSummary = {
  total: number;
  byStatus: Record<TaskStatus, number>;
  overdue: number;
  unassigned: number;
  completionRate: number;
};

export type TaskListParams = {
  page?: number;
  limit?: number;
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  type?: TaskType;
  /** User id, "me" or "unassigned" */
  assigneeId?: string;
  sortBy?: "position" | "updatedAt" | "createdAt" | "dueDate" | "priority";
  sortOrder?: "asc" | "desc";
};

export type CreateTaskInput = {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  type?: TaskType;
  assigneeId?: string;
  dueDate?: string;
  labels?: string[];
};

export type UpdateTaskInput = {
  id: string;
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  type?: TaskType;
  assigneeId?: string | null;
  dueDate?: string | null;
  labels?: string[];
};

export type MoveTaskInput = {
  id: string;
  status: TaskStatus;
  position?: number;
  /** Board query args, so the cache can be patched optimistically. */
  queryArgs?: TaskListParams;
};

function toQueryString(params: TaskListParams): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    searchParams.set(key, String(value));
  });
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

export const taskApi = createApi({
  reducerPath: "taskApi",
  baseQuery: baseQueryWithInterceptor,
  tagTypes: ["Task", "TaskSummary", "TaskAssignees"],
  endpoints: (builder) => ({
    getTasks: builder.query<ApiListResponse<Task>, TaskListParams | void>({
      query: (params) => ({
        url: `/tasks${toQueryString(params ?? {})}`,
        method: "GET",
      }),
      providesTags: (result) =>
        result?.data?.length
          ? [
              ...result.data.map(({ id }) => ({ type: "Task" as const, id })),
              { type: "Task", id: "LIST" },
            ]
          : [{ type: "Task", id: "LIST" }],
    }),
    getTaskSummary: builder.query<ApiMutationResponse<TaskSummary>, void>({
      query: () => ({ url: "/tasks/summary", method: "GET" }),
      providesTags: ["TaskSummary"],
    }),
    getTaskAssignees: builder.query<ApiMutationResponse<TaskUser[]>, void>({
      query: () => ({ url: "/tasks/assignees", method: "GET" }),
      providesTags: ["TaskAssignees"],
    }),
    getTaskById: builder.query<ApiMutationResponse<TaskDetail>, string>({
      query: (id) => ({
        url: `/tasks/${encodeURIComponent(id)}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "Task", id: `DETAIL-${id}` }],
    }),
    createTask: builder.mutation<ApiMutationResponse<Task>, CreateTaskInput>({
      query: (body) => ({ url: "/tasks", method: "POST", body }),
      invalidatesTags: [{ type: "Task", id: "LIST" }, "TaskSummary"],
    }),
    updateTask: builder.mutation<ApiMutationResponse<Task>, UpdateTaskInput>({
      query: ({ id, ...body }) => ({
        url: `/tasks/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Task", id },
        { type: "Task", id: `DETAIL-${id}` },
        { type: "Task", id: "LIST" },
        "TaskSummary",
      ],
    }),
    moveTask: builder.mutation<ApiMutationResponse<Task>, MoveTaskInput>({
      query: ({ id, status, position }) => ({
        url: `/tasks/${encodeURIComponent(id)}/move`,
        method: "PATCH",
        body: { status, position },
      }),
      async onQueryStarted(
        { id, status, position, queryArgs },
        { dispatch, queryFulfilled },
      ) {
        // Optimistically reflect the drop so the card does not snap back.
        const patch = dispatch(
          taskApi.util.updateQueryData("getTasks", queryArgs, (draft) => {
            const task = draft.data.find((item) => item.id === id);
            if (!task) return;
            task.status = status;
            if (position !== undefined) task.position = position;
          }),
        );
        try {
          const { data } = await queryFulfilled;
          // Reconcile with the authoritative row (completedAt, final position).
          dispatch(
            taskApi.util.updateQueryData("getTasks", queryArgs, (draft) => {
              const index = draft.data.findIndex((item) => item.id === id);
              if (index >= 0) draft.data[index] = data.data;
            }),
          );
        } catch {
          patch.undo();
        }
      },
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Task", id: `DETAIL-${id}` },
        "TaskSummary",
      ],
    }),
    deleteTask: builder.mutation<ApiMutationResponse<null>, string>({
      query: (id) => ({
        url: `/tasks/${encodeURIComponent(id)}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "Task", id: "LIST" }, "TaskSummary"],
    }),
    addTaskComment: builder.mutation<
      ApiMutationResponse<TaskComment>,
      { taskId: string; body: string }
    >({
      query: ({ taskId, body }) => ({
        url: `/tasks/${encodeURIComponent(taskId)}/comments`,
        method: "POST",
        body: { body },
      }),
      invalidatesTags: (_result, _error, { taskId }) => [
        { type: "Task", id: `DETAIL-${taskId}` },
        { type: "Task", id: taskId },
      ],
    }),
    updateTaskComment: builder.mutation<
      ApiMutationResponse<TaskComment>,
      { taskId: string; commentId: string; body: string }
    >({
      query: ({ taskId, commentId, body }) => ({
        url: `/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
        method: "PATCH",
        body: { body },
      }),
      invalidatesTags: (_result, _error, { taskId }) => [
        { type: "Task", id: `DETAIL-${taskId}` },
      ],
    }),
    deleteTaskComment: builder.mutation<
      ApiMutationResponse<null>,
      { taskId: string; commentId: string }
    >({
      query: ({ taskId, commentId }) => ({
        url: `/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, { taskId }) => [
        { type: "Task", id: `DETAIL-${taskId}` },
        { type: "Task", id: taskId },
      ],
    }),
  }),
});

export const {
  useGetTasksQuery,
  useGetTaskSummaryQuery,
  useGetTaskAssigneesQuery,
  useGetTaskByIdQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useMoveTaskMutation,
  useDeleteTaskMutation,
  useAddTaskCommentMutation,
  useUpdateTaskCommentMutation,
  useDeleteTaskCommentMutation,
} = taskApi;
