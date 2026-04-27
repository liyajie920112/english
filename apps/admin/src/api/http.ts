import axios from 'axios';
import type { AxiosResponse } from 'axios';
import type { ApiFailure, ApiResponse } from '@english/schemas';
import { ADMIN_AUTH_TOKEN_KEY, clearAdminAuth } from '../composables/useAdminAuth';

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  timeout: 60 * 1000,
});

http.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = window.localStorage.getItem(ADMIN_AUTH_TOKEN_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

http.interceptors.response.use(
  (response) => {
    const unwrapped = unwrapApiResponse(response);
    if (unwrapped instanceof Error) {
      handleUnauthorized(unwrapped.response?.status);
      return Promise.reject(unwrapped);
    }
    return unwrapped;
  },
  (error) => {
    handleUnauthorized(axios.isAxiosError(error) ? error.response?.status : undefined);
    return Promise.reject(error);
  },
);

export function resolveApiError(error: unknown) {
  if (isApiErrorLike(error)) return error.message || error.response?.data.message || '请求失败';
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === 'string' && data.trim()) return data;
    if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') {
      return data.message;
    }

    return (
      error.message ||
      '请求失败'
    );
  }

  if (error instanceof Error) return error.message;
  return '请求失败';
}

function unwrapApiResponse(response: AxiosResponse) {
  const payload = response.data as ApiResponse<unknown> | unknown;
  if (!isApiResponse(payload)) return response;

  if (payload.code === 0) {
    response.data = payload.data;
    return response;
  }

  return createApiError(payload as ApiFailure, response);
}

function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.code === 'number' &&
    typeof record.message === 'string' &&
    'data' in record &&
    typeof record.requestId === 'string'
  );
}

function createApiError(payload: ApiFailure, response: AxiosResponse) {
  const error = new Error(payload.message) as Error & {
    isAxiosError: true;
    response: AxiosResponse<ApiFailure>;
    config: AxiosResponse['config'];
    requestId: string;
  };
  error.name = 'ApiError';
  error.isAxiosError = true;
  error.response = { ...response, status: payload.code, data: payload };
  error.config = response.config;
  error.requestId = payload.requestId;
  return error;
}

function isApiErrorLike(error: unknown): error is Error & { response?: AxiosResponse<ApiFailure> } {
  return error instanceof Error && typeof (error as { requestId?: unknown }).requestId === 'string';
}

function handleUnauthorized(status?: number) {
  if (status === 401 && typeof window !== 'undefined') {
    clearAdminAuth();
    if (!window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
  }
}
