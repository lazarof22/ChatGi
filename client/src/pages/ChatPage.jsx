import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { Box, Typography, Button, CircularProgress } from '@mui/material';
import ForumRounded from '@mui/icons-material/ForumRounded';
import PersonSearchRounded from '@mui/icons-material/PersonSearchRounded';
import NavRail from '../components/chat/NavRail.jsx';
import LeftPanel from '../components/chat/LeftPanel.jsx';
import ChatHeader from '../components/chat/ChatHeader.jsx';
import MessageList from '../components/chat/MessageList.jsx';
import Composer from '../components/chat/Composer.jsx';
import InfoPanel from '../components/chat/InfoPanel.jsx';
import SearchPanel from '../components/chat/SearchPanel.jsx';
import Lightbox from '../components/chat/Lightbox.jsx';
import ForwardDialog from '../components/chat/ForwardDialog.jsx';
import GroupDialog from '../components/chat/GroupDialog.jsx';
import ContactsDialog from '../components/chat/ContactsDialog.jsx';
import SettingsDialog from '../components/chat/SettingsDialog.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import { useChatSocket, fetchConversations } from '../hooks/useChatSocket.js';
import { useAuthStore } from '../store/authStore.js';
import { useChatStore } from '../store/chatStore.js';
import { api } from '../services/api.js';
import { emitAck } from '../services/socket.js';
import { playNotificationSound, unlockAudio } from '../services/sound.js';

