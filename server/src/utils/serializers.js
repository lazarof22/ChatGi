import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { Attachment } from '../models/Attachment.js';
import { RegistrationRequest } from '../models/RegistrationRequest.js';

export function idOf(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value._id) return String(value._id);
  return String(value);
}

export function serializeUser(user) {
  if (!user) return null;
  return {
    _id: idOf(user),
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl || '',
    phone: user.phone || '',
    birthDate: user.birthDate || null,
    gender: user.gender || '',
    position: user.position || '',
    department: user.department || '',
    role: user.role,
    accountStatus: user.accountStatus,
    enabled: user.enabled,
    status: user.status || 'offline',
    lastSeen: user.lastSeen || null,
    approvedAt: user.approvedAt || null,
    createdAt: user.createdAt || null,
  };
}

export function serializeMember(user) {
  if (!user) return null;
  return {
    _id: idOf(user),
    username: user.username,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl || '',
    phone: user.phone || '',
    email: user.email || '',
    birthDate: user.birthDate || null,
    gender: user.gender || '',
    position: user.position || '',
    department: user.department || '',
    status: user.status || 'offline',
    lastSeen: user.lastSeen || null,
  };
}

export function serializeAttachment(att) {
  if (!att) return null;
  return {
    _id: idOf(att),
    originalName: att.filename,
    mimeType: att.mimeType,
    ext: att.ext || '',
    size: att.size || 0,
    category: att.category || 'otro',
    duration: att.duration || 0,
    removed: Boolean(att.removed),
    risky: Boolean(att.risky),
    uploadedBy: idOf(att.uploadedBy),
    createdAt: att.createdAt || null,
  };
}

export function attachmentPreviewText(att) {
  if (!att) return 'Archivo';
  if (att.category === 'imagen') return 'Imagen';
  if (att.category === 'audio') return 'Mensaje de voz';
  if (att.category === 'video') return 'Video';
  return `Archivo: ${att.filename}`;
}

export function serializeMessage(doc, userId = null) {
  if (!doc) return null;
  const me = userId ? String(userId) : null;
  const deletedFor = (doc.deletedFor || []).map((u) => idOf(u));
  const sender = doc.sender && typeof doc.sender === 'object' && doc.sender._id ? doc.sender : null;
  const baseSender = sender
    ? { _id: idOf(sender), username: sender.username || 'usuario', fullName: sender.fullName || 'Usuario', avatarUrl: sender.avatarUrl || '' }
    : { _id: idOf(doc.sender), username: 'usuario', fullName: 'Usuario', avatarUrl: '' };

  const base = {
    _id: idOf(doc),
    conversation: idOf(doc.conversation),
    sender: baseSender,
    status: doc.status || 'sent',
    deliveredTo: (doc.deliveredTo || []).map((u) => idOf(u)),
    readBy: (doc.readBy || []).map((u) => idOf(u)),
    editedAt: doc.editedAt || null,
    deletedForAll: Boolean(doc.deletedForAll),
    deletedForMe: false,
    forwarded: Boolean(doc.forwarded),
    createdAt: doc.createdAt,
  };

  if (doc.deletedForAll) {
    return {
      ...base,
      type: 'deleted',
      text: '',
      attachments: [],
      replyTo: null,
      reactions: [],
    };
  }

  const attachments = (doc.attachments || []).filter(Boolean).map((a) => (a._id ? serializeAttachment(a) : null)).filter(Boolean);
  let replyTo = null;
  if (doc.replyTo) {
    const r = doc.replyTo;
    if (typeof r === 'object' && r._id) {
      const replySender = r.sender && r.sender._id ? r.sender : null;
      const replyDeletedForMe = me && (r.deletedFor || []).map((u) => idOf(u)).includes(me);
      const replyDeleted = Boolean(r.deletedForAll) || replyDeletedForMe;
      const firstAtt = (r.attachments || []).find((a) => a && a.filename);
      replyTo = {
        _id: idOf(r),
        text: replyDeleted ? '' : r.text || '',
        type: replyDeleted ? 'deleted' : r.type,
        deleted: replyDeleted,
        attachmentName: replyDeleted ? '' : firstAtt ? firstAtt.filename : '',
        sender: replySender
          ? { _id: idOf(replySender), username: replySender.username || 'usuario', fullName: replySender.fullName || 'Usuario' }
          : null,
        createdAt: r.createdAt || null,
      };
    } else {
      replyTo = { _id: idOf(r), text: '', type: 'text', deleted: false, sender: null };
    }
  }

  return {
    ...base,
    type: doc.type,
    text: doc.text || '',
    attachments,
    replyTo,
    reactions: (doc.reactions || []).map((r) => ({ user: idOf(r.user), emoji: r.emoji })),
  };
}

