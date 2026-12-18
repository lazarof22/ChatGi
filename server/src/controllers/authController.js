import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { RegistrationRequest } from '../models/RegistrationRequest.js';
import { LoginLog } from '../models/LoginLog.js';
import { clearAuthCookie, setAuthCookie, signAuthToken, signWaitToken } from '../utils/tokens.js';
import { serializeUser, buildRegistrationPayload } from '../utils/serializers.js';
import { getIO, rooms } from '../utils/io.js';
import {
  EMAIL_REGEX, USERNAME_REGEX, isValidPhone, normalizePhone, normalizeUsername, getClientIp,
} from '../utils/validation.js';
import { HttpError, asyncHandler } from '../utils/asyncHandler.js';

async function writeLoginLog(req, { user, username, success, reason = '' }) {
  try {
    await LoginLog.create({
      user: user?._id || null,
      username: username || user?.username || '',
      fullName: user?.fullName || '',
      timestamp: new Date(),
      ip: getClientIp(req),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 500),
      success,
      reason,
    });
  } catch (err) {
    console.error('[login-log]', err.message);
  }
}

export const register = asyncHandler(async (req, res) => {
  const username = normalizeUsername(req.body.username);
  const fullName = String(req.body.fullName || '').trim().replace(/\s+/g, ' ');
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = normalizePhone(req.body.phone);
  const password = String(req.body.password || '');

  if (!fullName || fullName.length < 3 || fullName.length > 80) {
    throw new HttpError(422, 'El nombre completo es obligatorio (3 a 80 caracteres).');
  }
  if (!USERNAME_REGEX.test(username) || /\s/.test(username)) {
    throw new HttpError(422, 'El nombre de usuario debe tener entre 3 y 20 caracteres, sin espacios (letras, números, punto, guion o guion bajo).');
  }
  if (!EMAIL_REGEX.test(email)) {
    throw new HttpError(422, 'El correo debe pertenecer a un dominio permitido: @gmail.com o @correo.co.cu.');
  }
  if (!isValidPhone(phone)) {
    throw new HttpError(422, 'Ingresa un número de teléfono válido (7 a 15 dígitos).');
  }
  if (password.length < 8) {
    throw new HttpError(422, 'La contraseña debe tener al menos 8 caracteres.');
  }
  if (password.length > 128) {
    throw new HttpError(422, 'La contraseña es demasiado larga.');
  }

  const existing = await User.findOne({ $or: [{ username }, { email }] }).lean();
  if (existing) {
    if (existing.username === username) throw new HttpError(409, 'Ese nombre de usuario ya está en uso.');
    throw new HttpError(409, 'Ese correo electrónico ya está registrado.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  let user;
  try {
    user = await User.create({
      username, email, passwordHash, fullName, phone, role: 'user', accountStatus: 'pending', enabled: true,
    });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, 'El usuario o el correo ya están registrados.');
    throw err;
  }

  const request = await RegistrationRequest.create({
    user: user._id, status: 'pending', username, fullName, email, phone,
  });

  const payload = await buildRegistrationPayload(request._id);
  const io = getIO();
  if (io) io.to(rooms.admins).emit('registration:new', { request: payload });

  res.status(201).json({
    message: 'Solicitud enviada. Espera a que un administrador la revise.',
    requestId: String(request._id),
    waitToken: signWaitToken(user),
    request: payload,
  });
});

export const login = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || req.body.username || req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const remember = Boolean(req.body.remember);
  if (!identifier || !password) throw new HttpError(422, 'Ingresa tu usuario o correo y tu contraseña.');

  const user = await User.findOne({ $or: [{ username: identifier }, { email: identifier }] }).select('+passwordHash +tokenVersion');
  if (!user) {
    await writeLoginLog(req, { username: identifier, success: false, reason: 'not_found' });
    throw new HttpError(401, 'Usuario o contraseña incorrectos.', 'BAD_CREDENTIALS');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    await writeLoginLog(req, { user, username: user.username, success: false, reason: 'bad_password' });
    throw new HttpError(401, 'Usuario o contraseña incorrectos.', 'BAD_CREDENTIALS');
  }

  if (!user.enabled && user.accountStatus === 'approved') {
    await writeLoginLog(req, { user, username: user.username, success: false, reason: 'disabled' });
    throw new HttpError(403, 'Tu cuenta está deshabilitada. Contacta al administrador.', 'ACCOUNT_DISABLED');
  }
  if (user.accountStatus === 'pending') {
    await writeLoginLog(req, { user, username: user.username, success: false, reason: 'pending' });
    const pendingReq = await RegistrationRequest.findOne({ user: user._id, status: 'pending' }).sort({ createdAt: -1 }).lean();
    throw new HttpError(
      403,
      'Tu solicitud está pendiente de aprobación. Espere a que el administrador acepte su solicitud.',
      'ACCOUNT_PENDING',
      { waitToken: signWaitToken(user), request: pendingReq ? await buildRegistrationPayload(pendingReq._id) : null }
    );
  }
  if (user.accountStatus === 'rejected') {
    await writeLoginLog(req, { user, username: user.username, success: false, reason: 'rejected' });
    throw new HttpError(403, 'Tu solicitud de registro fue denegada por un administrador.', 'ACCOUNT_REJECTED');
  }
  if (!user.enabled) {
    await writeLoginLog(req, { user, username: user.username, success: false, reason: 'disabled' });
    throw new HttpError(403, 'Tu cuenta está deshabilitada. Contacta al administrador.', 'ACCOUNT_DISABLED');
  }

  user.lastSeen = new Date();
  await user.save();
  await writeLoginLog(req, { user, username: user.username, success: true, reason: 'ok' });

  const token = signAuthToken(user, remember);
  setAuthCookie(res, token, remember);
  res.json({ user: serializeUser(user), message: 'Inicio de sesión exitoso.' });
});

export const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Sesión cerrada.' });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: serializeUser(req.user) });
});
