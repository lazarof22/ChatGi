import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { Attachment } from '../models/Attachment.js';
import { RegistrationRequest } from '../models/RegistrationRequest.js';
import { socketAuthenticate } from '../middleware/auth.js';
import { setIO, rooms, getIO } from '../utils/io.js';
import { recomputeStatus, markPendingDeliveredForUser, emitConversationUpdate, emitMessageUpdate } from '../services/chatService.js';
import { serializeMessageById, idOf, serializeAttachment } from '../utils/serializers.js';
import { config } from '../config.js';

const userSockets = new Map(); // userId -> Set(socketId)

function addSocket(uid, socketId) {
  if (!userSockets.has(uid)) userSockets.set(uid, new Set());
  userSockets.get(uid).add(socketId);
  return userSockets.get(uid).size;
}
function removeSocket(uid, socketId) {
  const set = userSockets.get(uid);
  if (!set) return 0;
  set.delete(socketId);
  if (set.size === 0) userSockets.delete(uid);
  return set.size;
}
function fail(message, code = 'ERROR') {
  const e = new Error(message);
  e.code = code;
  return e;
}

export function initSockets(io) {
  setIO(io);
  io.use(socketAuthenticate);

  io.on('connection', async (socket) => {
    // ---- Solicitud de registro en espera (cliente anónimo con waitToken) ----
    if (socket.data.registrationUserId) {
      const rid = socket.data.registrationUserId;
      socket.join(rooms.registration(rid));
      // Al reconectar, informar el estado actual de la solicitud (pendiente / aceptada / denegada).
      try {
        const pendingReq = await RegistrationRequest.findOne({ user: rid, status: 'pending' }).sort({ createdAt: -1 });
        if (pendingReq) {
          socket.emit('registration:pending', { requestId: String(pendingReq._id) });
        } else {
          const lastReq = await RegistrationRequest.findOne({ user: rid }).sort({ createdAt: -1 });
          if (lastReq?.status === 'accepted') socket.emit('registration:accepted', { requestId: String(lastReq._id) });
          else if (lastReq?.status === 'denied') socket.emit('registration:denied', { requestId: String(lastReq._id) });
        }
      } catch (err) {
        console.error('[registration status]', err.message);
      }
      return;
    }

    const user = socket.data.user;
    const uid = String(user._id);
    const role = user.role;
    socket.data.userId = uid;
    socket.data.typing = new Set();

    if (role === 'admin') {
      socket.join(rooms.admins);
    } else {
      socket.join(rooms.user(uid));
      try {
        const convs = await Conversation.find({ members: user._id }, '_id');
        for (const c of convs) socket.join(rooms.conversation(c._id));
      } catch (err) {
        console.error('[socket join convs]', err.message);
      }
      const count = addSocket(uid, socket.id);
      if (count === 1) {
        try {
          const now = new Date();
          await User.updateOne({ _id: uid }, { $set: { status: 'online', lastSeen: now } });
          io.emit('presence:online', { userId: uid, status: 'online', lastSeen: now });
          markPendingDeliveredForUser(io, uid).catch((e) => console.error('[delivered-offline]', e.message));
        } catch (err) {
          console.error('[presence online]', err.message);
        }
      }
    }

    const reply = (ack, data) => {
      if (typeof ack === 'function') ack(data);
    };

    const wrap = (fn) => async (payload, ack) => {
      try {
        const result = await fn(payload || {}, socket, io);
        reply(ack, result);
      } catch (err) {
        if (!err.status) console.error(`[socket] ${err.message}`);
        reply(ack, { ok: false, error: err.message || 'Ocurrió un error.', code: err.code || 'ERROR' });
      }
    };

    socket.on('message:send', wrap(async (payload, s, ioServer) => {
      if (role !== 'user') throw fail('El administrador no usa el chat de usuarios.', 'ADMIN_NO_CHAT');
      const conversationId = String(payload.conversationId || '');
      if (!mongoose.isValidObjectId(conversationId)) throw fail('Conversación inválida.');
      const conv = await Conversation.findById(conversationId);
      if (!conv) throw fail('Conversación no encontrada.', 'NOT_FOUND');
      if (!conv.members.map(idOf).includes(uid)) throw fail('No perteneces a esta conversación.', 'NOT_MEMBER');

      if (conv.type === 'direct') {
        if (conv.blockedBy.map(idOf).includes(uid)) throw fail('Has bloqueado a este contacto. Desbloquéalo para enviar mensajes.', 'BLOCKED');
        const others = conv.members.map(idOf).filter((id) => id !== uid);
        if (conv.blockedBy.map(idOf).some((id) => id !== uid)) throw fail('No puedes enviar mensajes a este contacto.', 'BLOCKED');
        const other = await User.findOne({ _id: { $in: others }, role: 'user', accountStatus: 'approved', enabled: true }, '_id');
        if (!other) throw fail('El contacto ya no está disponible.', 'UNAVAILABLE');
      }

      const text = String(payload.text || '').slice(0, config.maxMessageLength);
      const rawAtts = Array.isArray(payload.attachments) ? payload.attachments : [];
      const attIds = rawAtts.map((a) => (typeof a === 'string' ? a : a?.id)).filter((id) => mongoose.isValidObjectId(id));
      let atts = [];
      if (attIds.length) {
        atts = await Attachment.find({ _id: { $in: attIds }, uploadedBy: uid, uploadStatus: 'complete', removed: { $ne: true } });
        if (atts.length !== new Set(attIds).size) throw fail('Uno o más archivos no están listos o no te pertenecen.');
        for (const a of atts) {
          if (a.message) throw fail('Un archivo adjunto ya fue enviado en otro mensaje.');
          if (a.conversation && String(a.conversation) !== String(conv._id)) throw fail('Un archivo adjunto pertenece a otra conversación.');
        }
      }
      if (!text.trim() && atts.length === 0) throw fail('El mensaje está vacío.');
      if (atts.length === 0 && !text.trim()) throw fail('El mensaje está vacío.');

      let type = 'text';
      if (atts.length > 0) {
        if (atts.every((a) => a.category === 'audio')) type = 'audio';
        else if (atts.every((a) => a.category === 'imagen')) type = 'image';
        else type = 'file';
      }

      let replyTo = null;
      if (payload.replyTo && mongoose.isValidObjectId(payload.replyTo)) {
        const orig = await Message.findOne({ _id: payload.replyTo, conversation: conv._id });
        if (orig && !orig.deletedForAll && !(orig.deletedFor || []).map(idOf).includes(uid)) replyTo = orig._id;
      }

      const msg = await Message.create({
        conversation: conv._id, sender: uid, type, text: text.trim() ? text : '', attachments: atts.map((a) => a._id), replyTo,
      });
      if (atts.length) {
        await Attachment.updateMany({ _id: { $in: atts.map((a) => a._id) } }, { $set: { message: msg._id, conversation: conv._id } });
      }
      conv.lastMessage = msg._id;
      conv.lastActivityAt = msg.createdAt || new Date();
      await conv.save();

      const serialized = await serializeMessageById(msg._id, null);
      s.to(rooms.conversation(conv._id)).emit('typing:stop', {
        conversationId: String(conv._id), user: { _id: uid, fullName: user.fullName, username: user.username },
      });
      ioServer.to(rooms.conversation(conv._id)).emit('message:new', { message: serialized });
      await emitConversationUpdate(ioServer, conv._id);
      return { ok: true, message: serialized };
    }));

    socket.on('message:delivered', wrap(async (payload, s, ioServer) => {
      const ids = Array.isArray(payload.messageIds) ? payload.messageIds : payload.messageId ? [payload.messageId] : [];
      const valid = ids.filter((id) => mongoose.isValidObjectId(id));
      let count = 0;
      for (const id of valid) {
        const msg = await Message.findById(id);
        if (!msg || msg.sender.equals(uid) || msg.deletedForAll) continue;
        const conv = await Conversation.findById(msg.conversation, 'members');
        if (!conv || !conv.members.map(idOf).includes(uid)) continue;
        const delivered = new Set((msg.deliveredTo || []).map(idOf));
        if (delivered.has(uid)) continue;
        delivered.add(uid);
        msg.deliveredTo = [...delivered];
        recomputeStatus(msg, conv.members.map(idOf));
        await msg.save();
        await emitMessageUpdate(ioServer, msg._id);
        count += 1;
      }
      return { ok: true, updated: count };
    }));

    socket.on('message:read', wrap(async (payload, s, ioServer) => {
      const conversationId = String(payload.conversationId || '');
      if (!mongoose.isValidObjectId(conversationId)) throw fail('Conversación inválida.');
      const conv = await Conversation.findById(conversationId);
      if (!conv) throw fail('Conversación no encontrada.', 'NOT_FOUND');
      if (!conv.members.map(idOf).includes(uid)) throw fail('No perteneces a esta conversación.', 'NOT_MEMBER');

      const requestedIds = Array.isArray(payload.messageIds) ? payload.messageIds.filter((id) => mongoose.isValidObjectId(id)) : null;
      const query = { conversation: conv._id, sender: { $ne: uid }, readBy: { $ne: uid }, deletedForAll: { $ne: true }, deletedFor: { $ne: uid } };
      if (requestedIds) query._id = { $in: requestedIds };
      else {
        const cleared = conv.clearedAt?.get?.(uid);
        if (cleared) query.createdAt = { $gt: cleared };
      }
      const messages = await Message.find(query);
      const memberIds = conv.members.map(idOf);
      let newest = null;
      for (const msg of messages) {
        const delivered = new Set((msg.deliveredTo || []).map(idOf));
        delivered.add(uid);
        msg.deliveredTo = [...delivered];
        const read = new Set((msg.readBy || []).map(idOf));
        read.add(uid);
        msg.readBy = [...read];
        recomputeStatus(msg, memberIds);
        await msg.save();
        await emitMessageUpdate(ioServer, msg._id);
        if (!newest || msg.createdAt > newest) newest = msg.createdAt;
      }
      if (!requestedIds) {
        conv.lastReadAt.set(uid, new Date());
        await conv.save();
      } else if (newest) {
        const current = conv.lastReadAt?.get?.(uid) || new Date(0);
        if (newest > current) {
          conv.lastReadAt.set(uid, newest);
          await conv.save();
        }
      }
      if (messages.length || !requestedIds) await emitConversationUpdate(ioServer, conv._id, [uid]);
      return { ok: true, updated: messages.length };
    }));

    socket.on('message:edit', wrap(async (payload, s, ioServer) => {
      if (!mongoose.isValidObjectId(payload.messageId)) throw fail('Mensaje inválido.');
      const msg = await Message.findById(payload.messageId);
      if (!msg || msg.deletedForAll) throw fail('El mensaje ya no está disponible.', 'NOT_FOUND');
      if (String(msg.sender) !== uid) throw fail('Solo puedes editar tus propios mensajes.', 'FORBIDDEN');
      if (msg.type !== 'text') throw fail('Solo se pueden editar mensajes de texto.');
      const text = String(payload.text || '').slice(0, config.maxMessageLength);
      if (!text.trim()) throw fail('El mensaje no puede quedar vacío.');
      msg.text = text;
      msg.editedAt = new Date();
      await msg.save();
      await emitMessageUpdate(ioServer, msg._id);
      return { ok: true, message: await serializeMessageById(msg._id, null) };
    }));

    socket.on('message:delete', wrap(async (payload, s, ioServer) => {
      const ids = (Array.isArray(payload.messageIds) ? payload.messageIds : payload.messageId ? [payload.messageId] : []).filter((id) => mongoose.isValidObjectId(id));
      const forEveryone = Boolean(payload.forEveryone);
      if (!ids.length) throw fail('No se seleccionaron mensajes.');
      const removedForMe = [];
      const touchedConvs = new Set();
      for (const id of ids) {
        const msg = await Message.findById(id);
        if (!msg) continue;
        const conv = await Conversation.findById(msg.conversation, 'members');
        if (!conv || !conv.members.map(idOf).includes(uid)) continue;
        if (forEveryone) {
          if (String(msg.sender) !== uid) throw fail('Solo puedes eliminar para todos tus propios mensajes.', 'FORBIDDEN');
          if (msg.deletedForAll) continue;
          msg.deletedForAll = true;
          msg.text = '';
          msg.reactions = [];
          await msg.save();
          await emitMessageUpdate(ioServer, msg._id);
          touchedConvs.add(String(conv._id));
        } else {
          if ((msg.deletedFor || []).map(idOf).includes(uid)) continue;
          msg.deletedFor = [...new Set([...(msg.deletedFor || []).map(idOf), uid])];
          await msg.save();
          removedForMe.push(String(msg._id));
          touchedConvs.add(String(conv._id));
        }
      }
      for (const cid of touchedConvs) {
        await emitConversationUpdate(ioServer, cid, forEveryone ? null : [uid]);
      }
      if (removedForMe.length) {
        ioServer.to(rooms.user(uid)).emit('message:removed', { messageIds: removedForMe, forEveryone: false });
      }
      return { ok: true, deleted: forEveryone ? ids.length : removedForMe.length };
    }));

    socket.on('message:react', wrap(async (payload, s, ioServer) => {
      if (!mongoose.isValidObjectId(payload.messageId)) throw fail('Mensaje inválido.');
      const emoji = String(payload.emoji || '').trim();
      if (!emoji || emoji.length > 32) throw fail('Reacción inválida.');
      const msg = await Message.findById(payload.messageId);
      if (!msg || msg.deletedForAll) throw fail('El mensaje ya no está disponible.', 'NOT_FOUND');
      const conv = await Conversation.findById(msg.conversation, 'members');
      if (!conv || !conv.members.map(idOf).includes(uid)) throw fail('No perteneces a esta conversación.', 'NOT_MEMBER');
      if ((msg.deletedFor || []).map(idOf).includes(uid)) throw fail('El mensaje ya no está disponible.', 'NOT_FOUND');
      const reactions = (msg.reactions || []).map((r) => ({ user: idOf(r.user), emoji: r.emoji }));
      const idx = reactions.findIndex((r) => r.user === uid);
      if (idx >= 0 && reactions[idx].emoji === emoji) reactions.splice(idx, 1);
      else if (idx >= 0) reactions[idx].emoji = emoji;
      else reactions.push({ user: uid, emoji });
      msg.reactions = reactions;
      await msg.save();
      await emitMessageUpdate(ioServer, msg._id);
      return { ok: true, message: await serializeMessageById(msg._id, null) };
    }));

    socket.on('message:forward', wrap(async (payload, s, ioServer) => {
      const srcIds = (Array.isArray(payload.messageIds) ? payload.messageIds : payload.messageId ? [payload.messageId] : []).filter((id) => mongoose.isValidObjectId(id));
      const targetIds = (Array.isArray(payload.conversationIds) ? payload.conversationIds : []).filter((id) => mongoose.isValidObjectId(id));
      if (!srcIds.length || !targetIds.length) throw fail('Selecciona mensajes y conversaciones de destino.');
      const sources = [];
      for (const id of srcIds) {
        const msg = await Message.findById(id).populate('attachments');
        if (!msg || msg.deletedForAll) continue;
        if ((msg.deletedFor || []).map(idOf).includes(uid)) continue;
        const conv = await Conversation.findById(msg.conversation, 'members');
        if (!conv || !conv.members.map(idOf).includes(uid)) continue;
        sources.push(msg);
      }
      if (!sources.length) throw fail('No hay mensajes reenviables.');
      sources.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      let created = 0;
      const targetsDone = [];
      for (const targetId of [...new Set(targetIds.map(String))]) {
        if (targetId === '') continue;
        const target = await Conversation.findById(targetId);
        if (!target || !target.members.map(idOf).includes(uid)) continue;
        if (target.type === 'direct') {
          if (target.blockedBy.map(idOf).includes(uid) || target.blockedBy.map(idOf).some((x) => x !== uid)) continue;
        }
        let lastMsg = null;
        for (const src of sources) {
          const copies = [];
          for (const att of src.attachments || []) {
            if (!att || att.removed) continue;
            const copy = await Attachment.create({
              filename: att.filename, storedName: att.storedName, mimeType: att.mimeType, detectedMime: att.detectedMime, ext: att.ext,
              size: att.size, category: att.category, storagePath: att.storagePath, duration: att.duration, thumbnail: att.thumbnail,
              uploadedBy: uid, conversation: target._id, uploadStatus: 'complete', uploadMode: 'stream', totalChunks: 1, chunkSize: att.size,
              receivedChunks: [0], risky: att.risky, spoofedExtension: att.spoofedExtension, forwardedFrom: att._id,
            });
            copies.push(copy._id);
          }
          if (!src.text?.trim() && copies.length === 0) continue;
          let type = src.type;
          if (type === 'deleted') type = 'text';
          if (type === 'audio' && copies.length === 0) type = 'text';
          const msg = await Message.create({
            conversation: target._id, sender: uid, type, text: src.text || '', attachments: copies, forwarded: true, replyTo: null,
          });
          await Attachment.updateMany({ _id: { $in: copies } }, { $set: { message: msg._id } });
          lastMsg = msg;
          created += 1;
          const serialized = await serializeMessageById(msg._id, null);
          ioServer.to(rooms.conversation(target._id)).emit('message:new', { message: serialized });
        }
        if (lastMsg) {
          target.lastMessage = lastMsg._id;
          target.lastActivityAt = lastMsg.createdAt || new Date();
          await target.save();
          await emitConversationUpdate(ioServer, target._id);
          targetsDone.push(targetId);
        }
      }
      if (!created) throw fail('No se pudo reenviar: los destinos no están disponibles o el mensaje no tiene contenido.');
      return { ok: true, count: created, conversations: targetsDone };
    }));

    const typingHandler = (event) => wrap(async (payload) => {
      if (role !== 'user') return { ok: true };
      const cid = String(payload.conversationId || '');
      if (!mongoose.isValidObjectId(cid)) return { ok: true };
      const conv = await Conversation.findById(cid, 'members');
      if (!conv || !conv.members.map(idOf).includes(uid)) return { ok: true };
      if (event === 'typing:start') {
        socket.data.typing.add(cid);
        socket.to(rooms.conversation(cid)).emit('typing:start', {
          conversationId: cid, user: { _id: uid, fullName: user.fullName, username: user.username },
        });
      } else {
        socket.data.typing.delete(cid);
        socket.to(rooms.conversation(cid)).emit('typing:stop', {
          conversationId: cid, user: { _id: uid, fullName: user.fullName, username: user.username },
        });
      }
      return { ok: true };
    });
    socket.on('typing:start', typingHandler('typing:start'));
    socket.on('typing:stop', typingHandler('typing:stop'));

    socket.on('disconnect', async () => {
      if (role !== 'user') return;
      try {
        for (const cid of socket.data.typing || []) {
          socket.to(rooms.conversation(cid)).emit('typing:stop', {
            conversationId: cid, user: { _id: uid, fullName: user.fullName, username: user.username },
          });
        }
        const remaining = removeSocket(uid, socket.id);
        if (remaining === 0) {
          const now = new Date();
          await User.updateOne({ _id: uid }, { $set: { status: 'offline', lastSeen: now } });
          io.emit('presence:offline', { userId: uid, status: 'offline', lastSeen: now });
        }
      } catch (err) {
        console.error('[socket disconnect]', err.message);
      }
    });
  });
}

export { getIO };
