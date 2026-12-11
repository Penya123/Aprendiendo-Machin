"use client";

import type {
  CourseResponse,
  CreateCourseResponse,
  QuizAttemptRequest,
  QuizAttemptResponse,
  UnitResponse,
} from "./contracts";
import { ApiError } from "./api-error";
import { API_URL, isDemoMode } from "./config";
import { mockApi } from "./mock-api";
import { getAccessToken } from "./supabase/client";

export { ApiError };

export interface Api {
  createCourse(topic: string): Promise<CreateCourseResponse>;
  getCourse(courseId: string): Promise<CourseResponse>;
  getUnit(unitId: string): Promise<UnitResponse>;
  submitQuizAttempt(unitId: string, body: QuizAttemptRequest): Promise<QuizAttemptResponse>;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError("No se pudo conectar con el servidor. Revisa tu conexión.", 0);
  }

  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      const body = (await response.json()) as { error?: string; message?: string };
      message = body.error ?? body.message ?? message;
    } catch {
      /* respuesta sin JSON */
    }
    throw new ApiError(message, response.status);
  }
  return (await response.json()) as T;
}

const httpApi: Api = {
  createCourse: (topic) =>
    request<CreateCourseResponse>("/api/courses", {
      method: "POST",
      body: JSON.stringify({ topic }),
    }),
  getCourse: (courseId) => request<CourseResponse>(`/api/courses/${encodeURIComponent(courseId)}`),
  getUnit: (unitId) => request<UnitResponse>(`/api/units/${encodeURIComponent(unitId)}`),
  submitQuizAttempt: (unitId, body) =>
    request<QuizAttemptResponse>(`/api/units/${encodeURIComponent(unitId)}/quiz-attempts`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
};

export const api: Api = isDemoMode ? mockApi : httpApi;
