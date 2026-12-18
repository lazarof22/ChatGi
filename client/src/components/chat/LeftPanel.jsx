import { useMemo, useState } from 'react';
import { Box, Typography, Badge, Button } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import ForumRounded from '@mui/icons-material/ForumRounded';
import MarkChatUnreadRounded from '@mui/icons-material/MarkChatUnreadRounded';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import UserAvatar from '../common/UserAvatar.jsx';
import ConversationAvatar from '../common/ConversationAvatar.jsx';
import GroupAvatar from '../common/GroupAvatar.jsx';
import { useChatStore } from '../../store/chatStore.js';
import { useAuthStore } from '../../store/authStore.js';
import { formatListTime, getConversationMeta, normalizeSearch, previewText } from '../../utils/format.js';

export default function LeftPanel({ onSelectConversation, onCreateGroup, onOpenTeams, onOpenContacts, onOpenSettings }) {
  const user = useAuthStore((s) => s.user);
  const conversations = useChatStore((s) => s.conversations);
  const activeId = useChatStore((s) => s.activeId);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');

  const groups = useMemo(() => conversations.filter((c) => c.type === 'group').slice(0, 4), [conversations]);
  const unreadConversations = useMemo(() => conversations.filter((c) => !c.archived && c.unread > 0), [conversations]);
  const archivedCount = useMemo(() => conversations.filter((c) => c.archived).length, [conversations]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query.trim());
    return conversations.filter((conv) => {
      if (tab === 'all' && conv.archived) return false;
      if (tab === 'new' && (conv.archived || conv.unread <= 0)) return false;
      if (tab === 'archived' && !conv.archived) return false;
      if (!q) return true;
      const meta = getConversationMeta(conv, user?._id);
      const haystack = normalizeSearch(
        [meta.title, meta.handle, conv.otherUser?.username, previewText(conv.lastMessage, user?._id, conv), ...(conv.members || []).map((m) => `${m.fullName} ${m.username}`)].join(' ')
      );
      return haystack.includes(q);
    });
  }, [conversations, tab, query, user?._id]);

  return (
    <Box component="aside" className="left-panel">
      <Box className="lp-profile">
        <button type="button" className="lp-profile-btn" onClick={onOpenSettings} title="Ver mi perfil y ajustes">
          <UserAvatar user={user} name={user?.fullName} size={62} showStatus status="online" dotBorder="#ffffff" />
          <Box sx={{ minWidth: 0, textAlign: 'left' }}>
            <Typography className="lp-profile-name" noWrap>{user?.fullName}</Typography>
            <Typography className="lp-profile-handle" noWrap>@{user?.username}</Typography>
          </Box>
        </button>
      </Box>

      <Box className="lp-section-head">
        <Typography className="lp-section-title">Equipos</Typography>
        <button type="button" className="lp-link" onClick={onOpenTeams}>Ver todos</button>
      </Box>
      <Box className="lp-teams">
        {groups.map((g) => (
          <button
            key={g._id}
            type="button"
            className={`lp-team ${activeId === g._id ? 'active' : ''}`}
            onClick={() => onSelectConversation(g._id)}
            title={g.name}
          >
            <GroupAvatar conversation={g} size={42} />
            <span>{String(g.name || 'Equipo').trim()}</span>
          </button>
        ))}
        <button type="button" className="lp-team lp-team-add" onClick={onCreateGroup} title="Crear equipo">
          <span className="lp-team-plus"><AddRounded sx={{ fontSize: 24 }} /></span>
          <span>{groups.length ? 'Más' : 'Crear'}</span>
        </button>
      </Box>

      <Box className="lp-search">
        <SearchRounded sx={{ fontSize: 21, color: '#1f8a8a' }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar conversaciones"
          aria-label="Buscar conversaciones"
        />
        {query && (
          <button type="button" className="lp-search-clear" onClick={() => setQuery('')} aria-label="Limpiar búsqueda">×</button>
        )}
      </Box>

      <Box className="lp-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'all'} className={`lp-tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
          Todos
        </button>
        <button type="button" role="tab" aria-selected={tab === 'new'} className={`lp-tab ${tab === 'new' ? 'active' : ''}`} onClick={() => setTab('new')}>
          Nuevos
          {unreadConversations.length > 0 && <Badge badgeContent={unreadConversations.length} color="warning" max={99} sx={{ ml: 1.1 }} />}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'archived'} className={`lp-tab ${tab === 'archived' ? 'active' : ''}`} onClick={() => setTab('archived')}>
          Archivados
          {tab === 'archived' && archivedCount > 0 && <span className="lp-tab-count">{archivedCount}</span>}
        </button>
      </Box>

      <Box className="lp-list" role="list">
        {filtered.length === 0 ? (
          <Box className="lp-empty">
            {tab === 'new' ? <MarkChatUnreadRounded sx={{ fontSize: 44 }} /> : tab === 'archived' ? <Inventory2Rounded sx={{ fontSize: 44 }} /> : <ForumRounded sx={{ fontSize: 44 }} />}
            <Typography sx={{ fontWeight: 700, color: '#3d6570', mt: 1.2 }}>
              {query ? 'Sin resultados' : tab === 'new' ? 'No hay chats nuevos' : tab === 'archived' ? 'No tienes chats archivados' : 'Aún no tienes conversaciones'}
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#7a949a', mt: 0.5, textAlign: 'center', lineHeight: 1.5 }}>
              {query
                ? 'Prueba con otro nombre o palabra clave.'
                : tab === 'all'
                  ? 'Busca a un compañero en Contactos para iniciar un chat.'
                  : tab === 'new'
                    ? 'Los mensajes sin leer aparecerán aquí.'
                    : 'Archiva una conversación desde el menú de opciones.'}
            </Typography>
            {tab === 'all' && !query && (
              <Button variant="outlined" size="small" startIcon={<SearchRounded />} onClick={onOpenContacts} sx={{ mt: 2, borderRadius: '10px' }}>
                Buscar contactos
              </Button>
            )}
          </Box>
        ) : (
          filtered.map((conv) => {
            const meta = getConversationMeta(conv, user?._id);
            const last = conv.lastMessage;
            const preview = previewText(last, user?._id, conv);
            return (
              <button
                type="button"
                role="listitem"
                key={conv._id}
                className={`conv-item ${activeId === conv._id ? 'active' : ''}`}
                onClick={() => onSelectConversation(conv._id)}
              >
                <ConversationAvatar conversation={conv} size={46} />
                <Box className="conv-main">
                  <Box className="conv-top">
                    <Typography component="span" className="conv-name" noWrap>{meta.title}</Typography>
                    <Typography component="span" className="conv-time">{formatListTime(last?.createdAt || conv.createdAt)}</Typography>
                  </Box>
                  <Box className="conv-bottom">
                    <Typography component="span" className="conv-preview" noWrap>{preview}</Typography>
                    {conv.muted && <span className="conv-muted" title="Notificaciones silenciadas">🔕</span>}
                    {conv.unread > 0 && <span className="unread-badge">{conv.unread > 99 ? '99+' : conv.unread}</span>}
                  </Box>
                </Box>
              </button>
            );
          })
        )}
      </Box>
    </Box>
  );
}
