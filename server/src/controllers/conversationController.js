import mongoose from 'mongoose';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { Attachment } from '../models/Attachment.js';
import {
  emitConversationUpdate,
  joinUserSocketsToConversation,
  removeUserSocketsFromConversation,
} from '../services/chatService.js';
import { receiveImageUpload, safeUnlinkUploadUrl } from '../services/fileService.js';
import {
  idOf, serializeConversation, serializeMessage, serializeAttachment,
} from '../utils/serializers.js';
import { isHexColor } from '../utils/validation.js';
import { getIO, rooms } from '../utils/io.js';
import { HttpError, asyncHandler } from '../utils/asyncHandler.js';

function ensureObjectId(id, label = 'identificador') {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, `${label} inválido.`);
}

async function getMembership(conversationId, userId) {
  ensureObjectId(conversationId, 'Conversación');
  const conv = await Conversation.findById(conversationId);
  if (!conv) throw new HttpError(404, 'Conversación no encontrada.');
  if (!conv.members.map(idOf).includes(String(userId))) {
    throw new HttpError(403, 'No perteneces a esta conversación.', 'NOT_MEMBER');
  }
  return conv;
}

function isGroupAdmin(conv, userId) {
  return conv.admins.map(idOf).includes(String(userId));
}

async function populateMessages(query) {
  return query
    .populate('sender', 'username fullName avatarUrl')
    .populate('attachments')
    .populate({
      path: 'replyTo',
      select: 'text type deletedForAll deletedFor attachments createdAt sender',
      populate: [{ path: 'sender', select: 'username fullName' }, { path: 'attachments', select: 'filename' }],
    });
}

export const listConversations = asyncHandler(async (req, res) => {
  const convs = await Conversation.find({ members: req.userId }).sort({ lastActivityAt: -1, updatedAt: -1 });
  const conversations = (await Promise.all(convs.map((c) => serializeConversation(c, req.userId)))).filter(Boolean);
  conversations.sort((a, b) => new Date(b.lastActivityAt || 0) - new Date(a.lastActivityAt || 0));
  res.json({ conversations });
});

export const createConversation = asyncHandler(async (req, res) => {
  const io = getIO();
  const type = req.body.type === 'group' ? 'group' : 'direct';

  if (type === 'direct') {
    const targetId = String(req.body.userId || '');
    ensureObjectId(targetId, 'Usuario');
    if (targetId === req.userId) throw new HttpError(400, 'No puedes iniciar un chat contigo mismo.');
    const target = await User.findOne({ _id: targetId, role: 'user', accountStatus: 'approved', enabled: true });
    if (!target) throw new HttpError(404, 'Usuario no disponible para chatear.');

    let conv = await Conversation.findOne({ type: 'direct', members: { $all: [req.userId, targetId], $size: 2 } });
    if (conv) {
      conv.archivedBy = (conv.archivedBy || []).filter((id) => String(id) !== req.userId);
      await conv.save();
    } else {
      conv = await Conversation.create({
        type: 'direct', members: [req.userId, targetId], createdBy: req.userId, lastActivityAt: new Date(),
      });
    }
    joinUserSocketsToConversation(io, conv._id, req.userId);
    joinUserSocketsToConversation(io, conv._id, targetId);
    await emitConversationUpdate(io, conv._id);
    const payload = await serializeConversation(conv, req.userId);
    return res.status(conv ? 200 : 201).json({ conversation: payload });
  }

  const name = String(req.body.name || '').trim();
  if (name.length < 2 || name.length > 80) throw new HttpError(422, 'El nombre del equipo debe tener entre 2 y 80 caracteres.');
  const rawIds = Array.isArray(req.body.memberIds) ? req.body.memberIds.map(String) : [];
  const ids = [...new Set([req.userId, ...rawIds])].filter((id) => mongoose.isValidObjectId(id));
  if (ids.length < 2) throw new HttpError(422, 'Selecciona al menos un miembro para crear el equipo.');
  const users = await User.find({ _id: { $in: ids }, role: 'user', accountStatus: 'approved', enabled: true }, '_id');
  if (users.length !== ids.length) throw new HttpError(422, 'Uno o más miembros no están disponibles.');
  const icon = /^[a-z0-9_]{1,32}$/.test(String(req.body.icon || '')) ? req.body.icon : 'groups';
  const color = isHexColor(req.body.color) ? req.body.color : '#1f8a8a';
  const conv = await Conversation.create({
    type: 'group', name, members: ids, admins: [req.userId], createdBy: req.userId, icon, color, lastActivityAt: new Date(),
  });
  for (const id of ids) joinUserSocketsToConversation(io, conv._id, id);
  await emitConversationUpdate(io, conv._id);
  const payload = await serializeConversation(conv, req.userId);
  res.status(201).json({ conversation: payload });
});

