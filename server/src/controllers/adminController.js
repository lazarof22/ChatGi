import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { RegistrationRequest } from '../models/RegistrationRequest.js';
import { LoginLog } from '../models/LoginLog.js';
import { Attachment, FILE_CATEGORIES } from '../models/Attachment.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { config } from '../config.js';
import {
  buildRegistrationPayload, idOf, serializeUser, serializeRegistrationRequest, serializeAttachment,
} from '../utils/serializers.js';
import { getIO, rooms } from '../utils/io.js';
import { emitConversationUpdate, emitMessageUpdate } from '../services/chatService.js';
import { forceLogout } from '../services/presenceService.js';
import { safeUnlinkUploadUrl, attachmentAbsolutePath } from '../services/fileService.js';
import {
  EMAIL_REGEX, USERNAME_REGEX, escapeRegex, isValidPhone, normalizePhone, normalizeUsername, isHexColor,
} from '../utils/validation.js';
import { HttpError, asyncHandler } from '../utils/asyncHandler.js';
import fsp from 'node:fs/promises';
import path from 'node:path';

const GENDERS = ['', 'masculino', 'femenino', 'otro', 'prefiero_no_decir'];
const ACCOUNT_STATUSES = ['pending', 'approved', 'rejected'];

function ensureId(id, label = 'Usuario') {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, `${label} no encontrado.`);
}

async function findRegularUser(id) {
  ensureId(id);
  const user = await User.findById(id).select('+tokenVersion');
  if (!user) throw new HttpError(404, 'Usuario no encontrado.');
  if (user.role === 'admin') throw new HttpError(400, 'La cuenta de administrador no se puede modificar desde esta sección.');
  return user;
}

function baseUserFilter(query) {
  const q = String(query.q || '').trim();
  if (!q) return {};
  const rx = new RegExp(escapeRegex(q), 'i');
  return { $or: [{ username: rx }, { fullName: rx }, { email: rx }, { phone: rx }, { department: rx }, { position: rx }] };
}

function statusFilter(status) {
  switch (status) {
    case 'pending': return { accountStatus: 'pending' };
    case 'approved': return { accountStatus: 'approved', enabled: true };
    case 'disabled': return { accountStatus: 'approved', enabled: false };
    case 'rejected': return { accountStatus: 'rejected' };
    case 'online': return { accountStatus: 'approved', enabled: true, status: 'online' };
    default: return {};
  }
}

export const listRequests = asyncHandler(async (req, res) => {
  const pendingDocs = await RegistrationRequest.find({ status: 'pending' }).sort({ createdAt: -1 }).populate('user').populate('resolvedBy', 'username fullName');
  const historyDocs = await RegistrationRequest.find({ status: { $in: ['accepted', 'denied'] } })
    .sort({ resolvedAt: -1, createdAt: -1 })
    .limit(250)
    .populate('user')
    .populate('resolvedBy', 'username fullName');
  res.json({
    pending: pendingDocs.map(serializeRegistrationRequest),
    history: historyDocs.map(serializeRegistrationRequest),
    pendingCount: pendingDocs.length,
  });
});

async function resolveRequest(req, res, decision) {
  ensureId(req.params.id, 'Solicitud');
  const request = await RegistrationRequest.findById(req.params.id);
  if (!request) throw new HttpError(404, 'Solicitud no encontrada.');
  if (request.status !== 'pending') throw new HttpError(409, 'Esta solicitud ya fue procesada.');
  const user = await User.findById(request.user).select('+tokenVersion');
  if (!user) throw new HttpError(404, 'El usuario de la solicitud ya no existe.');
  const io = getIO();
  request.resolvedAt = new Date();
  request.resolvedBy = req.user._id;
  if (decision === 'accept') {
    request.status = 'accepted';
    user.accountStatus = 'approved';
    user.enabled = true;
    user.approvedBy = req.user._id;
    user.approvedAt = new Date();
    await user.save();
    await request.save();
    if (io) {
      io.to(rooms.registration(user._id)).emit('registration:accepted', { requestId: String(request._id) });
      io.to(rooms.admins).emit('registration:resolved', { request: await buildRegistrationPayload(request._id) });
    }
  } else {
    request.status = 'denied';
    user.accountStatus = 'rejected';
    await user.save();
    await request.save();
    if (io) {
      io.to(rooms.registration(user._id)).emit('registration:denied', { requestId: String(request._id) });
      io.to(rooms.admins).emit('registration:resolved', { request: await buildRegistrationPayload(request._id) });
    }
  }
  res.json({
    request: await buildRegistrationPayload(request._id),
    message: decision === 'accept' ? 'Solicitud aceptada. El usuario ya puede iniciar sesión.' : 'Solicitud denegada.',
  });
}

