import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { emitConversationUpdate } from '../services/chatService.js';
import { receiveImageUpload, safeUnlinkUploadUrl } from '../services/fileService.js';
import { serializeUser } from '../utils/serializers.js';
import { setAuthCookie, signAuthToken } from '../utils/tokens.js';
import { EMAIL_REGEX, escapeRegex, isValidPhone, normalizePhone } from '../utils/validation.js';
import { HttpError, asyncHandler } from '../utils/asyncHandler.js';
import { getIO } from '../utils/io.js';

const GENDERS = ['', 'masculino', 'femenino', 'otro', 'prefiero_no_decir'];

export const getMe = asyncHandler(async (req, res) => {
  res.json({ user: serializeUser(req.user) });
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(404, 'Usuario no encontrado.');
  const { fullName, email, phone, birthDate, gender, position, department } = req.body;

  if (fullName !== undefined) {
    const value = String(fullName).trim().replace(/\s+/g, ' ');
    if (value.length < 3 || value.length > 80) throw new HttpError(422, 'El nombre completo debe tener entre 3 y 80 caracteres.');
    user.fullName = value;
  }
  if (email !== undefined) {
    const value = String(email).trim().toLowerCase();
    if (!EMAIL_REGEX.test(value)) throw new HttpError(422, 'El correo debe ser @gmail.com o @correo.co.cu.');
    if (value !== user.email) {
      const exists = await User.findOne({ email: value, _id: { $ne: user._id } }).lean();
      if (exists) throw new HttpError(409, 'Ese correo electrónico ya está en uso.');
      user.email = value;
    }
  }
  if (phone !== undefined) {
    const value = normalizePhone(phone);
    if (!isValidPhone(value)) throw new HttpError(422, 'Ingresa un número de teléfono válido.');
    user.phone = value;
  }
  if (birthDate !== undefined) {
    if (!birthDate) user.birthDate = null;
    else {
      const d = new Date(birthDate);
      if (Number.isNaN(d.getTime())) throw new HttpError(422, 'Fecha de nacimiento inválida.');
      if (d.getTime() > Date.now()) throw new HttpError(422, 'La fecha de nacimiento no puede estar en el futuro.');
      user.birthDate = d;
    }
  }
  if (gender !== undefined) {
    if (!GENDERS.includes(gender)) throw new HttpError(422, 'Género inválido.');
    user.gender = gender;
  }
  if (position !== undefined) user.position = String(position).trim().slice(0, 80);
  if (department !== undefined) user.department = String(department).trim().slice(0, 80);

  await user.save();
  const io = getIO();
  if (io) {
    io.to(`user:${user._id}`).emit('user:updated', { user: serializeUser(user) });
    const convs = await Conversation.find({ members: user._id }, '_id');
    await Promise.all(convs.map((c) => emitConversationUpdate(io, c._id)));
  }
  res.json({ user: serializeUser(user), message: 'Perfil actualizado correctamente.' });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(404, 'Usuario no encontrado.');
  const uploaded = await receiveImageUpload(req, { subdir: 'avatars', prefix: `user-${user._id}` });
  const old = user.avatarUrl;
  user.avatarUrl = uploaded.url;
  await user.save();
  if (old && old !== uploaded.url) safeUnlinkUploadUrl(old);
  const io = getIO();
  if (io) {
    io.to(`user:${user._id}`).emit('user:updated', { user: serializeUser(user) });
    const convs = await Conversation.find({ members: user._id }, '_id');
    await Promise.all(convs.map((c) => emitConversationUpdate(io, c._id)));
  }
  res.json({ user: serializeUser(user), avatarUrl: uploaded.url, message: 'Foto de perfil actualizada.' });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) throw new HttpError(422, 'Debes indicar la contraseña actual y la nueva.');
  if (String(newPassword).length < 8) throw new HttpError(422, 'La nueva contraseña debe tener al menos 8 caracteres.');
  if (String(newPassword).length > 128) throw new HttpError(422, 'La nueva contraseña es demasiado larga.');
  const user = await User.findById(req.userId).select('+passwordHash +tokenVersion');
  if (!user) throw new HttpError(404, 'Usuario no encontrado.');
  const ok = await bcrypt.compare(String(currentPassword), user.passwordHash);
  if (!ok) throw new HttpError(401, 'La contraseña actual no es correcta.', 'BAD_PASSWORD');
  user.passwordHash = await bcrypt.hash(String(newPassword), 10);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  // Las demás sesiones quedan invalidadas; esta recibe un token nuevo.
  setAuthCookie(res, signAuthToken(user, true), true);
  res.json({ message: 'Contraseña actualizada correctamente.', user: serializeUser(user) });
});

export const searchUsers = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  // Contactos: todos los usuarios registrados (aprobados, pendientes, deshabilitados o rechazados),
  // estén o no en línea. Así cada persona ve a todos sus compañeros existentes en la base de datos.
  // La cuenta de administrador no se incluye porque no participa en el chat.
  const filter = { role: 'user', _id: { $ne: req.userId } };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ username: rx }, { fullName: rx }, { department: rx }, { position: rx }];
  }
  const users = await User.find(filter).limit(500);
  const rank = (u) => {
    if (u.accountStatus === 'approved' && u.enabled) return u.status === 'online' ? 0 : 1;
    return u.accountStatus === 'pending' ? 2 : 3;
  };
  users.sort((a, b) => rank(a) - rank(b) || a.fullName.localeCompare(b.fullName, 'es'));
  res.json({ users: users.map(serializeUser) });
});
