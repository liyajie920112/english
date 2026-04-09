import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { env } from './env';

const PASSWORD_PREFIX = 's1:';
const PASSWORD_SALT = 'english-practice-salt';
const PHONE_PREFIX = 'p1:';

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

function derivePhoneKey() {
  return createHash('sha256').update(env.phoneEncryptionSecret).digest();
}

function toBase64Url(value: Buffer) {
  return value
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, 'base64');
}

export function hashPhone(phone: string) {
  return createHmac('sha256', env.phoneEncryptionSecret).update(phone).digest('hex');
}

export function encryptPhone(phone: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', derivePhoneKey(), iv);
  const encrypted = Buffer.concat([cipher.update(phone, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PHONE_PREFIX}${toBase64Url(iv)}.${toBase64Url(tag)}.${toBase64Url(encrypted)}`;
}

export function decryptPhone(phoneEncrypted?: string | null) {
  if (!phoneEncrypted || !phoneEncrypted.startsWith(PHONE_PREFIX)) return null;
  const payload = phoneEncrypted.slice(PHONE_PREFIX.length);
  const [ivPart, tagPart, dataPart] = payload.split('.');
  if (!ivPart || !tagPart || !dataPart) return null;
  const iv = fromBase64Url(ivPart);
  const tag = fromBase64Url(tagPart);
  const encrypted = fromBase64Url(dataPart);
  const decipher = createDecipheriv('aes-256-gcm', derivePhoneKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