export default function ChatPage() {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const user = useAuthStore((s) => s.user);
  const authLogout = useAuthStore((s) => s.logout);
  useChatSocket();

  const conversations = useChatStore((s) => s.conversations);
  const conversationsLoaded = useChatStore((s) => s.conversationsLoaded);
  const activeId = useChatStore((s) => s.activeId);
  const messagesMap = useChatStore((s) => s.messages);
  const hasMoreMap = useChatStore((s) => s.hasMore);
  const loadingMap = useChatStore((s) => s.loadingMessages);
  const loadingOlder = useChatStore((s) => s.loadingOlder);
  const typingMap = useChatStore((s) => s.typing);
  const highlightId = useChatStore((s) => s.highlightId);
  const connected = useChatStore((s) => s.connected);

  const [infoOpen, setInfoOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1320 : true));
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [lightbox, setLightbox] = useState({ open: false, images: [], index: 0, senderName: '', createdAt: null });
  const [groupDialog, setGroupDialog] = useState({ open: false, mode: 'create', conversation: null });
  const [contactsDialog, setContactsDialog] = useState({ open: false, mode: 'contacts' });
  const [settingsDialog, setSettingsDialog] = useState({ open: false, tab: 0 });
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [mediaRefresh, setMediaRefresh] = useState(0);
  const [scrollSignal, setScrollSignal] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const initializedRef = useRef(false);
  const prevMsgCountRef = useRef(0);

  const activeConversation = useMemo(
    () => conversations.find((c) => c._id === activeId) || null,
    [conversations, activeId]
  );
  const messages = useMemo(() => (activeId ? messagesMap[activeId] || [] : []), [messagesMap, activeId]);
  const lastMessageId = messages.length ? messages[messages.length - 1]._id : null;
  const typingUsers = typingMap[activeId] || [];

  // Cargar conversaciones al entrar (y desbloquear audio tras interacción).
  useEffect(() => {
    fetchConversations({ notify: enqueueSnackbar });
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seleccionar conversación inicial (o la indicada en ?c=).
  useEffect(() => {
    if (!conversationsLoaded || initializedRef.current) return;
    initializedRef.current = true;
    const store = useChatStore.getState();
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('c');
    if (fromQuery && conversations.some((c) => c._id === fromQuery)) {
      store.setActiveId(fromQuery);
      return;
    }
    const first = conversations.find((c) => !c.archived) || conversations[0];
    if (first) store.setActiveId(first._id);
  }, [conversationsLoaded, conversations]);

  // Si la conversación activa desaparece (equipo eliminado / salida), limpiar selección.
  useEffect(() => {
    if (activeId && conversationsLoaded && !conversations.some((c) => c._id === activeId)) {
      useChatStore.getState().setActiveId(null);
    }
  }, [activeId, conversations, conversationsLoaded]);

  // Cargar mensajes de la conversación activa.
  useEffect(() => {
    if (!activeId) return undefined;
    const store = useChatStore.getState();
    setSearchOpen(false);
    setTruncated(false);
    if (store.messages[activeId]) return undefined;
    let cancelled = false;
    store.setLoadingMessages(activeId, true);
    api(`/conversations/${activeId}/messages?limit=40`, { silent401: true })
      .then((data) => {
        if (cancelled) return;
        store.setMessages(activeId, data.messages || [], { hasMore: Boolean(data.hasMore) });
      })
      .catch((err) => {
        if (cancelled) return;
        store.setMessages(activeId, [], { hasMore: false });
        enqueueSnackbar(err?.message || 'No se pudieron cargar los mensajes.', { variant: 'error' });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  const markRead = useCallback((convId) => {
    if (!convId) return;
    const store = useChatStore.getState();
    const meId = useAuthStore.getState().user?._id;
    const list = store.messages[convId];
    if (!list) return;
    const hasUnread = list.some((m) => m.sender?._id !== meId && !m.deletedForAll && !(m.readBy || []).includes(meId));
    const conv = store.conversations.find((c) => c._id === convId);
    if (hasUnread || (conv && conv.unread > 0)) {
      emitAck('message:read', { conversationId: convId }).catch(() => {});
      store.markConversationReadLocal(convId);
    }
  }, []);

  // Marcar como leídos los mensajes visibles cuando la ventana tiene el foco.
  useEffect(() => {
    if (!activeId) return undefined;
    const tryRead = () => {
      if (typeof document !== 'undefined' && document.hasFocus() && document.visibilityState === 'visible') markRead(activeId);
    };
    tryRead();
    window.addEventListener('focus', tryRead);
    document.addEventListener('visibilitychange', tryRead);
    return () => {
      window.removeEventListener('focus', tryRead);
      document.removeEventListener('visibilitychange', tryRead);
    };
  }, [activeId, lastMessageId, markRead]);

  // Refrescar archivos/fotos del panel de información cuando llegan mensajes nuevos.
  useEffect(() => {
    const count = messages.length;
    if (count > prevMsgCountRef.current) setMediaRefresh((v) => v + 1);
    prevMsgCountRef.current = count;
  }, [messages.length, activeId]);

  const loadOlder = useCallback(async () => {
    const store = useChatStore.getState();
    const cid = store.activeId;
    if (!cid) return;
    const list = store.messages[cid] || [];
    if (!store.hasMore[cid] || store.loadingOlder || !list.length) return;
    store.setLoadingOlder(true);
    try {
      const data = await api(`/conversations/${cid}/messages?limit=40&before=${list[0]._id}`, { silent401: true });
      store.prependMessages(cid, data.messages || [], Boolean(data.hasMore));
    } catch (err) {
      store.setLoadingOlder(false);
      enqueueSnackbar(err?.message || 'No se pudieron cargar los mensajes anteriores.', { variant: 'error' });
    }
  }, [enqueueSnackbar]);

  const reloadLatest = useCallback(async () => {
    const cid = activeId;
    if (!cid) return;
    try {
      const data = await api(`/conversations/${cid}/messages?limit=40`, { silent401: true });
      useChatStore.getState().setMessages(cid, data.messages || [], { hasMore: Boolean(data.hasMore) });
      setTruncated(false);
      setScrollSignal((v) => v + 1);
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudieron cargar los mensajes.', { variant: 'error' });
    }
  }, [activeId, enqueueSnackbar]);

  const jumpToMessage = useCallback(
    async (messageOrId, convId = activeId) => {
      const messageId = typeof messageOrId === 'string' ? messageOrId : messageOrId?._id;
      if (!messageId || !convId) return;
      setSearchOpen(false);
      const store = useChatStore.getState();
      const exists = (store.messages[convId] || []).some((m) => m._id === messageId);
      if (!exists) {
        try {
          store.setLoadingMessages(convId, true);
          const data = await api(`/conversations/${convId}/messages?limit=50&around=${messageId}`, { silent401: true });
          store.setMessages(convId, data.messages || [], { hasMore: Boolean(data.hasMore) });
          setTruncated(Boolean(data.hasMoreNewer));
        } catch (err) {
          store.setLoadingMessages(convId, false);
          enqueueSnackbar(err?.message || 'No se pudo cargar el mensaje.', { variant: 'error' });
          return;
        }
      }
      store.setHighlightId(messageId);
      setTimeout(() => {
        if (useChatStore.getState().highlightId === messageId) useChatStore.getState().setHighlightId(null);
      }, 3600);
    },
    [activeId, enqueueSnackbar]
  );

  const selectConversation = (id) => {
    useChatStore.getState().setActiveId(id);
    setMobileListOpen(false);
  };

  const handleReply = (message) => useChatStore.getState().setReplyTo(message);
  const handleEdit = (message) => useChatStore.getState().setEditing(message);
  const handleForward = (message) => useChatStore.getState().openForward([message._id]);
  const handleSelectMode = (messageId) => useChatStore.getState().enterSelection(messageId);

  const handleReact = async (messageId, emoji) => {
    try {
      const res = await emitAck('message:react', { messageId, emoji });
      if (res?.message) useChatStore.getState().updateMessage(res.message);
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo reaccionar al mensaje.', { variant: 'error' });
    }
  };

  const performDelete = async (message, forEveryone) => {
    try {
      await emitAck('message:delete', { messageIds: [message._id], forEveryone });
      if (!forEveryone) {
        useChatStore.getState().removeMessages([message._id]);
        enqueueSnackbar('Mensaje eliminado para ti.', { variant: 'success' });
      } else {
        enqueueSnackbar('Mensaje eliminado para todos.', { variant: 'success' });
      }
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo eliminar el mensaje.', { variant: 'error' });
    }
  };

  const handleDelete = (message, forEveryone) => {
    if (forEveryone) {
      setDeleteTarget(message);
      return;
    }
    performDelete(message, false);
  };

  const confirmDeleteForAll = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await performDelete(deleteTarget, true);
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await authLogout();
    } finally {
      setLoggingOut(false);
      setLogoutConfirm(false);
      navigate('/login', { replace: true });
    }
  };

  const openLightbox = ({ images, index, senderName, createdAt }) => {
    setLightbox({ open: true, images: images || [], index: index || 0, senderName: senderName || '', createdAt: createdAt || null });
  };

  const unreadTotal = useMemo(
    () => conversations.filter((c) => !c.archived && !c.muted).reduce((acc, c) => acc + (c.unread || 0), 0),
    [conversations]
  );

  const unreadTitle = unreadTotal > 0 ? `(${unreadTotal}) ChatGi · Chat Corporativo LAN` : 'ChatGi · Chat Corporativo LAN';
  useEffect(() => {
    document.title = unreadTitle;
  }, [unreadTitle]);

  // Sonido al recibir notificaciones: se reproduce desde el hook de socket.
  useEffect(() => {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('chatgi_sound') === undefined) {
      try { localStorage.setItem('chatgi_sound', 'on'); } catch { /* ignorar */ }
    }
  }, []);

  return (
    <Box className="chat-page">
      <Box className="chat-shell">
        <NavRail
          unreadTotal={unreadTotal}
          onOpenTeams={() => setContactsDialog({ open: true, mode: 'teams' })}
          onOpenContacts={() => setContactsDialog({ open: true, mode: 'contacts' })}
          onOpenSettings={() => setSettingsDialog({ open: true, tab: 0 })}
          onLogout={() => setLogoutConfirm(true)}
        />

        <Box className={`left-panel-wrap ${mobileListOpen ? 'mobile-open' : ''}`}>
          <LeftPanel
            onSelectConversation={selectConversation}
            onCreateGroup={() => setGroupDialog({ open: true, mode: 'create', conversation: null })}
            onOpenTeams={() => setContactsDialog({ open: true, mode: 'teams' })}
            onOpenContacts={() => setContactsDialog({ open: true, mode: 'contacts' })}
            onOpenSettings={() => setSettingsDialog({ open: true, tab: 0 })}
          />
        </Box>
        {mobileListOpen && <Box className="mobile-backdrop" onClick={() => setMobileListOpen(false)} />}

        <Box component="main" className="chat-main">
          {!activeConversation ? (
            <Box className="chat-empty">
              {!conversationsLoaded ? (
                <CircularProgress size={30} sx={{ color: '#2f8f8a' }} />
              ) : (
                <>
                  <Box className="chat-empty-art">
                    <ForumRounded sx={{ fontSize: 52 }} />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: '#17444d', mt: 2 }}>
                    {conversations.length === 0 ? '¡Bienvenido a ChatGi!' : 'Selecciona una conversación'}
                  </Typography>
                  <Typography sx={{ color: '#6c8a90', mt: 0.8, fontSize: 14.5, maxWidth: 400, textAlign: 'center', lineHeight: 1.6 }}>
                    {conversations.length === 0
                      ? 'Aún no tienes chats. Busca a un compañero de la empresa para comenzar a conversar.'
                      : 'Elige un chat o equipo de la lista para continuar la conversación.'}
                  </Typography>
                  <Button
                    variant="contained"
                    startIcon={<PersonSearchRounded />}
                    sx={{ mt: 2.6 }}
                    onClick={() => setContactsDialog({ open: true, mode: 'contacts' })}
                  >
                    Buscar contactos
                  </Button>
                </>
              )}
            </Box>
          ) : (
            <>
              <ChatHeader
                conversation={activeConversation}
                searchOpen={searchOpen}
                onToggleInfo={() => setInfoOpen(true)}
                onOpenGroup={() => setGroupDialog({ open: true, mode: 'edit', conversation: activeConversation })}
                onOpenSearch={() => setSearchOpen((v) => !v)}
                onOpenMobileList={() => setMobileListOpen(true)}
              />
              <Box className="chat-body">
                <SearchPanel
                  open={searchOpen}
                  conversation={activeConversation}
                  onClose={() => setSearchOpen(false)}
                  onJump={(m) => jumpToMessage(m._id)}
                />
                <MessageList
                  conversation={activeConversation}
                  messages={messages}
                  hasMore={Boolean(hasMoreMap[activeId])}
                  loading={Boolean(loadingMap[activeId])}
                  loadingOlder={Boolean(loadingOlder && hasMoreMap[activeId])}
                  typingUsers={typingUsers}
                  highlightId={highlightId}
                  forceScrollButton={truncated}
                  onForceScroll={reloadLatest}
                  scrollSignal={scrollSignal}
                  onLoadOlder={loadOlder}
                  onReply={handleReply}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onReact={handleReact}
                  onForward={handleForward}
                  onSelectMode={handleSelectMode}
                  onJumpToMessage={(id) => jumpToMessage(id)}
                  onOpenLightbox={openLightbox}
                />
              </Box>
              <Composer conversation={activeConversation} />
            </>
          )}
        </Box>

        {activeConversation && (
          <InfoPanel
            conversation={activeConversation}
            open={infoOpen}
            refreshKey={mediaRefresh}
            onClose={() => setInfoOpen(false)}
            onOpenGroup={() => setGroupDialog({ open: true, mode: 'edit', conversation: activeConversation })}
            onAddMembers={() => setGroupDialog({ open: true, mode: 'edit', conversation: activeConversation })}
            onOpenLightbox={openLightbox}
          />
        )}
      </Box>

      <ForwardDialog />
      <GroupDialog
        open={groupDialog.open}
        mode={groupDialog.mode}
        conversation={groupDialog.conversation}
        onClose={() => setGroupDialog((g) => ({ ...g, open: false }))}
      />
      <ContactsDialog
        open={contactsDialog.open}
        mode={contactsDialog.mode}
        onClose={() => setContactsDialog((c) => ({ ...c, open: false }))}
        onCreateGroup={() => setGroupDialog({ open: true, mode: 'create', conversation: null })}
        onSelectConversation={selectConversation}
      />
      <SettingsDialog
        open={settingsDialog.open}
        initialTab={settingsDialog.tab}
        onClose={() => setSettingsDialog((s) => ({ ...s, open: false }))}
      />

      <Lightbox
        open={lightbox.open}
        images={lightbox.images}
        index={lightbox.index}
        senderName={lightbox.senderName}
        createdAt={lightbox.createdAt}
        onClose={() => setLightbox((l) => ({ ...l, open: false }))}
        onIndexChange={(index) => setLightbox((l) => ({ ...l, index }))}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar para todos"
        message="Este mensaje se eliminará para todos los participantes de la conversación. Esta acción no se puede deshacer."
        confirmLabel="Eliminar para todos"
        danger
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteForAll}
      />

      <ConfirmDialog
        open={logoutConfirm}
        title="Cerrar sesión"
        message="¿Seguro que deseas cerrar sesión en ChatGi? Tendrás que ingresar tus credenciales nuevamente."
        confirmLabel="Cerrar sesión"
        loading={loggingOut}
        onClose={() => setLogoutConfirm(false)}
        onConfirm={handleLogout}
      />

      {!connected && activeConversation && (
        <Box className="offline-banner">
          <CircularProgress size={13} sx={{ color: '#8a5a12' }} /> Reconectando con el servidor…
        </Box>
      )}
    </Box>
  );
}
