import { useState } from 'react';
import { Box, Typography, IconButton, Menu, MenuItem, ListItemIcon, ListItemText, Divider, Checkbox, Tooltip, Popover } from '@mui/material';
import DoneRounded from '@mui/icons-material/DoneRounded';
import DoneAllRounded from '@mui/icons-material/DoneAllRounded';
import ReplyRounded from '@mui/icons-material/ReplyRounded';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DeleteForeverRounded from '@mui/icons-material/DeleteForeverRounded';
import ChecklistRounded from '@mui/icons-material/ChecklistRounded';
import ForwardRounded from '@mui/icons-material/ForwardRounded';
import AddReactionRounded from '@mui/icons-material/AddReactionRounded';
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import UserAvatar from '../common/UserAvatar.jsx';
import ImageGallery from './ImageGallery.jsx';
import FileCard from './FileCard.jsx';
import VoicePlayer from './VoicePlayer.jsx';
import { QUICK_REACTIONS } from '../../utils/constants.js';
import { formatTime, formatDateTime } from '../../utils/format.js';

function Ticks({ message, isOwn, isGroup }) {
  if (!isOwn || message.type === 'deleted') return null;
  const { status } = message;
  if (status === 'read') {
    return (
      <Tooltip title={isGroup ? 'Leído por los miembros' : 'Leído'}>
        <DoneAllRounded sx={{ fontSize: 17, color: '#1f9d97' }} />
      </Tooltip>
    );
  }
  if (status === 'delivered') {
    return (
      <Tooltip title="Entregado">
        <DoneAllRounded sx={{ fontSize: 17, color: '#8ea6ab' }} />
      </Tooltip>
    );
  }
  return (
    <Tooltip title="Enviado">
      <DoneRounded sx={{ fontSize: 17, color: '#8ea6ab' }} />
    </Tooltip>
  );
}

function replySummary(replyTo) {
  if (!replyTo) return '';
  if (replyTo.deleted || replyTo.type === 'deleted') return 'Mensaje eliminado';
  if (replyTo.text) return replyTo.text;
  if (replyTo.type === 'image') return '🖼️ Imagen';
  if (replyTo.type === 'audio') return '🎵 Mensaje de voz';
  if (replyTo.attachmentName) return `📎 ${replyTo.attachmentName}`;
  if (replyTo.type === 'file') return '📎 Archivo';
  return 'Mensaje';
}

