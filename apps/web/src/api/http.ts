import axios from 'axios';
import type { AxiosResponse } from 'axios';
import type { ApiFailure, ApiResponse } from '@english/schemas';
import { captureWebHttpError } from '../lib/sentry';

const AUTH_TOKEN_KEY = 'english_auth_token';
const AUTH_BYPASS_PATHS = ['/auth/login', '/auth/login/password', '/auth/login/code'];
let authFailureModalActive = false;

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
    handleAuthFailure(error);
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
  handleAuthFailure(error);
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

function handleAuthFailure(error: unknown) {
  if (typeof window === 'undefined') return;
  const maybeError = error as {
    response?: { status?: number; data?: { message?: string } };
    config?: { url?: string };
    message?: string;
  };
  const status = maybeError?.response?.status;
  if (status !== 401) return;

  const requestUrl = maybeError?.config?.url || '';
  if (AUTH_BYPASS_PATHS.some((path) => requestUrl.includes(path))) return;

  const existingToken = window.localStorage.getItem(AUTH_TOKEN_KEY);
  if (!existingToken) return;

  window.localStorage.removeItem(AUTH_TOKEN_KEY);
  showAuthFailureModalAndRedirect(
    resolveAuthFailureMessage(maybeError),
    `${window.location.pathname}${window.location.search}`,
  );
}

function resolveAuthFailureMessage(error: { response?: { data?: { message?: string } }; message?: string }) {
  const apiMessage = error?.response?.data?.message || error?.message || '';
  if (apiMessage.includes('其他设备登录')) {
    return '账号已在其他设备登录';
  }
  return '登录已失效，请重新登录';
}

function showAuthFailureModalAndRedirect(reason: string, redirectPath: string) {
  if (typeof window === 'undefined') return;
  if (authFailureModalActive || window.location.pathname === '/login') return;
  authFailureModalActive = true;

  const mask = document.createElement('div');
  mask.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:9999',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:rgba(6,12,24,.45)',
    'backdrop-filter:blur(2px)',
  ].join(';');

  const box = document.createElement('div');
  box.style.cssText = [
    'width:min(420px,calc(100vw - 32px))',
    'border-radius:16px',
    'background:#fff',
    'padding:22px 20px 18px',
    'box-shadow:0 18px 40px rgba(0,0,0,.2)',
    'font-family:Inter, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Helvetica Neue, Arial, sans-serif',
    'color:#1f2937',
  ].join(';');

  const title = document.createElement('div');
  title.textContent = reason;
  title.style.cssText = 'font-size:18px;font-weight:800;line-height:1.35;';

  const desc = document.createElement('div');
  desc.style.cssText = 'margin-top:8px;font-size:14px;color:#6b7280;line-height:1.5;';

  const action = document.createElement('div');
  action.style.cssText = 'margin-top:16px;display:flex;justify-content:flex-end;';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.style.cssText = [
    'height:36px',
    'padding:0 14px',
    'border-radius:10px',
    'border:none',
    'background:#005bab',
    'color:#fff',
    'font-size:13px',
    'font-weight:700',
    'cursor:pointer',
  ].join(';');

  let countdown = 5;
  const renderText = () => {
    desc.textContent = `系统将在 ${countdown}s 后跳转到登录页。`;
    btn.textContent = `立即跳转（${countdown}s）`;
  };
  renderText();

  const redirectNow = () => {
    if (!authFailureModalActive) return;
    authFailureModalActive = false;
    try {
      mask.remove();
    } catch {
      // ignore
    }
    const next = `/login?redirect=${encodeURIComponent(redirectPath)}`;
    window.location.replace(next);
  };

  const timer = window.setInterval(() => {
    countdown -= 1;
    if (countdown <= 0) {
      window.clearInterval(timer);
      redirectNow();
      return;
    }
    renderText();
  }, 1000);

  btn.onclick = () => {
    window.clearInterval(timer);
    redirectNow();
  };

  box.appendChild(title);
  box.appendChild(desc);
  action.appendChild(btn);
  box.appendChild(action);
  mask.appendChild(box);
  document.body.appendChild(mask);
}
