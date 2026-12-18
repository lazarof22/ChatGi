import { User } from '../models/User.js';
import { config } from '../config.js';
import { parseCookies, verifyToken } from '../utils/tokens.js';
import { HttpError } from '../utils/asyncHandler.js';

async function resolveUserFromToken(token) {
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new HttpError(401, 'Sesión no válida o expirada. Inicia sesión nuevamente.', 'UNAUTHENTICATED');
  }
  if (payload.purpose !== 'auth') {
    throw new HttpError(401, 'Token no válido.', 'UNAUTHENTICATED');
  }
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) throw new HttpError(401, 'La cuenta ya no existe.', 'UNAUTHENTICATED');
  if ((user.tokenVersion || 0) !== Number(payload.tv || 0)) {
    throw new HttpError(401, 'Tu sesión fue cerrada. Inicia sesión nuevamente.', 'SESSION_REVOKED');
  }
  if (!user.enabled) {
    throw new HttpError(401, 'Tu cuenta está deshabilitada. Contacta al administrador.', 'ACCOUNT_DISABLED');
  }
  if (user.accountStatus !== 'approved') {
    throw new HttpError(401, 'Tu cuenta no está aprobada.', 'ACCOUNT_NOT_APPROVED');
  }
  return user;
}

export async function authenticate(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies[config.cookieName];
    if (!token) throw new HttpError(401, 'No autenticado.', 'UNAUTHENTICATED');
    req.user = await resolveUserFromToken(token);
    req.userId = String(req.user._id);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new HttpError(403, 'Acceso exclusivo para administradores.', 'FORBIDDEN'));
  }
  next();
}

export function requireUser(req, res, next) {
  if (!req.user || req.user.role !== 'user') {
    return next(new HttpError(403, 'El administrador no usa el chat de usuarios.', 'ADMIN_NO_CHAT'));
  }
  next();
}

export async function socketAuthenticate(socket, next) {
  try {
    const cookies = parseCookies(socket.handshake.headers.cookie || '');
    const token = cookies[config.cookieName];
    if (token) {
      const user = await resolveUserFromToken(token);
      socket.data.user = user;
      socket.data.role = user.role;
      return next();
    }
    // Conexión anónima de una solicitud de registro en espera.
    const waitToken = socket.handshake.auth?.waitToken;
    if (waitToken) {
      let payload;
      try {
        payload = verifyToken(waitToken);
      } catch {
        return next(new Error('unauthorized'));
      }
      if (payload.purpose !== 'registration') return next(new Error('unauthorized'));
      const user = await User.findById(payload.sub).select('_id accountStatus');
      if (!user) return next(new Error('unauthorized'));
      socket.data.registrationUserId = String(user._id);
      return next();
    }
    return next(new Error('unauthorized'));
  } catch (err) {
    return next(new Error(err.code === 'ACCOUNT_DISABLED' ? 'account_disabled' : 'unauthorized'));
  }
}