export default function MessageBubble({
  message,
  conversation,
  isOwn,
  showAvatar = true,
  showSender = false,
  isGroup = false,
  selectionMode = false,
  selected = false,
  highlighted = false,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onForward,
  onSelectMode,
  onToggleSelect,
  onOpenLightbox,
  onJumpToMessage,
}) {
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [reactAnchor, setReactAnchor] = useState(null);
  const [copied, setCopied] = useState(false);
  const deleted = Boolean(message.deletedForAll) || message.type === 'deleted';
  const createdAt = message.createdAt;

  const attachments = message.attachments || [];
  const images = attachments.filter((a) => a.category === 'imagen');
  const files = attachments.filter((a) => a.category !== 'imagen' && a.category !== 'audio');
  const audios = attachments.filter((a) => a.category === 'audio');
  const isOnlyImages = images.length > 0 && files.length === 0 && audios.length === 0;

  const groupReactions = () => {
    const map = new Map();
    for (const r of message.reactions || []) {
      const entry = map.get(r.emoji) || { emoji: r.emoji, users: [], mine: false };
      entry.users.push(r.user);
      if (r.user === (window.__chatgiUserId || '')) entry.mine = true;
      map.set(r.emoji, entry);
    }
    return [...map.values()];
  };
  const reactions = groupReactions();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignorar
    }
    setMenuAnchor(null);
  };

  const openMenu = (e) => {
    e.stopPropagation();
    setMenuAnchor(e.currentTarget);
  };

  const closeMenu = () => setMenuAnchor(null);

  if (deleted) {
    return (
      <Box className={`msg-row ${isOwn ? 'own' : ''} ${highlighted ? 'highlight' : ''}`} data-message-id={message._id}>
        {showAvatar && !isOwn ? (
          <UserAvatar user={message.sender} size={32} sx={{ visibility: 'hidden' }} />
        ) : null}
        <Box className={`bubble deleted ${isOwn ? 'own' : ''}`}>
          <BlockRounded sx={{ fontSize: 16, color: '#8ba3a8' }} />
          <Typography component="span" sx={{ fontSize: 13.5, fontStyle: 'italic', color: '#7d959b' }}>
            {isOwn ? 'Eliminaste este mensaje para todos' : 'Este mensaje fue eliminado'}
          </Typography>
          <Typography component="span" className="msg-time">
            {formatTime(createdAt)}
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      className={`msg-row ${isOwn ? 'own' : ''} ${selectionMode ? 'selectable' : ''} ${selected ? 'selected' : ''} ${highlighted ? 'highlight' : ''}`}
      data-message-id={message._id}
      onClick={selectionMode ? () => onToggleSelect?.(message._id) : undefined}
    >
      {selectionMode && (
        <Checkbox checked={selected} size="small" sx={{ p: 0.4, mr: 0.4, alignSelf: 'center' }} tabIndex={-1} onClick={(e) => e.stopPropagation()} onChange={() => onToggleSelect?.(message._id)} />
      )}
      {!selectionMode && showAvatar && !isOwn && (
        <UserAvatar user={message.sender} size={32} sx={{ alignSelf: 'flex-end', mb: 0.3, mr: 0.3 }} />
      )}
      {!selectionMode && showAvatar && isOwn && <Box sx={{ width: 32, flexShrink: 0 }} />}

      <Box className={`msg-col ${isOwn ? 'own' : ''}`}>
        <Box className={`msg-bubble-wrap ${isOwn ? 'own' : ''}`}>
          {!selectionMode && (
            <Box className="msg-quick-actions">
              <Tooltip title="Reaccionar">
                <IconButton size="small" onClick={(e) => { e.stopPropagation(); setReactAnchor(e.currentTarget); }} aria-label="Reaccionar">
                  <AddReactionRounded sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Responder">
                <IconButton size="small" onClick={(e) => { e.stopPropagation(); onReply?.(message); }} aria-label="Responder">
                  <ReplyRounded sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Más opciones">
                <IconButton size="small" onClick={openMenu} aria-label="Más opciones del mensaje">
                  <MoreHorizRounded sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            </Box>
          )}

          <Box className={`bubble ${isOwn ? 'own' : 'in'} ${isOnlyImages && !message.text ? 'media-only' : ''}`}>
            {showSender && !isOwn && (
              <Typography className="msg-sender-name" style={{ color: message.sender?.color || '#1f8a8a' }}>
                {message.sender?.fullName || 'Usuario'}
              </Typography>
            )}

            {message.forwarded && (
              <Typography className="msg-forwarded">
                <ForwardRounded sx={{ fontSize: 14 }} /> Reenviado
              </Typography>
            )}

            {message.replyTo && (
              <Box
                className={`msg-reply ${replySummary(message.replyTo) === 'Mensaje eliminado' ? 'deleted' : ''}`}
                onClick={(e) => { e.stopPropagation(); onJumpToMessage?.(message.replyTo._id); }}
                role="button"
                tabIndex={0}
              >
                <span className="msg-reply-bar" />
                <Box sx={{ minWidth: 0 }}>
                  <Typography className="msg-reply-name">{message.replyTo.sender?.fullName || 'Mensaje'}</Typography>
                  <Typography className="msg-reply-text" noWrap>{replySummary(message.replyTo)}</Typography>
                </Box>
              </Box>
            )}

            {images.length > 0 && (
              <ImageGallery
                images={images}
                onOpen={(idx) => onOpenLightbox?.({ images, index: idx, senderName: message.sender?.fullName, createdAt })}
              />
            )}

            {audios.map((a) => (
              <VoicePlayer key={a._id} attachment={a} own={isOwn} />
            ))}

            {files.length > 0 && (
              <Box className="msg-files">
                {files.map((f) => (
                  <FileCard key={f._id} attachment={f} own={isOwn} />
                ))}
              </Box>
            )}

            {message.text ? (
              <Typography component="div" className="msg-text">{message.text}</Typography>
            ) : null}

            <Box className="msg-meta">
              {message.editedAt && <span className="msg-edited">editado</span>}
              <Tooltip title={formatDateTime(createdAt)}>
                <span className="msg-time">{formatTime(createdAt)}</span>
              </Tooltip>
              <Ticks message={message} isOwn={isOwn} isGroup={isGroup} />
            </Box>
          </Box>
        </Box>

        {reactions.length > 0 && (
          <Box className={`msg-reactions ${isOwn ? 'own' : ''}`}>
            {reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                className={`reaction-chip ${r.mine ? 'mine' : ''}`}
                onClick={(e) => { e.stopPropagation(); onReact?.(message._id, r.emoji); }}
                title={r.mine ? 'Quitar mi reacción' : 'Reaccionar'}
              >
                <span>{r.emoji}</span>
                {r.users.length > 1 && <b>{r.users.length}</b>}
              </button>
            ))}
          </Box>
        )}
      </Box>

      {/* Menú de reacciones rápidas */}
      <Popover
        open={Boolean(reactAnchor)}
        anchorEl={reactAnchor}
        onClose={() => setReactAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: isOwn ? 'right' : 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: isOwn ? 'right' : 'left' }}
        slotProps={{ paper: { sx: { borderRadius: '30px', px: 1, py: 0.4, boxShadow: '0 10px 30px rgba(10,55,62,0.22)', border: '1px solid #e2eeee' } } }}
      >
        <Box sx={{ display: 'flex', gap: 0.2, alignItems: 'center' }}>
          {QUICK_REACTIONS.map((emoji) => (
            <IconButton
              key={emoji}
              size="small"
              onClick={() => { onReact?.(message._id, emoji); setReactAnchor(null); }}
              sx={{ fontSize: 21, width: 36, height: 36, '&:hover': { transform: 'scale(1.22)', bgcolor: '#f0f8f7' }, transition: 'transform .12s' }}
              aria-label={`Reaccionar con ${emoji}`}
            >
              {emoji}
            </IconButton>
          ))}
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.8 }} />
          <Tooltip title="Elegir otro emoji…">
            <IconButton size="small" onClick={(e) => { const a = e.currentTarget; setReactAnchor(null); setMenuAnchor({ currentTarget: a, customReact: true }); }} sx={{ width: 36, height: 36 }}>
              <AddReactionRounded sx={{ fontSize: 20, color: '#5f7f86' }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Popover>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={closeMenu}
        anchorOrigin={{ vertical: 'center', horizontal: isOwn ? 'left' : 'right' }}
        transformOrigin={{ vertical: 'center', horizontal: isOwn ? 'right' : 'left' }}
        slotProps={{ paper: { sx: { minWidth: 215, ml: isOwn ? -1 : 1 } } }}
      >
        <Box sx={{ display: 'flex', gap: 0.1, px: 1.2, py: 0.8, flexWrap: 'wrap', maxWidth: 230 }} onClick={(e) => e.stopPropagation()}>
          {QUICK_REACTIONS.map((emoji) => (
            <IconButton key={emoji} size="small" sx={{ fontSize: 19, width: 34, height: 34 }} onClick={() => { onReact?.(message._id, emoji); closeMenu(); }}>
              {emoji}
            </IconButton>
          ))}
        </Box>
        <Divider />
        <MenuItem onClick={() => { closeMenu(); onReply?.(message); }}>
          <ListItemIcon><ReplyRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Responder</ListItemText>
        </MenuItem>
        {message.text && (
          <MenuItem onClick={handleCopy}>
            <ListItemIcon><ContentCopyRounded fontSize="small" /></ListItemIcon>
            <ListItemText>{copied ? '¡Copiado!' : 'Copiar texto'}</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={() => { closeMenu(); onForward?.(message); }}>
          <ListItemIcon><ForwardRounded fontSize="small" /></ListItemIcon>
          <ListItemText>Reenviar</ListItemText>
        </MenuItem>
        {isOwn && message.type === 'text' && (
          <MenuItem onClick={() => { closeMenu(); onEdit?.(message); }}>
            <ListItemIcon><EditRounded fontSize="small" /></ListItemIcon>
            <ListItemText>Editar</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={() => { closeMenu(); onSelectMode?.(message._id); }}>
          <ListItemIcon><ChecklistRounded fontSize="small" /></ListItemIcon>
          <ListItemText>Seleccionar</ListItemText>
        </MenuItem>
        <Divider sx={{ my: 0.5 }} />
        <MenuItem onClick={() => { closeMenu(); onDelete?.(message, false); }}>
          <ListItemIcon><DeleteOutlineRounded fontSize="small" /></ListItemIcon>
          <ListItemText>Eliminar para mí</ListItemText>
        </MenuItem>
        {isOwn && (
          <MenuItem onClick={() => { closeMenu(); onDelete?.(message, true); }} sx={{ color: '#c94843' }}>
            <ListItemIcon><DeleteForeverRounded fontSize="small" sx={{ color: '#c94843' }} /></ListItemIcon>
            <ListItemText>Eliminar para todos</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
}