export const updateGroup = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  if (conv.type !== 'group') throw new HttpError(400, 'Solo los equipos se pueden editar.');
  if (!isGroupAdmin(conv, req.userId)) throw new HttpError(403, 'Solo los administradores del equipo pueden editarlo.');
  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (name.length < 2 || name.length > 80) throw new HttpError(422, 'El nombre del equipo debe tener entre 2 y 80 caracteres.');
    conv.name = name;
  }
  if (req.body.icon !== undefined && /^[a-z0-9_]{1,32}$/.test(String(req.body.icon))) conv.icon = req.body.icon;
  if (req.body.color !== undefined && isHexColor(req.body.color)) conv.color = req.body.color;
  await conv.save();
  await emitConversationUpdate(getIO(), conv._id);
  res.json({ conversation: await serializeConversation(conv, req.userId), message: 'Equipo actualizado.' });
});

export const uploadGroupAvatar = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  if (conv.type !== 'group') throw new HttpError(400, 'Solo los equipos tienen foto grupal.');
  if (!isGroupAdmin(conv, req.userId)) throw new HttpError(403, 'Solo los administradores del equipo pueden cambiar la foto.');
  const uploaded = await receiveImageUpload(req, { subdir: 'group-avatars', prefix: `group-${conv._id}` });
  const old = conv.avatarUrl;
  conv.avatarUrl = uploaded.url;
  await conv.save();
  if (old && old !== uploaded.url) safeUnlinkUploadUrl(old);
  await emitConversationUpdate(getIO(), conv._id);
  res.json({ conversation: await serializeConversation(conv, req.userId), avatarUrl: uploaded.url, message: 'Foto del equipo actualizada.' });
});

export const addMembers = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  if (conv.type !== 'group') throw new HttpError(400, 'Solo los equipos permiten agregar miembros.');
  if (!isGroupAdmin(conv, req.userId)) throw new HttpError(403, 'Solo los administradores del equipo pueden agregar miembros.');
  const rawIds = Array.isArray(req.body.userIds) ? req.body.userIds.map(String) : [];
  const current = new Set(conv.members.map(idOf));
  const newIds = [...new Set(rawIds)].filter((id) => mongoose.isValidObjectId(id) && !current.has(id));
  if (!newIds.length) throw new HttpError(422, 'Selecciona al menos un usuario nuevo.');
  const users = await User.find({ _id: { $in: newIds }, role: 'user', accountStatus: 'approved', enabled: true }, '_id');
  if (users.length !== newIds.length) throw new HttpError(422, 'Uno o más usuarios no están disponibles.');
  conv.members.push(...newIds);
  await conv.save();
  const io = getIO();
  for (const id of newIds) joinUserSocketsToConversation(io, conv._id, id);
  await emitConversationUpdate(io, conv._id);
  res.json({ conversation: await serializeConversation(conv, req.userId), message: 'Miembros agregados.' });
});

