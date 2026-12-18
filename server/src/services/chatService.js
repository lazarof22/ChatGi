import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { rooms } from '../utils/io.js';
import { idOf, serializeConversation, serializeMessageById } from '../utils/serializers.js';

export async function emitConversationUpdate(io, conversationId, onlyUserIds = null) {
  if (!io) return;
  const conv = await Conversation.findById(conversationId);
  if (!conv) return;
  const targets = onlyUserIds ? onlyUserIds.map(String) : conv.members.map(idOf);
  const unique = [...new Set(targets)];
  await Promise.all(
    unique.map(async (uid) => {
      const payload = await serializeConversation(conv, uid);
      io.to(rooms.user(uid)).emit('conversation:update', { conversation: payload });
    })
  );
}

export async function emitMessageUpdate(io, messageId) {
  if (!io) return;
  const message = await serializeMessageById(messageId, null);
  if (!message) return;
  io.to(rooms.conversation(message.conversation)).emit('message:update', { message });
}

export function recomputeStatus(message, memberIds) {
  const senderId = idOf(message.sender);
  const others = memberIds.map(String).filter((id) => id !== senderId);
  if (others.length === 0) {
    message.status = 'sent';
    return message.status;
  }
  const read = new Set((message.readBy || []).map(idOf));
  const delivered = new Set((message.deliveredTo || []).map(idOf));
  if (others.every((id) => read.has(id))) message.status = 'read';
  else if (others.every((id) => delivered.has(id))) message.status = 'delivered';
  else message.status = 'sent';
  return message.status;
}

export function joinUserSocketsToConversation(io, conversationId, userId) {
  if (!io) return;
  io.in(rooms.user(userId)).socketsJoin(rooms.conversation(conversationId));
}

export function removeUserSocketsFromConversation(io, conversationId, userId) {
  if (!io) return;
  io.in(rooms.user(userId)).socketsLeave(rooms.conversation(conversationId));
}

/**
 * Cuando un usuario se conecta, marca como entregados los mensajes que tenía pendientes.
 */
export async function markPendingDeliveredForUser(io, userId) {
  const uid = String(userId);
  const conversations = await Conversation.find({ members: userId }, '_id members');
  if (!conversations.length) return;
  const map = new Map(conversations.map((c) => [String(c._id), c]));
  const pending = await Message.find({
    conversation: { $in: conversations.map((c) => c._id) },
    sender: { $ne: userId },
    deliveredTo: { $ne: userId },
    deletedForAll: { $ne: true },
  }).limit(1000);

  for (const msg of pending) {
    const conv = map.get(String(msg.conversation));
    if (!conv) continue;
    const delivered = new Set((msg.deliveredTo || []).map(idOf));
    delivered.add(uid);
    msg.deliveredTo = [...delivered];
    recomputeStatus(msg, conv.members.map(idOf));
    await msg.save();
    await emitMessageUpdate(io, msg._id);
  }
}
