import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const PASSWORD_PREFIX = 's1:';
const PASSWORD_SALT = 'english-practice-salt';

export function hashPassword(password: string) {
  return `${PASSWORD_PREFIX}${scryptSync(password, PASSWORD_SALT, 64).toString('hex')}`;
}

export function verifyPassword(password: string, hashedPassword: string) {
  if (!hashedPassword.startsWith(PASSWORD_PREFIX)) return false;
  const actual = Buffer.from(hashedPassword.slice(PASSWORD_PREFIX.length), 'hex');
  const expected = scryptSync(password, PASSWORD_SALT, 64);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createSessionToken() {
  return randomBytes(32).toString('hex');
}

export function extractBearerToken(authorization?: string | null) {
  if (!authorization) return null;
  const [type, token] = authorization.split(' ');
  if (type?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}