export const removeMember = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  if (conv.type !== 'group') throw new HttpError(400, 'Solo los equipos permiten quitar miembros.');
  const targetId = String(req.params.userId);
  if (!conv.members.map(idOf).includes(targetId)) throw new HttpError(404, 'El usuario no es miembro del equipo.');
  const selfLeaving = targetId === req.userId;
  if (!selfLeaving && !isGroupAdmin(conv, req.userId)) throw new HttpError(403, 'Solo los administradores pueden quitar a otros miembros.');
  conv.members = conv.members.filter((id) => String(id) !== targetId);
  conv.admins = conv.admins.filter((id) => String(id) !== targetId);
  if (conv.members.length > 0 && conv.admins.length === 0) conv.admins = [conv.members[0]];
  await conv.save();
  const io = getIO();
  removeUserSocketsFromConversation(io, conv._id, targetId);
  await emitConversationUpdate(io, conv._id);
  io.to(rooms.user(targetId)).emit('conversation:removed', { conversationId: String(conv._id) });
  res.json({ message: selfLeaving ? 'Has salido del equipo.' : 'Miembro eliminado del equipo.' });
});

export const setAdmin = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  if (conv.type !== 'group') throw new HttpError(400, 'Solo los equipos tienen administradores.');
  if (!isGroupAdmin(conv, req.userId)) throw new HttpError(403, 'Solo los administradores pueden cambiar roles.');
  const targetId = String(req.body.userId || '');
  const action = req.body.action === 'remove' ? 'remove' : 'add';
  if (!conv.members.map(idOf).includes(targetId)) throw new HttpError(404, 'El usuario no es miembro del equipo.');
  const admins = new Set(conv.admins.map(idOf));
  if (action === 'add') admins.add(targetId);
  else {
    admins.delete(targetId);
    if (admins.size === 0) throw new HttpError(400, 'El equipo debe conservar al menos un administrador.');
  }
  conv.admins = [...admins];
  await conv.save();
  await emitConversationUpdate(getIO(), conv._id);
  res.json({ conversation: await serializeConversation(conv, req.userId) });
});

export const updateFlags = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  const uid = req.userId;
  const apply = (field, value) => {
    const list = new Set((conv[field] || []).map(idOf));
    if (value) list.add(uid);
    else list.delete(uid);
    conv[field] = [...list];
  };
  if (typeof req.body.archived === 'boolean') apply('archivedBy', req.body.archived);
  if (typeof req.body.muted === 'boolean') apply('mutedBy', req.body.muted);
  if (typeof req.body.blocked === 'boolean') {
    if (conv.type !== 'direct') throw new HttpError(400, 'Solo se puede bloquear en chats individuales.');
    if (req.body.blocked && !conv.members.map(idOf).includes(uid)) throw new HttpError(400, 'No puedes bloquear este chat.');
    if (req.body.blocked) {
      const others = conv.members.map(idOf).filter((id) => id !== uid);
      const stillThere = await User.countDocuments({ _id: { $in: others }, enabled: true, accountStatus: 'approved' });
      if (!stillThere && req.body.blocked) throw new HttpError(400, 'El contacto ya no está disponible.');
    }
    apply('blockedBy', req.body.blocked);
  }
  await conv.save();
  const io = getIO();
  await emitConversationUpdate(io, conv._id, [uid]);
  res.json({ conversation: await serializeConversation(conv, uid), message: 'Conversación actualizada.' });
});

export const clearChat = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  const now = new Date();
  conv.clearedAt.set(req.userId, now);
  conv.lastReadAt.set(req.userId, now);
  await conv.save();
  const io = getIO();
  await emitConversationUpdate(io, conv._id, [req.userId]);
  res.json({ ok: true, message: 'Chat vaciado para ti.' });
});

