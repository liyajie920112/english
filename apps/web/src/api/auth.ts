import type { LoginInput, RegisterInput, UpdateProfileInput } from '@english/schemas';
import { http } from './http';
import type { AuthPayload, UserProfile } from './types';

export async function login(data: LoginInput) {
  const response = await http.post<AuthPayload>('/auth/login', data);
  return response.data;
}

export async function register(data: RegisterInput) {
  const response = await http.post<AuthPayload>('/auth/register', data);
  return response.data;
}

export async function getCurrentUser() {
  const response = await http.get<UserProfile>('/auth/me');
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
