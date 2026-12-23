/** The only place that talks to the backend. Shapes follow docs/walkthroughs/API_CONTRACT.md. */
import type {
  ActiveCurriculum,
  AdminAuditList,
  AdminStats,
  AdminUser,
  AdminUserList,
  PasswordChanged,
  PlanRenamed,
  AddSectionResponse,
  AlternativesResponse,
  ApiErrorBody,
  ConflictReport,
  CourseList,
  ElectiveResponse,
  ElectivesParams,
  LoginResponse,
  OverlapDetails,
  Plan,
  PlanSummary,
  PrerequisiteReport,
  RegisterRequest,
  ReviewResult,
  SearchCoursesParams,
  ShareLink,
  ShareResult,
  SharedInboxItem,
  SharedPlan,
  Timetable,
  UploadResult,
  User,
} from "./types";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const TOKEN_KEY = "ucpert_token";

export class ApiError extends Error {
  status: number;
  body: ApiErrorBody;
  /** Seconds from the Retry-After header (429), when present. */
  retryAfter?: number;

  constructor(status: number, body: ApiErrorBody, retryAfter?: number) {
    super(body.error);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.retryAfter = retryAfter;
  }
}

// ---- token helpers --------------------------------------------------------------------------

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
}

// ---- 401 handling ---------------------------------------------------------------------------

let unauthorizedHandler: (() => void) | null = null;

/** The auth context registers a callback that sends the user to /login. */
export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

// ---- core request ---------------------------------------------------------------------------

interface RequestOptions {
  method?: "GET" | "POST" | "DELETE" | "PUT" | "PATCH";
  json?: unknown;
  formData?: FormData;
  /**
   * On 401 still drop the stored token, but do not call the `onUnauthorized` redirect. Used for
   * "who am I?" checks on page load, so a stale token never pushes someone off a public page.
   */
  silentUnauthorized?: boolean;
  /** Return the body as a Blob (file downloads) instead of parsing JSON. */
  blob?: boolean;
}

/** A request that gets no answer in this time fails instead of spinning forever. */
export const REQUEST_TIMEOUT_MS = 20000;

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", json, formData, silentUnauthorized = false, blob = false } = options;
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (formData) {
    body = formData; // the browser sets the multipart boundary itself
  } else if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new ApiError(0, { error: "The server took too long to answer. Please try again." });
    }
    throw new ApiError(0, { error: "Cannot reach the server. Is the backend running?" });
  }

  if (response.status === 204) return undefined as T;

  if (!response.ok) {
    let errorBody: ApiErrorBody;
    try {
      errorBody = (await response.json()) as ApiErrorBody;
      if (typeof errorBody?.error !== "string") throw new Error("no error text");
    } catch {
      errorBody = { error: "Something went wrong. Please try again." };
    }
    const retry = Number(response.headers.get("Retry-After"));
    const error = new ApiError(
      response.status,
      errorBody,
      Number.isFinite(retry) && retry > 0 ? retry : undefined,
    );
    if (response.status === 401 && path !== "/auth/login") {
      clearToken();
      if (!silentUnauthorized) unauthorizedHandler?.();
    }
    throw error;
  }

  if (blob) return (await response.blob()) as T;
  return (await response.json()) as T;
}

// ---- helpers for callers ----------------------------------------------------------------------

/** True for the 409 "section overlaps" error whose `details` is `{conflicts, alternatives}`. */
export function isOverlapError(e: unknown): e is ApiError & { body: { details: OverlapDetails } } {
  if (!(e instanceof ApiError) || e.status !== 409) return false;
  const details = e.body.details;
  return (
    typeof details === "object" &&
    details !== null &&
    !Array.isArray(details) &&
    Array.isArray((details as OverlapDetails).conflicts)
  );
}

/** Maps `details[].field → message` so messages can be shown next to inputs. */
export function fieldErrors(e: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!(e instanceof ApiError) || !Array.isArray(e.body.details)) return result;
  for (const item of e.body.details) {
    if (item.field && !(item.field in result)) result[item.field] = item.message;
  }
  return result;
}

// ---- auth -----------------------------------------------------------------------------------