export const acceptRequest = asyncHandler(async (req, res) => {
  await resolveRequest(req, res, 'accept');
});

export const denyRequest = asyncHandler(async (req, res) => {
  await resolveRequest(req, res, 'deny');
});

export const listUsers = asyncHandler(async (req, res) => {
  const qFilter = baseUserFilter(req.query);
  const sFilter = statusFilter(String(req.query.status || 'all'));
  const filter = { role: 'user', ...qFilter, ...sFilter };
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(1000);
  const base = { role: 'user' };
  const [all, pending, approved, disabled, rejected, online] = await Promise.all([
    User.countDocuments(base),
    User.countDocuments({ ...base, accountStatus: 'pending' }),
    User.countDocuments({ ...base, accountStatus: 'approved', enabled: true }),
    User.countDocuments({ ...base, accountStatus: 'approved', enabled: false }),
    User.countDocuments({ ...base, accountStatus: 'rejected' }),
    User.countDocuments({ ...base, accountStatus: 'approved', enabled: true, status: 'online' }),
  ]);
  res.json({
    users: users.map(serializeUser),
    counts: { all, pending, approved, disabled, rejected, online },
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await findRegularUser(req.params.id);
  const io = getIO();
  const body = req.body || {};
  const wasApproved = user.accountStatus === 'approved';
  let passwordChanged = false;
  const profileTouched = ['fullName', 'username', 'phone', 'department', 'position'].some((k) => body[k] !== undefined);

  if (body.username !== undefined) {
    const username = normalizeUsername(body.username);
    if (!USERNAME_REGEX.test(username)) throw new HttpError(422, 'El nombre de usuario debe tener 3-20 caracteres, sin espacios.');
    if (username !== user.username) {
      const exists = await User.findOne({ username, _id: { $ne: user._id } }).lean();
      if (exists) throw new HttpError(409, 'Ese nombre de usuario ya está en uso.');
      user.username = username;
    }
  }
  if (body.email !== undefined) {
    const email = String(body.email).trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) throw new HttpError(422, 'El correo debe ser @gmail.com o @correo.co.cu.');
    if (email !== user.email) {
      const exists = await User.findOne({ email, _id: { $ne: user._id } }).lean();
      if (exists) throw new HttpError(409, 'Ese correo electrónico ya está en uso.');
      user.email = email;
    }
  }
  if (body.fullName !== undefined) {
    const fullName = String(body.fullName).trim().replace(/\s+/g, ' ');
    if (fullName.length < 3 || fullName.length > 80) throw new HttpError(422, 'El nombre completo debe tener entre 3 y 80 caracteres.');
    user.fullName = fullName;
  }
  if (body.phone !== undefined) {
    const phone = normalizePhone(body.phone);
    if (!isValidPhone(phone)) throw new HttpError(422, 'Ingresa un número de teléfono válido.');
    user.phone = phone;
  }
  if (body.birthDate !== undefined) {
    if (!body.birthDate) user.birthDate = null;
    else {
      const d = new Date(body.birthDate);
      if (Number.isNaN(d.getTime())) throw new HttpError(422, 'Fecha de nacimiento inválida.');
      if (d.getTime() > Date.now()) throw new HttpError(422, 'La fecha de nacimiento no puede estar en el futuro.');
      user.birthDate = d;
    }
  }
  if (body.gender !== undefined) {
    if (!GENDERS.includes(body.gender)) throw new HttpError(422, 'Género inválido.');
    user.gender = body.gender;
  }
  if (body.position !== undefined) user.position = String(body.position).trim().slice(0, 80);
  if (body.department !== undefined) user.department = String(body.department).trim().slice(0, 80);
  if (body.accountStatus !== undefined) {
    if (!ACCOUNT_STATUSES.includes(body.accountStatus)) throw new HttpError(422, 'Estado de cuenta inválido.');
    user.accountStatus = body.accountStatus;
    if (body.accountStatus === 'approved' && !wasApproved) {
      user.approvedBy = req.user._id;
      user.approvedAt = new Date();
      if (body.enabled === undefined) user.enabled = true;
    }
  }
  if (body.enabled !== undefined) user.enabled = Boolean(body.enabled);
  if (body.password) {
    if (String(body.password).length < 8) throw new HttpError(422, 'La nueva contraseña debe tener al menos 8 caracteres.');
    if (String(body.password).length > 128) throw new HttpError(422, 'La nueva contraseña es demasiado larga.');
    user.passwordHash = await bcrypt.hash(String(body.password), 10);
    passwordChanged = true;
  }

  // Si se aprueba desde la edición, resolver la solicitud pendiente.
  if (user.accountStatus === 'approved' && !wasApproved) {
    const pendingReq = await RegistrationRequest.findOne({ user: user._id, status: 'pending' });
    if (pendingReq) {
      pendingReq.status = 'accepted';
      pendingReq.resolvedAt = new Date();
      pendingReq.resolvedBy = req.user._id;
      await pendingReq.save();
      if (io) {
        io.to(rooms.registration(user._id)).emit('registration:accepted', { requestId: String(pendingReq._id) });
        io.to(rooms.admins).emit('registration:resolved', { request: await buildRegistrationPayload(pendingReq._id) });
      }
    }
  }
  if (user.accountStatus === 'rejected' && wasApproved) {
    await RegistrationRequest.updateMany(
      { user: user._id, status: 'pending' },
      { $set: { status: 'denied', resolvedAt: new Date(), resolvedBy: req.user._id } }
    );
  }

  const shouldRevoke = passwordChanged || !user.enabled || user.accountStatus !== 'approved';
  if (shouldRevoke) {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.status = 'offline';
    user.lastSeen = new Date();
  }
  await user.save();

  if (shouldRevoke) {
    await forceLogout(io, user._id, passwordChanged ? 'password_changed' : user.enabled ? 'status_changed' : 'disabled');
    if (io) io.emit('presence:offline', { userId: String(user._id), status: 'offline', lastSeen: user.lastSeen });
  }
  if (profileTouched && io) {
    const convs = await Conversation.find({ members: user._id }, '_id');
    await Promise.all(convs.map((c) => emitConversationUpdate(io, c._id)));
  }
  res.json({ user: serializeUser(user), message: 'Usuario actualizado correctamente.' });
});

export const disableUser = asyncHandler(async (req, res) => {
  const user = await findRegularUser(req.params.id);
  user.enabled = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.status = 'offline';
  user.lastSeen = new Date();
  await user.save();
  const io = getIO();
  await forceLogout(io, user._id, 'disabled');
  if (io) io.emit('presence:offline', { userId: String(user._id), status: 'offline', lastSeen: user.lastSeen });
  res.json({ user: serializeUser(user), message: 'Usuario deshabilitado. Su sesión activa fue cerrada.' });
});

export const enableUser = asyncHandler(async (req, res) => {
  const user = await findRegularUser(req.params.id);
  if (user.accountStatus !== 'approved') throw new HttpError(400, 'Solo se pueden habilitar usuarios aprobados.');
  if (user.enabled) throw new HttpError(400, 'El usuario ya está habilitado.');
  user.enabled = true;
  await user.save();
  res.json({ user: serializeUser(user), message: 'Usuario habilitado. Ya puede iniciar sesión.' });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const user = await findRegularUser(req.params.id);
  const io = getIO();
  const uid = String(user._id);
  const now = new Date();

  await RegistrationRequest.updateMany(
    { user: user._id, status: 'pending' },
    { $set: { status: 'denied', resolvedAt: now, resolvedBy: req.user._id } }
  );

  const convs = await Conversation.find({ members: user._id });
  const doomedConvIds = [];
  for (const conv of convs) {
    conv.members = conv.members.filter((m) => String(m) !== uid);
    conv.admins = (conv.admins || []).filter((m) => String(m) !== uid);
    conv.archivedBy = (conv.archivedBy || []).filter((m) => String(m) !== uid);
    conv.mutedBy = (conv.mutedBy || []).filter((m) => String(m) !== uid);
    conv.blockedBy = (conv.blockedBy || []).filter((m) => String(m) !== uid);
    conv.clearedAt?.delete?.(uid);
    conv.lastReadAt?.delete?.(uid);
    // Un chat directo necesita dos miembros y un equipo al menos uno; si no, se elimina por completo.
    const doomed = conv.type === 'direct' ? conv.members.length < 2 : conv.members.length === 0;
    if (doomed) {
      doomedConvIds.push(conv._id);
      continue;
    }
    if (conv.type === 'group' && conv.members.length > 0 && conv.admins.length === 0) conv.admins = [conv.members[0]];
    await conv.save();
    const room = rooms.conversation(conv._id);
    io?.in(rooms.user(uid)).socketsLeave(room);
    await emitConversationUpdate(io, conv._id);
  }

  // Conversaciones huérfanas: borrar mensajes, adjuntos y archivos físicos que ya nadie referencia.
  if (doomedConvIds.length) {
    const doomedAtts = await Attachment.find({ conversation: { $in: doomedConvIds } }).select('_id storagePath');
    const storagePaths = [...new Set(doomedAtts.map((a) => a.storagePath).filter(Boolean))];
    await Attachment.deleteMany({ conversation: { $in: doomedConvIds } });
    await Message.deleteMany({ conversation: { $in: doomedConvIds } });
    await Conversation.deleteMany({ _id: { $in: doomedConvIds } });
    for (const sp of storagePaths) {
      const stillUsed = await Attachment.exists({ storagePath: sp, removed: { $ne: true } });
      if (!stillUsed) await fsp.rm(path.join(config.uploadsDir, sp), { force: true }).catch(() => {});
    }
    for (const cid of doomedConvIds) {
      io?.to(rooms.user(uid)).socketsLeave(rooms.conversation(cid));
      io?.to(rooms.conversation(cid)).emit('conversation:removed', { conversationId: String(cid) });
    }
  }

  const avatar = user.avatarUrl;
  await User.deleteOne({ _id: user._id });
  safeUnlinkUploadUrl(avatar);

  await forceLogout(io, uid, 'deleted');
  if (io) io.emit('presence:offline', { userId: uid, status: 'offline', lastSeen: now });
  res.json({ ok: true, message: 'Usuario eliminado correctamente.' });
});

export const listLogins = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 200);
  const match = {};
  const username = String(req.query.username || '').trim();
  if (username) match.username = new RegExp(escapeRegex(username), 'i');
  if (req.query.success === 'true' || req.query.success === 'false') match.success = req.query.success === 'true';
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00`) : null;
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999`) : null;
  if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
    match.timestamp = {};
    if (from && !Number.isNaN(from.getTime())) match.timestamp.$gte = from;
    if (to && !Number.isNaN(to.getTime())) match.timestamp.$lte = to;
  }

  const tz = config.appTimezone || 'UTC';
  const [logs, total, daily, users, successCount, failedCount, successUsers] = await Promise.all([
    LoginLog.find(match)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'username fullName avatarUrl role accountStatus enabled'),
    LoginLog.countDocuments(match),
    LoginLog.aggregate([
      { $match: { ...match, success: true } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp', timezone: tz } },
            username: '$username',
          },
          count: { $sum: 1 },
          fullName: { $last: '$fullName' },
        },
      },
      { $sort: { '_id.date': -1, count: -1 } },
      { $limit: 1000 },
    ]),
    LoginLog.distinct('username'),
    LoginLog.countDocuments({ ...match, success: true }),
    LoginLog.countDocuments({ ...match, success: false }),
    LoginLog.distinct('username', { ...match, success: true }),
  ]);

  res.json({
    logs: logs.map((l) => ({
      _id: String(l._id),
      username: l.username || l.user?.username || '',
      fullName: l.user?.fullName || l.fullName || '',
      user: l.user ? { _id: idOf(l.user), username: l.user.username, fullName: l.user.fullName, avatarUrl: l.user.avatarUrl || '', exists: true } : null,
      timestamp: l.timestamp,
      ip: l.ip,
      userAgent: l.userAgent,
      success: l.success,
      reason: l.reason || '',
    })),
    daily: daily.map((d) => ({ date: d._id.date, username: d._id.username, fullName: d.fullName || '', count: d.count })),
    filterUsers: users.filter(Boolean).sort(),
    stats: { total, success: successCount, failed: failedCount, successUsers: successUsers.filter(Boolean).length },
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    timezone: tz,
  });
});

