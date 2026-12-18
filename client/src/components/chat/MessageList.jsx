import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Typography, CircularProgress, Button, IconButton, Tooltip } from '@mui/material';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import ForumRounded from '@mui/icons-material/ForumRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import MessageBubble from './MessageBubble.jsx';
import { formatDivider, toDate } from '../../utils/format.js';
import { useAuthStore } from '../../store/authStore.js';
import { useChatStore } from '../../store/chatStore.js';

const GROUP_WINDOW_MS = 4 * 60 * 1000;

function sameCalendarDay(a, b) {
  const da = toDate(a);
  const db = toDate(b);
  if (!da || !db) return false;
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

export default function MessageList({
  conversation,
  messages = [],
  hasMore = false,
  loading = false,
  loadingOlder = false,
  typingUsers = [],
  highlightId = null,
  forceScrollButton = false,
  onForceScroll,
  scrollSignal = 0,
  onLoadOlder,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onForward,
  onSelectMode,
  onJumpToMessage,
  onOpenLightbox,
}) {
  const me = useAuthStore((s) => s.user);
  const selectionMode = useChatStore((s) => s.selectionMode);
  const selectedIds = useChatStore((s) => s.selectedIds);
  const toggleSelected = useChatStore((s) => s.toggleSelected);
  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const prevConvRef = useRef(null);
  const prevLastIdRef = useRef(null);
  const prevCountRef = useRef(0);
  const prependRef = useRef(null);
  const [atBottom, setAtBottom] = useState(true);
  const convId = conversation?._id;

  const checkAtBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  }, []);

  const scrollToBottom = useCallback((behavior = 'auto') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setAtBottom(true);
  }, []);

  // Cambio de conversación: ir al final.
  useLayoutEffect(() => {
    if (prevConvRef.current !== convId) {
      prevConvRef.current = convId;
      prevLastIdRef.current = null;
      prevCountRef.current = 0;
      prependRef.current = null;
      setAtBottom(true);
      requestAnimationFrame(() => scrollToBottom('auto'));
    }
  }, [convId, scrollToBottom]);

  // Llegada de mensajes nuevos o carga de antiguos.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || prevConvRef.current !== convId) return;
    const count = messages.length;
    const last = messages[count - 1];
    const lastId = last?._id || null;
    const prevLastId = prevLastIdRef.current;
    const prevCount = prevCountRef.current;

    if (prependRef.current && count > prevCount) {
      // Se insertaron mensajes antiguos arriba: conservar la posición visual.
      const delta = el.scrollHeight - prependRef.current.height;
      el.scrollTop = prependRef.current.top + delta;
      prependRef.current = null;
    } else if (last && lastId !== prevLastId) {
      const own = last.sender?._id === me?._id;
      if (prevLastId === null) {
        scrollToBottom('auto');
      } else if (own || checkAtBottom()) {
        requestAnimationFrame(() => scrollToBottom(own ? 'smooth' : 'auto'));
      }
    }
    prevLastIdRef.current = lastId;
    prevCountRef.current = count;
  }, [messages, convId, me?._id, checkAtBottom, scrollToBottom]);

  // Señal explícita para desplazarse al final (p. ej. tras volver desde una búsqueda).
  useEffect(() => {
    if (scrollSignal > 0) requestAnimationFrame(() => scrollToBottom('auto'));
  }, [scrollSignal, scrollToBottom]);

  // Elemento resaltado tras búsqueda / salto a respuesta.
  useEffect(() => {
    if (!highlightId || !scrollRef.current) return undefined;
    const t = setTimeout(() => {
      const node = scrollRef.current?.querySelector(`[data-message-id="${highlightId}"]`);
      if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    return () => clearTimeout(t);
  }, [highlightId, messages.length]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    setAtBottom(bottom);
    if (el.scrollTop < 90 && hasMore && !loadingOlder && !prependRef.current && onLoadOlder) {
      prependRef.current = { top: el.scrollTop, height: el.scrollHeight };
      onLoadOlder();
    }
  };

  const items = useMemo(() => {
    const out = [];
    let lastDayRef = null;
    for (let i = 0; i < messages.length; i += 1) {
      const m = messages[i];
      const prev = messages[i - 1];
      const next = messages[i + 1];
      const d = toDate(m.createdAt);
      const divider = !lastDayRef || !sameCalendarDay(lastDayRef, d);
      if (divider) {
        out.push({ kind: 'divider', key: `div-${m._id}`, label: formatDivider(d) });
        lastDayRef = d;
      }
      const prevSame = prev && prev.sender?._id === m.sender?._id && sameCalendarDay(prev.createdAt, m.createdAt) && d - toDate(prev.createdAt) < GROUP_WINDOW_MS && prev.type !== 'deleted';
      const nextSame = next && next.sender?._id === m.sender?._id && sameCalendarDay(next.createdAt, m.createdAt) && toDate(next.createdAt) - d < GROUP_WINDOW_MS && next.type !== 'deleted';
      out.push({
        kind: 'msg',
        key: m._id,
        message: m,
        groupStart: !prevSame,
        groupEnd: !nextSame,
      });
    }
    return out;
  }, [messages]);

  const isGroup = conversation?.type === 'group';
  const blocked = conversation?.blocked;
  const cantSend = conversation && !conversation.canSend;

  return (
    <Box className="msg-area">
      <Box className="msg-scroll" ref={scrollRef} onScroll={handleScroll}>
        <Box className="msg-inner">
          {loadingOlder && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5 }}>
              <CircularProgress size={22} sx={{ color: '#2f8f8a' }} />
            </Box>
          )}
          {!hasMore && !loading && messages.length > 0 && (
            <Box className="msg-start">
              <LockRounded sx={{ fontSize: 14 }} />
              <span>Inicio de la conversación · Los mensajes se guardan de forma privada en el servidor de la empresa.</span>
            </Box>
          )}

          {loading && messages.length === 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5, py: 9, color: '#7d979d' }}>
              <CircularProgress size={30} sx={{ color: '#2f8f8a' }} />
              <Typography sx={{ fontSize: 13.5 }}>Cargando mensajes…</Typography>
            </Box>
          )}

          {!loading && messages.length === 0 && conversation && (
            <Box className="msg-empty">
              <Box className="msg-empty-icon"><ForumRounded sx={{ fontSize: 44 }} /></Box>
              <Typography sx={{ fontWeight: 800, fontSize: 19, color: '#1c4a52', mt: 2 }}>
                {isGroup ? `Bienvenido a ${conversation.name}` : `Saluda a ${conversation.otherUser?.fullName || 'tu contacto'}`}
              </Typography>
              <Typography sx={{ color: '#6e8c93', mt: 0.8, fontSize: 14, maxWidth: 380, textAlign: 'center', lineHeight: 1.6 }}>
                {isGroup
                  ? 'Este es el inicio del equipo. Comparte un mensaje, archivo o nota de voz para comenzar.'
                  : 'Aún no hay mensajes. Escribe el primero o comparte un archivo; la conversación se guarda para ambos.'}
              </Typography>
            </Box>
          )}

          {items.map((item) => {
            if (item.kind === 'divider') {
              return (
                <Box key={item.key} className="msg-divider">
                  <span>{item.label}</span>
                </Box>
              );
            }
            const m = item.message;
            const isOwn = m.sender?._id === me?._id;
            return (
              <MessageBubble
                key={item.key}
                message={m}
                conversation={conversation}
                isOwn={isOwn}
                isGroup={isGroup}
                showSender={isGroup && !isOwn && item.groupStart}
                showAvatar={!isOwn && item.groupEnd}
                selectionMode={selectionMode}
                selected={selectedIds.includes(m._id)}
                onToggleSelect={toggleSelected}
                highlighted={highlightId === m._id}
                onReply={onReply}
                onEdit={onEdit}
                onDelete={onDelete}
                onReact={onReact}
                onForward={onForward}
                onSelectMode={onSelectMode}
                onJumpToMessage={onJumpToMessage}
                onOpenLightbox={onOpenLightbox}
              />
            );
          })}

          {typingUsers.length > 0 && (
            <Box className="msg-row typing-row">
              <Box className="typing-bubble">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </Box>
              <Typography sx={{ fontSize: 12.5, color: '#5d8389', ml: 1, fontStyle: 'italic' }}>
                {typingUsers.length === 1
                  ? `${typingUsers[0].fullName.split(' ')[0]} está escribiendo…`
                  : `${typingUsers.slice(0, 2).map((u) => u.fullName.split(' ')[0]).join(', ')} están escribiendo…`}
              </Typography>
            </Box>
          )}
          <div ref={bottomRef} />
        </Box>
      </Box>

      {(forceScrollButton || (!atBottom && messages.length > 0)) && (
        <Tooltip title="Ir al último mensaje">
          <IconButton
            className="scroll-bottom-btn"
            onClick={() => {
              if (forceScrollButton && onForceScroll) onForceScroll();
              else scrollToBottom('smooth');
            }}
            size="small"
            aria-label="Ir al último mensaje"
          >
            <KeyboardArrowDownRounded />
          </IconButton>
        </Tooltip>
      )}

      {cantSend && !loading && (
        <Box className="msg-cant-send">
          {blocked
            ? 'Has bloqueado a este contacto. Desbloquéalo desde el menú de opciones para volver a escribir.'
            : 'No puedes enviar mensajes a este contacto en este momento.'}
        </Box>
      )}
    </Box>
  );
}