export function unreadCutoff(conv, userId) {
  const key = String(userId);
  const cleared = conv.clearedAt?.get?.(key) || null;
  const read = conv.lastReadAt?.get?.(key) || null;
  if (cleared && read) return new Date(Math.max(new Date(cleared).getTime(), new Date(read).getTime()));
  return cleared || read || new Date(0);
}

export async function serializeConversation(conv, userId) {
  const uid = String(userId);
  const memberIds = conv.members.map((m) => idOf(m));
  const members = await User.find({ _id: { $in: conv.members } }).select(
    'username fullName avatarUrl phone email birthDate gender position department status lastSeen accountStatus enabled'
  );
  members.sort((a, b) => memberIds.indexOf(String(a._id)) - memberIds.indexOf(String(b._id)));
  const serializedMembers = members.map(serializeMember);

  let otherUser = null;
  if (conv.type === 'direct') {
    otherUser = serializedMembers.find((m) => m._id !== uid) || null;
  }

  const archived = (conv.archivedBy || []).map(idOf).includes(uid);
  const muted = (conv.mutedBy || []).map(idOf).includes(uid);
  const blockedBy = (conv.blockedBy || []).map(idOf);
  const blocked = blockedBy.includes(uid);
  const blockedByOther = conv.type === 'direct' && blockedBy.some((id) => id !== uid);
  const clearedAt = conv.clearedAt?.get?.(uid) || null;

  const visibleQuery = { conversation: conv._id, deletedFor: { $ne: userId } };
  if (clearedAt) visibleQuery.createdAt = { $gt: clearedAt };
  const lastDoc = await Message.findOne(visibleQuery)
    .sort({ createdAt: -1 })
    .populate('sender', 'username fullName avatarUrl')
    .populate('attachments')
    .populate({ path: 'replyTo', select: 'text type deletedForAll deletedFor attachments createdAt sender', populate: [{ path: 'sender', select: 'username fullName' }, { path: 'attachments', select: 'filename' }] });
  // Si el último mensaje fue eliminado para todos, igual se muestra el aviso.
  const lastMessage = lastDoc ? serializeMessage(lastDoc, userId) : null;

  const cutoff = unreadCutoff(conv, userId);
  const unread = await Message.countDocuments({
    conversation: conv._id,
    sender: { $ne: userId },
    readBy: { $ne: userId },
    deletedForAll: { $ne: true },
    deletedFor: { $ne: userId },
    createdAt: { $gt: cutoff },
  });

  let canSend = !blocked && !blockedByOther;
  if (conv.type === 'direct') {
    const otherDoc = members.find((m) => String(m._id) !== uid);
    if (!otherDoc || !otherDoc.enabled || otherDoc.accountStatus !== 'approved') canSend = false;
  }

  return {
    _id: idOf(conv),
    type: conv.type,
    name: conv.name || '',
    avatarUrl: conv.avatarUrl || '',
    icon: conv.icon || 'groups',
    color: conv.color || '#1f8a8a',
    members: serializedMembers,
    admins: (conv.admins || []).map(idOf),
    createdBy: idOf(conv.createdBy),
    otherUser,
    lastMessage,
    lastActivityAt: conv.lastActivityAt,
    unread,
    archived,
    muted,
    blocked,
    canSend,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
  };
}

export function serializeRegistrationRequest(reqDoc) {
  if (!reqDoc) return null;
  const user = reqDoc.user && reqDoc.user._id ? reqDoc.user : null;
  return {
    _id: idOf(reqDoc),
    user: user ? serializeUser(user) : idOf(reqDoc.user),
    userId: idOf(reqDoc.user),
    username: user?.username || reqDoc.username,
    fullName: user?.fullName || reqDoc.fullName,
    email: user?.email || reqDoc.email,
    phone: user?.phone || reqDoc.phone,
    status: reqDoc.status,
    createdAt: reqDoc.createdAt,
    resolvedAt: reqDoc.resolvedAt,
    resolvedBy: reqDoc.resolvedBy && reqDoc.resolvedBy._id ? { _id: idOf(reqDoc.resolvedBy), username: reqDoc.resolvedBy.username, fullName: reqDoc.resolvedBy.fullName } : null,
  };
}

export async function buildRegistrationPayload(requestId) {
  const reqDoc = await RegistrationRequest.findById(requestId)
    .populate('user')
    .populate('resolvedBy', 'username fullName');
  return serializeRegistrationRequest(reqDoc);
}

export async function serializeMessageById(messageId, userId = null) {
  const doc = await Message.findById(messageId)
    .populate('sender', 'username fullName avatarUrl')
    .populate('attachments')
    .populate({ path: 'replyTo', select: 'text type deletedForAll deletedFor attachments createdAt sender', populate: [{ path: 'sender', select: 'username fullName' }, { path: 'attachments', select: 'filename' }] });
  return serializeMessage(doc, userId);
}
