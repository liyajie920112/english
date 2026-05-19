import type {
  AbnormalBehaviorReportInput,
  LoginInput,
  PhoneCodeLoginInput,
  PhonePasswordLoginInput,
  ResetPasswordByCodeInput,
  PhoneSendCodeInput,
  PhoneRegisterInput,
  RegisterInput,
  UpdateProfileInput,
  VerifyResetCodeInput,
} from '@english/schemas';
import { http } from './http';
import type { AuthPayload, CheckinPanel, CheckinVipResponse, MeResponse, UserProfile } from './types';

export async function login(data: LoginInput) {
  const response = await http.post<AuthPayload>('/auth/login', data);
  return response.data;
}

export async function register(data: RegisterInput) {
  const response = await http.post<AuthPayload>('/auth/register', data);
  return response.data;
}

export async function loginByPhonePassword(data: PhonePasswordLoginInput) {
  const response = await http.post<AuthPayload>('/auth/login/password', data);
  return response.data;
}

export async function loginByPhoneCode(data: PhoneCodeLoginInput) {
  const response = await http.post<AuthPayload>('/auth/login/code', data);
  return response.data;
}

export async function sendPhoneCode(data: PhoneSendCodeInput) {
  const response = await http.post<{ success: boolean; retryAfterSeconds: number; expireAfterSeconds: number }>(
    '/auth/sms-code',
    data,
  );
  return response.data;
}

export async function registerByPhone(data: PhoneRegisterInput) {
  const response = await http.post<AuthPayload>('/auth/register/phone', data);
  return response.data;
}

export async function verifyResetCode(data: VerifyResetCodeInput) {
  const response = await http.post<{ success: boolean; resetToken: string; expireAfterSeconds: number }>(
    '/auth/password-reset/verify-code',
    data,
  );
  return response.data;
}

export async function resetPasswordByCode(data: ResetPasswordByCodeInput) {
  const response = await http.post<{ success: boolean }>('/auth/password-reset', data);
  return response.data;
}

export async function getCurrentUser() {
  const response = await http.get<MeResponse>('/auth/me');
  return response.data;
}

export async function updateCurrentUser(data: UpdateProfileInput) {
  const response = await http.patch<UserProfile>('/auth/me', data);
  return response.data;
}

export async function logout() {
  const response = await http.post<{ success: boolean }>('/auth/logout');
  return response.data;
}

export async function checkinVip() {
  const response = await http.post<CheckinVipResponse>('/auth/checkin-vip');
  return response.data;
}

export async function getCheckinPanel(year?: number, month?: number) {
  const response = await http.get<CheckinPanel>('/auth/checkin-panel', {
    params: {
      ...(year ? { year } : {}),
      ...(month ? { month } : {}),
    },
  });
  return response.data;
}

export async function reportAbnormalBehavior(data: AbnormalBehaviorReportInput) {
  const response = await http.post<{ success: boolean; action: string | null; type?: string }>('/auth/abnormal-behavior', data);
  return response.data;
}

export async function getLegalCurrent() {
  const response = await http.get<{
    terms: { id: number; docType: 'terms'; version: string; title: string; content: string; publishedAt: string | null } | null;
    privacy: { id: number; docType: 'privacy'; version: string; title: string; content: string; publishedAt: string | null } | null;
  }>('/legal/current');
  return response.data;
}

export async function getLegalContent(docType: 'terms' | 'privacy') {
  const response = await http.get<{
    id: number;
    docType: 'terms' | 'privacy';
    version: string;
    title: string;
    content: string;
    publishedAt: string | null;
  }>(`/legal/${docType}`);
  return response.data;
}

export async function getLegalStatus() {
  const response = await http.get<{
    needsReconsent: boolean;
    required: { versionsByType: Record<string, string> };
  }>('/auth/legal/status');
  return response.data;
}

export async function submitLegalConsent(payload: { versionsByType: Record<string, string> }) {
  const response = await http.post<{
    success: boolean;
    legalStatus: {
      needsReconsent: boolean;
      required: { versionsByType: Record<string, string> };
    };
  }>('/auth/legal/consent', payload);
  return response.data;
}
