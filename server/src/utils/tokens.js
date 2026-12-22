import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signAuthToken(user, remember = false) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      tv: user.tokenVersion || 0,
      purpose: 'auth',
    },
    config.jwtSecret,
    { expiresIn: remember ? '30d' : '1d' }
  );
}

export function signWaitToken(user) {
  return jwt.sign(
    { sub: String(user._id), purpose: 'registration' },
    config.jwtSecret,
    { expiresIn: '2d' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

function baseCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
  };
}

export function setAuthCookie(res, token, remember = false) {
  const options = { ...baseCookieOptions() };
  if (remember) options.maxAge = 30 * 24 * 60 * 60 * 1000;
  res.cookie(config.cookieName, token, options);
}

export function clearAuthCookie(res) {
  res.clearCookie(config.cookieName, baseCookieOptions());
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}
