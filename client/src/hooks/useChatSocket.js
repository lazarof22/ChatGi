import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { connectSocket, disconnectSocket, emitAck } from '../services/socket.js';
import { api } from '../services/api.js';
import { useChatStore } from '../store/chatStore.js';
import { useAuthStore } from '../store/authStore.js';
import { previewText } from '../utils/format.js';
import { playNotificationSound } from '../services/sound.js';
import { showDesktopNotification } from '../services/notifications.js';

const FORCED_MESSAGES = {
  disabled: 'Tu cuenta fue deshabilitada por un administrador. Se cerró tu sesión.',
  deleted: 'Tu cuenta fue eliminada por un administrador.',
  password_changed: 'Tu contraseña fue actualizada por un administrador. Inicia sesión nuevamente.',
  status_changed: 'El estado de tu cuenta cambió. Inicia sesión nuevamente.',
};

export async function fetchConversations({ silent = false, notify } = {}) {
  try {
    const data = await api('/conversations', { silent401: true });
    useChatStore.getState().setConversations(data.conversations || []);
    return data.conversations || [];
  } catch (err) {
    if (!silent && notify) notify(err?.message || 'No se pudieron cargar las conversaciones.', { variant: 'error' });
    return null;
  }
}

/** Conecta Socket.IO, sincroniza conversaciones y maneja todos los eventos en tiempo real del chat. */
export function useChatSocket() {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const timersRef = useRef(new Map());

  useEffect(() => {
    const socket = connectSocket();
    const notify = (msg, opts) => enqueueSnackbar(msg, opts);

    const forceLogout = (reason) => {
      const message = FORCED_MESSAGES[reason] || 'Tu sesión fue cerrada. Inicia sesión nuevamente.';
      useAuthStore.getState().clearUser({ severity: 'error', message });
      navigate('/login', { replace: true, state: { alert: { severity: 'error', message } } });
    };

    const onConnect = () => {
      useChatStore.getState().setConnected(true);
      fetchConversations({ silent: true });
    };
    const onDisconnect = () => useChatStore.getState().setConnected(false);
    const onConnectError = (err) => {
      useChatStore.getState().setConnected(false);
      if (String(err?.message) === 'account_disabled') forceLogout('disabled');
    };

    const onMessageNew = ({ message }) => {
      if (!message) return;
      const store = useChatStore.getState();
      const me = useAuthStore.getState().user?._id;
      const cid = message.conversation;
      const fromMe = message.sender?._id === me;
      const conv = store.conversations.find((c) => c._id === cid);
      store.receiveMessage(message);
      if (fromMe) return;

      const active = store.activeId === cid;
      const focused = typeof document !== 'undefined' && document.hasFocus() && document.visibilityState === 'visible';
      if (active && focused) {
        store.markConversationReadLocal(cid);
        emitAck('message:read', { conversationId: cid, messageIds: [message._id] }).catch(() => {});
      } else {
        // El usuario está conectado pero no viendo esta conversación: confirmar entrega.
        emitAck('message:delivered', { messageId: message._id }).catch(() => {});
      }
      const shouldNotify = !conv?.muted && (!active || !focused);
      if (shouldNotify) {
        playNotificationSound();
        const senderName = message.sender?.fullName || 'Nuevo mensaje';
        const title = conv?.type === 'group' ? `${conv.name} · ${senderName}` : senderName;
        const body = previewText(message, me, conv || { type: 'direct' });
        const icon = conv?.type === 'group' ? conv.avatarUrl : message.sender?.avatarUrl;
        showDesktopNotification({ title, body, icon, conversationId: cid, tag: `chatgi-${cid}` });
      }
    };

    const onMessageUpdate = ({ message }) => {
      if (message) useChatStore.getState().updateMessage(message);
    };
    const onMessageRemoved = ({ messageIds }) => {
      if (Array.isArray(messageIds)) useChatStore.getState().removeMessages(messageIds);
    };
    const onConversationUpdate = ({ conversation }) => {
      if (!conversation) return;
      const store = useChatStore.getState();
      store.upsertConversation(conversation);
      const focused = typeof document !== 'undefined' && document.hasFocus() && document.visibilityState === 'visible';
      if (store.activeId === conversation._id && focused && conversation.unread > 0) {
        useChatStore.getState().markConversationReadLocal(conversation._id);
        emitAck('message:read', { conversationId: conversation._id }).catch(() => {});
      }
    };
    const onConversationRemoved = ({ conversationId }) => {
      useChatStore.getState().removeConversation(conversationId);
      enqueueSnackbar('Ya no perteneces a ese equipo.', { variant: 'info' });
    };
    const onPresence = (payload) => useChatStore.getState().updatePresence(payload || {});
    const onUserUpdated = ({ user }) => {
      if (user) useAuthStore.getState().setUser(user);
    };
    const onUserDisabled = ({ reason }) => forceLogout(reason);

    const typingKey = (cid, uid) => `${cid}:${uid}`;
    const onTypingStart = ({ conversationId, user }) => {
      if (!conversationId || !user?._id) return;
      useChatStore.getState().setTyping(conversationId, user, true);
      const key = typingKey(conversationId, user._id);
      clearTimeout(timersRef.current.get(key));
      timersRef.current.set(
        key,
        setTimeout(() => {
          useChatStore.getState().setTyping(conversationId, user, false);
          timersRef.current.delete(key);
        }, 7000)
      );
    };
    const onTypingStop = ({ conversationId, user }) => {
      if (!conversationId || !user?._id) return;
      const key = typingKey(conversationId, user._id);
      clearTimeout(timersRef.current.get(key));
      timersRef.current.delete(key);
      useChatStore.getState().setTyping(conversationId, user, false);
    };

    const onSwMessage = (event) => {
      const data = event.data || {};
      if (data.type === 'OPEN_CONVERSATION' && data.conversationId) {
        useChatStore.getState().setActiveId(data.conversationId);
      }
    };
    const onOpenConversationEvent = (event) => {
      const cid = event.detail?.conversationId;
      if (cid) useChatStore.getState().setActiveId(cid);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('message:new', onMessageNew);
    socket.on('message:update', onMessageUpdate);
    socket.on('message:removed', onMessageRemoved);
    socket.on('conversation:update', onConversationUpdate);
    socket.on('conversation:removed', onConversationRemoved);
    socket.on('presence:online', onPresence);
    socket.on('presence:offline', onPresence);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('user:updated', onUserUpdated);
    socket.on('user:disabled', onUserDisabled);
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', onSwMessage);
    window.addEventListener('chatgi:open-conversation', onOpenConversationEvent);

    if (socket.connected) onConnect();

    const timers = timersRef.current;
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('message:new', onMessageNew);
      socket.off('message:update', onMessageUpdate);
      socket.off('message:removed', onMessageRemoved);
      socket.off('conversation:update', onConversationUpdate);
      socket.off('conversation:removed', onConversationRemoved);
      socket.off('presence:online', onPresence);
      socket.off('presence:offline', onPresence);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('user:updated', onUserUpdated);
      socket.off('user:disabled', onUserDisabled);
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('message', onSwMessage);
      window.removeEventListener('chatgi:open-conversation', onOpenConversationEvent);
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      disconnectSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
