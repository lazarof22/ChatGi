import { useEffect, useMemo, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Dialog, DialogTitle, DialogContent, IconButton, Box, Typography, InputBase, CircularProgress, Button, Chip, Avatar,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ChatBubbleOutlineRounded from '@mui/icons-material/ChatBubbleOutlineRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import { GROUP_ICON_MAP } from '../../utils/constants.js';
import UserAvatar from '../common/UserAvatar.jsx';
import GroupAvatar from '../common/GroupAvatar.jsx';
import { useAuthStore } from '../../store/authStore.js';
import { useChatStore } from '../../store/chatStore.js';
import { api } from '../../services/api.js';
import { formatLastSeen, normalizeSearch } from '../../utils/format.js';

export default function ContactsDialog({ open, mode = 'contacts', onClose, onCreateGroup, onSelectConversation, onOpenSettings }) {
  const { enqueueSnackbar } = useSnackbar();
  const me = useAuthStore((s) => s.user);
  const conversations = useChatStore((s) => s.conversations);
  const upsertConversation = useChatStore((s) => s.upsertConversation);
  const setActiveId = useChatStore((s) => s.setActiveId);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [startingId, setStartingId] = useState(null);
  const isTeams = mode === 'teams';

  useEffect(() => {
    if (!open) return;
    setQuery('');
    if (isTeams) return;
    setLoading(true);
    api('/users', { silent401: true })
      .then((data) => setUsers(data.users || []))
      .catch(() => setUsers([]))
      .finally(() => setLoading(false));
  }, [open, isTeams]);

  const filteredUsers = useMemo(() => {
    const q = normalizeSearch(query.trim());
    return users.filter((u) => !q || normalizeSearch(`${u.fullName} ${u.username} ${u.department || ''} ${u.position || ''}`).includes(q));
  }, [users, query]);

  const isActive = (u) => u.accountStatus === 'approved' && u.enabled;
  const accountLabel = (u) => {
    if (u.accountStatus === 'pending') return 'Pendiente de aprobación';
    if (u.accountStatus === 'rejected') return 'Solicitud rechazada';
    if (u.accountStatus === 'approved' && !u.enabled) return 'Cuenta deshabilitada';
    return u.status === 'online' ? 'En línea' : u.lastSeen ? formatLastSeen(u.lastSeen, 'offline') : 'Sin conexión';
  };

  const groups = useMemo(() => {
    const q = normalizeSearch(query.trim());
    return conversations
      .filter((c) => c.type === 'group')
      .filter((c) => !q || normalizeSearch(`${c.name} ${(c.members || []).map((m) => m.fullName).join(' ')}`).includes(q));
  }, [conversations, query]);

  const startChat = async (user) => {
    setStartingId(user._id);
    try {
      const data = await api('/conversations', { method: 'POST', body: { type: 'direct', userId: user._id } });
      upsertConversation(data.conversation);
      setActiveId(data.conversation._id);
      onClose?.();
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo iniciar la conversación.', { variant: 'error' });
    } finally {
      setStartingId(null);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 800, pb: 1 }}>
        {isTeams ? 'Equipos y grupos' : 'Contactos'}
        <IconButton size="small" onClick={onClose} aria-label="Cerrar"><CloseRounded fontSize="small" /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        {isTeams && (
          <Button
            fullWidth
            variant="contained"
            startIcon={<GroupsRounded />}
            sx={{ mb: 1.6 }}
            onClick={() => { onClose?.(); onCreateGroup?.(); }}
          >
            Crear nuevo equipo
          </Button>
        )}
        <Box className="dialog-search" sx={{ mb: 1.4 }}>
          <SearchRounded sx={{ fontSize: 20, color: '#6f8f96' }} />
          <InputBase
            placeholder={isTeams ? 'Buscar equipo o miembro' : 'Buscar por nombre, usuario o departamento'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            sx={{ flex: 1, fontSize: 14 }}
            autoFocus
          />
        </Box>

        {!isTeams && !loading && (
          <Typography sx={{ fontSize: 12.4, color: '#7b969c', mb: 1 }}>
            {filteredUsers.length} de {users.length} usuario(s) registrado(s) · se muestran también los que están desconectados o pendientes
          </Typography>
        )}

        {isTeams ? (
          <Box sx={{ maxHeight: 440, overflowY: 'auto', pr: 0.5 }}>
            {groups.length === 0 ? (
              <Typography sx={{ textAlign: 'center', color: '#7c969c', py: 4, fontSize: 14 }}>
                {query ? 'No se encontraron equipos.' : 'Aún no perteneces a ningún equipo. Crea el primero.'}
              </Typography>
            ) : (
              groups.map((g) => (
                <button
                  key={g._id}
                  type="button"
                  className="forward-row"
                  onClick={() => { onSelectConversation?.(g._id); onClose?.(); }}
                >
                  <GroupAvatar conversation={g} size={42} />
                  <Box sx={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#163b43' }} noWrap>{g.name}</Typography>
                    <Typography sx={{ fontSize: 12.4, color: '#7b969c' }} noWrap>
                      {g.members?.length || 0} miembros{g.admins?.includes(me?._id) ? ' · Administrador' : ''}
                    </Typography>
                  </Box>
                  {g.unread > 0 && <Chip size="small" label={g.unread} color="warning" sx={{ height: 22, fontSize: 11.5 }} />}
                </button>
              ))
            )}
          </Box>
        ) : loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress size={26} sx={{ color: '#2f8f8a' }} /></Box>
        ) : filteredUsers.length === 0 ? (
          <Typography sx={{ textAlign: 'center', color: '#7c969c', py: 4, fontSize: 14 }}>
            {query ? 'No se encontraron contactos con esa búsqueda.' : 'No hay otros usuarios registrados todavía.'}
          </Typography>
        ) : (
          <Box sx={{ maxHeight: 440, overflowY: 'auto', pr: 0.5 }}>
            {filteredUsers.map((u) => (
              <Box key={u._id} className="forward-row" component="div" sx={{ cursor: 'default' }}>
                <UserAvatar user={u} size={42} showStatus status={u.status} />
                <Box sx={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#163b43' }} noWrap>{u.fullName}</Typography>
                  <Typography sx={{ fontSize: 12.4, color: '#7b969c' }} noWrap>
                    @{u.username} · {accountLabel(u)}
                  </Typography>
                  {(u.position || u.department) && (
                    <Typography sx={{ fontSize: 12.2, color: '#5e858b' }} noWrap>
                      {[u.position, u.department].filter(Boolean).join(' · ')}
                    </Typography>
                  )}
                </Box>
                {isActive(u) ? (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={startingId === u._id ? <CircularProgress size={14} /> : <ChatBubbleOutlineRounded />}
                    disabled={startingId === u._id}
                    onClick={() => startChat(u)}
                    sx={{ borderColor: '#cfe3e2', color: '#1d6a70', flexShrink: 0, minHeight: 34, px: 1.4 }}
                  >
                    Chatear
                  </Button>
                ) : (
                  <Chip
                    size="small"
                    label={u.accountStatus === 'pending' ? 'Pendiente' : u.accountStatus === 'rejected' ? 'Rechazado' : 'Deshabilitado'}
                    sx={{
                      flexShrink: 0,
                      fontWeight: 700,
                      bgcolor: u.accountStatus === 'pending' ? '#fdf1e3' : '#f1f1f3',
                      color: u.accountStatus === 'pending' ? '#b56a1c' : '#6c7178',
                    }}
                  />
                )}
              </Box>
            ))}
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}