export const getMessages = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 60);
  const clearedAt = conv.clearedAt?.get?.(req.userId) || null;
  const base = { conversation: conv._id, deletedFor: { $ne: req.userId } };
  if (clearedAt) base.createdAt = { $gt: clearedAt };

  if (req.query.around) {
    ensureObjectId(req.query.around, 'Mensaje');
    const anchor = await Message.findOne({ _id: req.query.around, conversation: conv._id, deletedFor: { $ne: req.userId } });
    if (!anchor) throw new HttpError(404, 'Mensaje no encontrado.');
    const half = Math.min(limit, 25);
    const olderDocs = await populateMessages(
      Message.find({ ...base, _id: { $ne: anchor._id }, $or: [{ createdAt: { $lt: anchor.createdAt } }, { createdAt: anchor.createdAt, _id: { $lt: anchor._id } }] })
        .sort({ createdAt: -1, _id: -1 })
        .limit(half)
    );
    const newerDocs = await populateMessages(
      Message.find({ ...base, _id: { $ne: anchor._id }, $or: [{ createdAt: { $gt: anchor.createdAt } }, { createdAt: anchor.createdAt, _id: { $gt: anchor._id } }] })
        .sort({ createdAt: 1, _id: 1 })
        .limit(half)
    );
    const hasMoreOlder = olderDocs.length === half;
    const hasMoreNewer = newerDocs.length === half;
    const all = [...olderDocs.reverse(), anchor, ...newerDocs];
    const messages = all.map((m) => serializeMessage(m, req.userId)).filter(Boolean);
    return res.json({ messages, hasMore: hasMoreOlder, hasMoreNewer, anchorId: String(anchor._id), nextCursor: messages[0]?._id || null });
  }

  const query = { ...base };
  if (req.query.before) {
    ensureObjectId(req.query.before, 'Cursor');
    const anchor = await Message.findOne({ _id: req.query.before, conversation: conv._id }).select('createdAt');
    if (!anchor) throw new HttpError(400, 'Cursor de paginación inválido.');
    const and = [{ $or: [{ createdAt: { $lt: anchor.createdAt } }, { createdAt: anchor.createdAt, _id: { $lt: anchor._id } }] }];
    if (query.createdAt) and.push({ createdAt: query.createdAt });
    delete query.createdAt;
    query.$and = and;
  }
  const docs = await populateMessages(Message.find(query).sort({ createdAt: -1, _id: -1 }).limit(limit + 1));
  const hasMore = docs.length > limit;
  const slice = docs.slice(0, limit).reverse();
  const messages = slice.map((m) => serializeMessage(m, req.userId)).filter(Boolean);
  res.json({
    messages,
    hasMore,
    nextCursor: hasMore ? messages[0]?._id || null : null,
  });
});

export const searchMessages = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ results: [] });
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(escaped, 'i');
  const clearedAt = conv.clearedAt?.get?.(req.userId) || null;
  const query = {
    conversation: conv._id,
    deletedForAll: { $ne: true },
    deletedFor: { $ne: req.userId },
    text: rx,
  };
  if (clearedAt) query.createdAt = { $gt: clearedAt };
  const docs = await populateMessages(Message.find(query).sort({ createdAt: -1 }).limit(60));
  const results = docs.map((m) => serializeMessage(m, req.userId)).filter(Boolean);
  res.json({ results });
});

export const getMedia = asyncHandler(async (req, res) => {
  const conv = await getMembership(req.params.id, req.userId);
  const clearedAt = conv.clearedAt?.get?.(req.userId) || null;
  const msgQuery = { conversation: conv._id, deletedForAll: { $ne: true }, deletedFor: { $ne: req.userId } };
  if (clearedAt) msgQuery.createdAt = { $gt: clearedAt };
  const messageIds = await Message.find(msgQuery).distinct('_id');
  const attQuery = { conversation: conv._id, message: { $in: messageIds }, removed: { $ne: true }, uploadStatus: 'complete' };
  if (req.query.category && ['imagen', 'video', 'audio', 'documento', 'comprimido', 'ejecutable', 'otro'].includes(req.query.category)) {
    attQuery.category = req.query.category;
  }
  const docs = await Attachment.find(attQuery).sort({ createdAt: -1 }).limit(300);
  const files = docs.map((a) => ({ ...serializeAttachment(a), messageId: idOf(a.message), createdAt: a.createdAt }));
  res.json({ files });
});
