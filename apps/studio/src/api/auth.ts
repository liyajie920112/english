import type { LoginInput } from '@english/schemas';
import { http } from './http';
import type { AdminAuthPayload, AdminUser } from './types';

export async function adminLogin(data: LoginInput) {
  const response = await http.post<AdminAuthPayload>('/admin/auth/login', data);
  return response.data;
}

export async function getAdminCurrentUser() {
  const response = await http.get<AdminUser>('/admin/auth/me');
  return response.data;
}

export async function adminLogout() {
  const response = await http.post<{ success: boolean }>('/admin/auth/logout');
  return response.data;
}