/** Always answers the same message, whether or not the account exists. */
export function requestPasswordReset(
  email: string,
): Promise<{ message: string; expires_minutes?: number }> {
  return request<{ message: string; expires_minutes?: number }>("/auth/password-reset/request", {
    method: "POST",
    json: { email },
    silentUnauthorized: true,
  });
}

export function confirmPasswordReset(
  token: string,
  newPassword: string,
): Promise<{ message: string }> {
  return request<{ message: string }>("/auth/password-reset/confirm", {
    method: "POST",
    json: { token, new_password: newPassword },
    silentUnauthorized: true,
  });
}

export function verifyEmail(token: string): Promise<{ message: string }> {
  return request<{ message: string }>("/auth/verify-email", {
    method: "POST",
    json: { token },
    silentUnauthorized: true,
  });
}

export function resendVerification(): Promise<{ message: string }> {
  return request<{ message: string }>("/auth/verify-email/resend", { method: "POST" });
}

export function register(data: RegisterRequest): Promise<User> {
  return request<User>("/auth/register", { method: "POST", json: data });
}

/** Logs in and stores the token. */
export async function login(email: string, password: string): Promise<LoginResponse> {
  const result = await request<LoginResponse>("/auth/login", {
    method: "POST",
    json: { email, password },
  });
  setToken(result.access_token);
  return result;
}

/** Ends the session; errors are ignored and the token is always cleared. */
export async function logout(): Promise<void> {
  try {
    await request<void>("/auth/logout", { method: "POST" });
  } catch {
    // ignore – the token is dropped either way
  } finally {
    clearToken();
  }
}

/** Current user. With `silent`, a 401 clears the stale token but does not trigger a redirect. */
export function me(options: { silent?: boolean } = {}): Promise<User> {
  return request<User>("/auth/me", { silentUnauthorized: options.silent });
}

/** DELETE /auth/me – permanently deletes the account (password confirms). */
export async function deleteAccount(password: string): Promise<void> {
  await request<void>("/auth/me", { method: "DELETE", json: { password } });
  clearToken();
}

// ---- curriculum -----------------------------------------------------------------------------

export function uploadCurriculum(file: File): Promise<UploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  return request<UploadResult>("/curriculum/upload", { method: "POST", formData });
}

export function activeCurriculum(): Promise<ActiveCurriculum> {
  return request<ActiveCurriculum>("/curriculum/active");
}

// ---- courses --------------------------------------------------------------------------------

export function searchCourses(params: SearchCoursesParams = {}): Promise<CourseList> {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.electivesOnly) query.set("electives_only", "true");
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.offset !== undefined) query.set("offset", String(params.offset));
  const qs = query.toString();
  return request<CourseList>(`/courses${qs ? `?${qs}` : ""}`);
}

// ---- plans ----------------------------------------------------------------------------------

export function listPlans(): Promise<PlanSummary[]> {
  return request<PlanSummary[]>("/plans");
}

export function createPlan(semester: string): Promise<Plan> {
  return request<Plan>("/plans", { method: "POST", json: { semester } });
}

/** The plan as an iCalendar file (weekly class events) for Google/Apple/Outlook calendars. */
export function getPlanCalendar(planId: number): Promise<Blob> {
  return request<Blob>(`/plans/${planId}/calendar.ics`, { blob: true });
}

/** Same file name rule as the backend's Content-Disposition: ucpert-fall-2026.ics */
export function calendarFileName(semester: string): string {
  const slug = semester
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `ucpert-${slug || "plan"}.ics`;
}

/** Change my password; other devices are logged out, this one stays logged in. */
export function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<PasswordChanged> {
  return request<PasswordChanged>("/auth/password", {
    method: "POST",
    json: { current_password: currentPassword, new_password: newPassword },
  });
}

export function renamePlan(planId: number, semester: string): Promise<PlanRenamed> {
  return request<PlanRenamed>(`/plans/${planId}`, { method: "PATCH", json: { semester } });
}

/** Deletes the plan with its courses and share links. Cannot be undone. */
export function deletePlan(planId: number): Promise<void> {
  return request<void>(`/plans/${planId}`, { method: "DELETE" });
}

// ---- admin (beyond the SRS) ----------------------------------------------------------------

export function adminStats(): Promise<AdminStats> {
  return request<AdminStats>("/admin/stats");
}