export const listFiles = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const filter = { uploadStatus: 'complete', removed: { $ne: true } };
  if (req.query.category && FILE_CATEGORIES.includes(String(req.query.category))) filter.category = String(req.query.category);
  if (req.query.uploadedBy && mongoose.isValidObjectId(req.query.uploadedBy)) filter.uploadedBy = req.query.uploadedBy;
  const q = String(req.query.q || '').trim();
  if (q) filter.filename = new RegExp(escapeRegex(q), 'i');
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00`) : null;
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999`) : null;
  if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
    filter.createdAt = {};
    if (from && !Number.isNaN(from.getTime())) filter.createdAt.$gte = from;
    if (to && !Number.isNaN(to.getTime())) filter.createdAt.$lte = to;
  }

  const base = { uploadStatus: 'complete', removed: { $ne: true } };
  const [docs, total, byCategory, byUser] = await Promise.all([
    Attachment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('uploadedBy', 'username fullName avatarUrl email department')
      .populate('conversation', 'type name members'),
    Attachment.countDocuments(filter),
    Attachment.aggregate([
      { $match: base },
      { $group: { _id: '$category', count: { $sum: 1 }, totalSize: { $sum: '$size' } } },
      { $sort: { count: -1 } },
    ]),
    Attachment.aggregate([
      { $match: base },
      { $group: { _id: '$uploadedBy', count: { $sum: 1 }, totalSize: { $sum: '$size' } } },
      { $sort: { count: -1 } },
      { $limit: 30 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
      { $project: { count: 1, totalSize: 1, username: '$user.username', fullName: '$user.fullName', avatarUrl: '$user.avatarUrl' } },
    ]),
  ]);

  const totalSize = byCategory.reduce((acc, c) => acc + (c.totalSize || 0), 0);
  const totalCount = byCategory.reduce((acc, c) => acc + (c.count || 0), 0);

  res.json({
    files: docs.map((d) => ({
      ...serializeAttachment(d),
      originalName: d.filename,
      messageId: idOf(d.message),
      uploadedBy: d.uploadedBy
        ? { _id: idOf(d.uploadedBy), username: d.uploadedBy.username, fullName: d.uploadedBy.fullName, avatarUrl: d.uploadedBy.avatarUrl || '', email: d.uploadedBy.email || '', department: d.uploadedBy.department || '' }
        : null,
      uploadedById: idOf(d.uploadedBy),
      conversation: d.conversation ? { _id: idOf(d.conversation), type: d.conversation.type, name: d.conversation.name || '' } : null,
      createdAt: d.createdAt,
    })),
    summary: {
      totalCount,
      totalSize,
      byCategory: FILE_CATEGORIES.map((cat) => {
        const found = byCategory.find((c) => c._id === cat);
        return { category: cat, count: found?.count || 0, totalSize: found?.totalSize || 0 };
      }),
      byUser: byUser.map((u) => ({ userId: String(u._id), username: u.username || 'eliminado', fullName: u.fullName || 'Usuario eliminado', avatarUrl: u.avatarUrl || '', count: u.count, totalSize: u.totalSize })),
    },
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const moderateDeleteFile = asyncHandler(async (req, res) => {
  ensureId(req.params.id, 'Archivo');
  const att = await Attachment.findById(req.params.id);
  if (!att || att.removed) throw new HttpError(404, 'Archivo no encontrado.');
  const storagePath = att.storagePath;
  const removedAt = new Date();
  const related = await Attachment.find(storagePath ? { storagePath } : { _id: att._id });
  const ids = related.map((r) => r._id);
  await Attachment.updateMany({ _id: { $in: ids } }, { $set: { removed: true, removedBy: req.user._id, removedAt } });
  if (storagePath) await fsp.rm(attachmentAbsolutePath(att), { force: true }).catch(() => {});
  const messageIds = await Message.find({ attachments: { $in: ids } }).distinct('_id');
  const io = getIO();
  if (io) await Promise.all(messageIds.map((mid) => emitMessageUpdate(io, mid)));
  res.json({ ok: true, removed: ids.length, message: 'Archivo eliminado por moderación. Las copias reenviadas también fueron bloqueadas.' });
});
