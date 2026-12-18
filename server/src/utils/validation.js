export const ALLOWED_EMAIL_DOMAINS = ['gmail.com', 'correo.co.cu'];
export const EMAIL_REGEX = /^[^\s@]+@(gmail\.com|correo\.co\.cu)$/i;
export const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,20}$/;
export const PHONE_REGEX = /^\+?[0-9\s()-]{7,20}$/;
export const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function isValidEmail(email) {
  return EMAIL_REGEX.test(String(email || '').trim());
}

export function normalizePhone(phone) {
  return String(phone || '').trim().replace(/\s+/g, ' ');
}

export function isValidPhone(phone) {
  const value = normalizePhone(phone);
  if (!PHONE_REGEX.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function normalizeUsername(username) {
  return String(username || '').trim().toLowerCase();
}

export function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isHexColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || ''));
}

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  let ip = forwarded ? String(forwarded).split(',')[0].trim() : req.ip || req.socket?.remoteAddress || '';
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip === '::1') ip = '127.0.0.1';
  return ip;
}
