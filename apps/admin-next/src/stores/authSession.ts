export const ADMIN_NEXT_AUTH_TOKEN_KEY = 'english_admin_next_token';

export function readAdminToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ADMIN_NEXT_AUTH_TOKEN_KEY);
}

export function writeAdminToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(ADMIN_NEXT_AUTH_TOKEN_KEY, token);
  else window.localStorage.removeItem(ADMIN_NEXT_AUTH_TOKEN_KEY);
}
