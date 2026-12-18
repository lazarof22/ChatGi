import { useState } from 'react';
import { Box, Typography, IconButton, Badge, Menu, MenuItem, ListItemIcon, ListItemText, Tooltip, Divider } from '@mui/material';
import MenuRounded from '@mui/icons-material/MenuRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import NotificationsRounded from '@mui/icons-material/NotificationsRounded';
import NotificationsOffRounded from '@mui/icons-material/NotificationsOffRounded';
import MoreVertRounded from '@mui/icons-material/MoreVertRounded';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import UnarchiveRounded from '@mui/icons-material/UnarchiveRounded';
import DeleteSweepRounded from '@mui/icons-material/DeleteSweepRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import LockOpenRounded from '@mui/icons-material/LockOpenRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import ConversationAvatar from '../common/ConversationAvatar.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { useChatStore } from '../../store/chatStore.js';
import { useAuthStore } from '../../store/authStore.js';
import { api } from '../../services/api.js';
import { useSnackbar } from 'notistack';
import { getConversationMeta, formatLastSeen } from '../../utils/format.js';

export default function ChatHeader({ conversation, onToggleInfo, onOpenGroup, onOpenSearch, searchOpen, onOpenMobileList }) {
  const { enqueueSnackbar } = useSnackbar();
  const user = useAuthStore((s) => s.user);
  const upsertConversation = useChatStore((s) => s.upsertConversation);
  const setActiveId = useChatStore((s) => s.setActiveId);
  const removeConversation = useChatStore((s) => s.removeConversation);
  const clearMessages = useChatStore((s) => s.clearMessages);
  const [anchor, setAnchor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const meta = getConversationMeta(conversation, user?._id);
  const conv = conversation;

  const closeMenu = () => setAnchor(null);

  const updateFlags = async (flags, message) => {
    closeMenu();
    try {
      const data = await api(`/conversations/${conv._id}/flags`, { method: 'PATCH', body: flags });
      upsertConversation(data.conversation);
      enqueueSnackbar(message, { variant: 'success' });
      if (flags.archived === true) setActiveId(null);
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo actualizar la conversación.', { variant: 'error' });
    }
  };

  const doConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.type === 'clear') {
        await api(`/conversations/${conv._id}/clear`, { method: 'POST' });
        clearMessages(conv._id);
        enqueueSnackbar('Chat vaciado para ti.', { variant: 'success' });
      } else if (confirm.type === 'leave') {
        await api(`/conversations/${conv._id}/members/${user._id}`, { method: 'DELETE' });
        removeConversation(conv._id);
        enqueueSnackbar('Has salido del equipo.', { variant: 'success' });
      }
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo completar la acción.', { variant: 'error' });
    } finally {
      setBusy(false);
      setConfirm(null);
      closeMenu();
    }
  };

  const isGroup = conv.type === 'group';
  const isAdmin = isGroup && conv.admins?.includes(user?._id);

  return (
    <Box className="chat-header">
      <IconButton className="chat-mobile-menu" onClick={onOpenMobileList} aria-label="Abrir conversaciones" size="small">
        <MenuRounded />
      </IconButton>

      <button type="button" className="chat-header-user" onClick={onToggleInfo} title="Ver información">
        <ConversationAvatar conversation={conv} size={46} />
        <Box sx={{ minWidth: 0, textAlign: 'left' }}>
          <Typography className="chat-header-name" noWrap>{meta.title}</Typography>
          {isGroup ? (
            <Typography className="chat-header-status" noWrap>{meta.subtitle}</Typography>
          ) : (
            <Typography className="chat-header-status" noWrap sx={{ display: 'flex', alignItems: 'center', gap: 0.7 }}>
              <span className={`presence-dot ${meta.online ? 'online' : ''}`} />
              {meta.online ? 'En línea' : conv.otherUser ? formatLastSeen(conv.otherUser.lastSeen, 'offline') : 'No disponible'}
            </Typography>
          )}
        </Box>
      </button>

      <Box className="chat-header-actions">
        <Tooltip title="Buscar mensajes">
          <IconButton className={searchOpen ? 'active' : ''} onClick={onOpenSearch} aria-label="Buscar mensajes">
            <SearchRounded />
          </IconButton>
        </Tooltip>
        <Tooltip title={conv.muted ? 'Activar notificaciones' : 'Silenciar notificaciones'}>
          <IconButton onClick={() => updateFlags({ muted: !conv.muted }, conv.muted ? 'Notificaciones activadas.' : 'Notificaciones silenciadas.')} aria-label="Notificaciones">
            {conv.muted ? (
              <NotificationsOffRounded sx={{ color: '#8ba3a8' }} />
            ) : (
              <Badge badgeContent={conv.unread} color="error" max={99} overlap="circular">
                <NotificationsRounded />
              </Badge>
            )}
          </IconButton>
        </Tooltip>
        <span className="header-sep" />
        <Tooltip title="Opciones">
          <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Opciones de la conversación">
            <MoreVertRounded />
          </IconButton>
        </Tooltip>
      </Box>

      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={closeMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 235, mt: 0.8 } } }}
      >
        <MenuItem onClick={() => { closeMenu(); onToggleInfo(); }}>
          <ListItemIcon><InfoOutlined fontSize="small" /></ListItemIcon>
          <ListItemText>{isGroup ? 'Info. del equipo' : 'Ver contacto'}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { closeMenu(); onOpenSearch(); }}>
          <ListItemIcon><SearchRounded fontSize="small" /></ListItemIcon>
          <ListItemText>Buscar mensajes</ListItemText>
        </MenuItem>
        {isAdmin && (
          <MenuItem onClick={() => { closeMenu(); onOpenGroup(); }}>
            <ListItemIcon><EditRounded fontSize="small" /></ListItemIcon>
            <ListItemText>Editar equipo</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={() => updateFlags({ muted: !conv.muted }, conv.muted ? 'Notificaciones activadas.' : 'Notificaciones silenciadas.')}>
          <ListItemIcon>{conv.muted ? <NotificationsRounded fontSize="small" /> : <NotificationsOffRounded fontSize="small" />}</ListItemIcon>
          <ListItemText>{conv.muted ? 'Activar notificaciones' : 'Silenciar notificaciones'}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => updateFlags({ archived: !conv.archived }, conv.archived ? 'Conversación desarchivada.' : 'Conversación archivada.')}>
          <ListItemIcon>{conv.archived ? <UnarchiveRounded fontSize="small" /> : <Inventory2Rounded fontSize="small" />}</ListItemIcon>
          <ListItemText>{conv.archived ? 'Desarchivar chat' : 'Archivar chat'}</ListItemText>
        </MenuItem>
        {!isGroup && (
          <MenuItem onClick={() => updateFlags({ blocked: !conv.blocked }, conv.blocked ? 'Contacto desbloqueado.' : 'Contacto bloqueado.')}>
            <ListItemIcon>{conv.blocked ? <LockOpenRounded fontSize="small" /> : <BlockRounded fontSize="small" />}</ListItemIcon>
            <ListItemText>{conv.blocked ? 'Desbloquear contacto' : 'Bloquear contacto'}</ListItemText>
          </MenuItem>
        )}
        <Divider sx={{ my: 0.6 }} />
        <MenuItem
          onClick={() => { closeMenu(); setConfirm({ type: 'clear', title: 'Vaciar chat', message: 'Se ocultarán todos los mensajes de esta conversación solo para ti. Los demás miembros conservarán su historial.', confirmLabel: 'Vaciar chat' }); }}
        >
          <ListItemIcon><DeleteSweepRounded fontSize="small" /></ListItemIcon>
          <ListItemText>Vaciar chat</ListItemText>
        </MenuItem>
        {isGroup && (
          <MenuItem
            onClick={() => { closeMenu(); setConfirm({ type: 'leave', title: 'Salir del equipo', message: `¿Seguro que deseas salir de "${conv.name}"? Dejarás de recibir sus mensajes.`, confirmLabel: 'Salir del equipo' }); }}
            sx={{ color: '#d9534f' }}
          >
            <ListItemIcon><LogoutRounded fontSize="small" sx={{ color: '#d9534f' }} /></ListItemIcon>
            <ListItemText>Salir del equipo</ListItemText>
          </MenuItem>
        )}
      </Menu>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        danger={confirm?.type !== 'clear'}
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={doConfirm}
      />
    </Box>
  );
}
