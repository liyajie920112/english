import type { LoginInput } from '@english/schemas';
import { http } from './http';
import type { AdminAuthPayload, AdminUser } from './types';

export async function adminLogin(data: LoginInput) {
  return (await http.post<AdminAuthPayload>('/admin/auth/login', data)).data;
}

export async function getAdminCurrentUser() {
  return (await http.get<AdminUser>('/admin/auth/me')).data;
}

export async function adminLogout() {
  return (await http.post<{ success: boolean }>('/admin/auth/logout')).data;
}
