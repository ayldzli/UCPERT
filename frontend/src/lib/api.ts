
import type {
  ActiveCurriculum,
  AddSectionResponse,
  AddSectionRequest,
  ApiErrorDetail,
  Course,
  CoursesResponse,
  CreatePlanRequest,
  CreatePlanResponse,
  ElectiveRecommendationsResponse,
  LoginRequest,
  LoginResponse,
  PlanConflictsResponse,
  PlanPrerequisitesResponse,
  PlanSummary,
  PlanTimetable,
  PrerequisiteWarning,
  RegisterRequest,
  ReviewPlanRequest,
  ReviewPlanResponse,
  SectionAlternativesResponse,
  SharePlanRequest,
  SharePlanResponse,
  SharedPlanResponse,
  User,
  CurriculumUploadResponse,
} from "@/lib/types";;

// ================================
// API configuration
// ================================

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const TOKEN_KEY = "ucpert_token";

type ApiErrorBody = {
  error: string;
  details?: ApiErrorDetail[] | Record<string, unknown>;
};

export class ApiError extends Error {
  status: number;
  body: ApiErrorBody;

  constructor(status: number, body: ApiErrorBody) {
    super(body.error || "An unexpected error occurred.");
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

// ================================
// Token helpers
// ================================

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}

// ================================
// Unauthorized callback
// ================================

let unauthorizedCallback: (() => void) | null = null;

export function setUnauthorizedCallback(
  callback: (() => void) | null,
): void {
  unauthorizedCallback = callback;
}

// ================================
// Central request function
// ================================

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  const headers = new Headers(options.headers);
  const token = getToken();
  const isFormData = options.body instanceof FormData;

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (options.body && !isFormData) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(0, {
      error: "Cannot reach the server. Is the backend running?",
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data: unknown = await response.json().catch(() => ({}));

  if (!response.ok) {
    const body = data as ApiErrorBody;

    if (response.status === 401 && path !== "/auth/login") {
      clearToken();
      unauthorizedCallback?.();
    }

    throw new ApiError(response.status, {
      error: body.error || "An unexpected error occurred.",
      details: body.details,
    });
  }

  return data as T;
}

// ================================
// Authentication
// ================================

export async function login(
  credentials: LoginRequest,
): Promise<LoginResponse> {
  const result = await request<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  setToken(result.access_token);
  return result;
}

export function register(
  data: RegisterRequest,
): Promise<User> {
  return request<User>("/auth/register", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function logout(): Promise<void> {
  try {
    await request<void>("/auth/logout", {
      method: "POST",
    });
  } finally {
    clearToken();
  }
}

export function me(): Promise<User> {
  return request<User>("/auth/me");
}

// ================================
// Curriculum
// ================================

export function uploadCurriculum(
  file: File,
): Promise<CurriculumUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  return request<CurriculumUploadResponse>("/curriculum/upload", {
    method: "POST",
    body: formData,
  });
}

export function getActiveCurriculum(): Promise<ActiveCurriculum> {
  return request<ActiveCurriculum>("/curriculum/active");
}

// ================================
// Courses
// ================================

export function searchCourses(
  q = "",
  electivesOnly = false,
  limit = 50,
  offset = 0,
): Promise<CoursesResponse> {
  const params = new URLSearchParams();

  if (q) params.set("q", q);
  params.set("electives_only", String(electivesOnly));
  params.set("limit", String(limit));
  params.set("offset", String(offset));

  return request<CoursesResponse>(`/courses?${params.toString()}`);
}

// ================================
// Plans
// ================================

export function listPlans(): Promise<PlanSummary[]> {
  return request<PlanSummary[]>("/plans");
}

export function createPlan(
  data: CreatePlanRequest,
): Promise<CreatePlanResponse> {
  return request<CreatePlanResponse>("/plans", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getTimetable(
  planId: number,
): Promise<PlanTimetable> {
  return request<PlanTimetable>(`/plans/${planId}`);
}

export function addSection(
  planId: number,
  sectionId: number,
  force = false,
): Promise<AddSectionResponse> {
  const data: AddSectionRequest = {
    section_id: sectionId,
    force,
  };

  return request<AddSectionResponse>(`/plans/${planId}/sections`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function removeSection(
  planId: number,
  sectionId: number,
): Promise<void> {
  return request<void>(
    `/plans/${planId}/sections/${sectionId}`,
    { method: "DELETE" },
  );
}

// ================================
// Conflicts and alternatives
// ================================

export function getConflicts(
  planId: number,
): Promise<PlanConflictsResponse> {
  return request<PlanConflictsResponse>(
    `/plans/${planId}/conflicts`,
  );
}

export function getAlternatives(
  planId: number,
  sectionId: number,
): Promise<SectionAlternativesResponse> {
  return request<SectionAlternativesResponse>(
    `/plans/${planId}/sections/${sectionId}/alternatives`,
  );
}

export function getPrerequisites(
  planId: number,
): Promise<PlanPrerequisitesResponse> {
  return request<PlanPrerequisitesResponse>(
    `/plans/${planId}/prerequisites`,
  );
}

// ================================
// Elective recommendations
// ================================

export function getElectives(
  planId?: number,
  interests: string[] = [],
  limit = 5,
): Promise<ElectiveRecommendationsResponse> {
  const params = new URLSearchParams();

  if (planId !== undefined) {
    params.set("plan_id", String(planId));
  }

  if (interests.length > 0) {
    params.set("interests", interests.join(","));
  }

  params.set("limit", String(limit));

  return request<ElectiveRecommendationsResponse>(
    `/recommendations/electives?${params.toString()}`,
  );
}

// ================================
// Sharing with advisor
// ================================

export function sharePlan(
  planId: number,
  data: SharePlanRequest,
): Promise<SharePlanResponse> {
  return request<SharePlanResponse>(`/plans/${planId}/share`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getSharedPlan(
  token: string,
): Promise<SharedPlanResponse> {
  return request<SharedPlanResponse>(
    `/shared/${encodeURIComponent(token)}`,
  );
}

export function submitReview(
  token: string,
  data: ReviewPlanRequest,
): Promise<ReviewPlanResponse> {
  return request<ReviewPlanResponse>(
    `/shared/${encodeURIComponent(token)}/review`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

// Added for Frontend B

export function listShares(planId: number): Promise<unknown> {
  return request<unknown>(`/plans/${planId}/shares`);
}

export function sharedWithMe(): Promise<unknown> {
  return request<unknown>("/shared");
}

// ================================
// Error helpers
// ================================

export function isOverlapError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status !== 409) return false;

  return (
    typeof error.body.details === "object" &&
    error.body.details !== null &&
    "conflicts" in error.body.details
  );
}

export function fieldErrors(
  error: unknown,
): Record<string, string> {
  if (!(error instanceof ApiError)) return {};

  const details = error.body.details;

  if (!Array.isArray(details)) return {};

  return Object.fromEntries(
    details.map((item) => [item.field, item.message]),
  );
}
export function revokeShare(
  planId: number,
  token: string,
): Promise<void> {
  return request<void>(
    `/plans/${planId}/share/${encodeURIComponent(token)}`,
    { method: "DELETE" },
  );
}