export function adminUsers(
  params: { q?: string; role?: string; limit?: number; offset?: number } = {},
): Promise<AdminUserList> {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.role) query.set("role", params.role);
  query.set("limit", String(params.limit ?? 20));
  query.set("offset", String(params.offset ?? 0));
  return request<AdminUserList>(`/admin/users?${query}`);
}

export function adminCreateUser(user: {
  email: string;
  password: string;
  full_name: string;
  role: "student" | "advisor";
  student_number?: string;
  department?: string;
}): Promise<AdminUser> {
  const json: Record<string, unknown> = { ...user };
  if (!user.student_number) delete json.student_number;
  if (!user.department) delete json.department;
  return request<AdminUser>("/admin/users", { method: "POST", json });
}

export function adminDeleteUser(userId: number): Promise<void> {
  return request<void>(`/admin/users/${userId}`, { method: "DELETE" });
}

export function adminLogoutUser(userId: number): Promise<{ ended_sessions: number }> {
  return request<{ ended_sessions: number }>(`/admin/users/${userId}/logout`, { method: "POST" });
}

export function adminAudit(
  params: { limit?: number; offset?: number } = {},
): Promise<AdminAuditList> {
  const query = new URLSearchParams({
    limit: String(params.limit ?? 20),
    offset: String(params.offset ?? 0),
  });
  return request<AdminAuditList>(`/admin/audit?${query}`);
}

export function getTimetable(planId: number): Promise<Timetable> {
  return request<Timetable>(`/plans/${planId}`);
}

export function addSection(
  planId: number,
  sectionId: number,
  force = false,
): Promise<AddSectionResponse> {
  return request<AddSectionResponse>(`/plans/${planId}/sections`, {
    method: "POST",
    json: { section_id: sectionId, force },
  });
}

export function removeSection(planId: number, sectionId: number): Promise<void> {
  return request<void>(`/plans/${planId}/sections/${sectionId}`, { method: "DELETE" });
}

export function getConflicts(planId: number): Promise<ConflictReport> {
  return request<ConflictReport>(`/plans/${planId}/conflicts`);
}

export function getAlternatives(planId: number, sectionId: number): Promise<AlternativesResponse> {
  return request<AlternativesResponse>(`/plans/${planId}/sections/${sectionId}/alternatives`);
}

export function getPrerequisites(planId: number): Promise<PrerequisiteReport> {
  return request<PrerequisiteReport>(`/plans/${planId}/prerequisites`);
}

// ---- recommendations ------------------------------------------------------------------------

export function getElectives(params: ElectivesParams = {}): Promise<ElectiveResponse> {
  const query = new URLSearchParams();
  if (params.planId !== undefined) query.set("plan_id", String(params.planId));
  if (params.interests && params.interests.length > 0) {
    query.set("interests", params.interests.join(","));
  }
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  const qs = query.toString();
  return request<ElectiveResponse>(`/recommendations/electives${qs ? `?${qs}` : ""}`);
}

// ---- sharing --------------------------------------------------------------------------------

export function sharePlan(planId: number, advisorEmail: string): Promise<ShareResult> {
  return request<ShareResult>(`/plans/${planId}/share`, {
    method: "POST",
    json: { advisor_email: advisorEmail },
  });
}

/** Active share links of a plan (student). */
export function listShares(planId: number): Promise<ShareLink[]> {
  return request<ShareLink[]>(`/plans/${planId}/shares`);
}

export function revokeShare(planId: number, token: string): Promise<void> {
  return request<void>(`/plans/${planId}/share/${encodeURIComponent(token)}`, {
    method: "DELETE",
  });
}

/** The advisor's inbox: plans shared with me, newest first. */
export function sharedWithMe(): Promise<SharedInboxItem[]> {
  return request<SharedInboxItem[]>("/shared");
}

export function getSharedPlan(token: string): Promise<SharedPlan> {
  return request<SharedPlan>(`/shared/${encodeURIComponent(token)}`);
}

export function submitReview(token: string, comment: string): Promise<ReviewResult> {
  return request<ReviewResult>(`/shared/${encodeURIComponent(token)}/review`, {
    method: "POST",
    json: { comment },
  });
}
