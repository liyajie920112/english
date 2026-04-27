import axios from 'axios';
import type { AxiosResponse } from 'axios';
import type { ApiFailure, ApiResponse } from '@english/schemas';
import { captureWebHttpError } from '../lib/sentry';

const AUTH_TOKEN_KEY = 'english_auth_token';

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  timeout: 10000,
});

http.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  }

  return config;
});

http.interceptors.response.use(
  (response) => unwrapApiResponse(response),
  (error) => {
    captureWebHttpError(error);
    return Promise.reject(error);
  },
);

function unwrapApiResponse(response: AxiosResponse) {
  const payload = response.data as ApiResponse<unknown> | unknown;
  if (!isApiResponse(payload)) return response;

  if (payload.code === 0) {
    response.data = payload.data;
    return response;
  }

  const error = createApiError(payload as ApiFailure, response);
  captureWebHttpError(error);
  return Promise.reject(error);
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
