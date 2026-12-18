import { useEffect, useMemo, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, IconButton, Tabs, Tab, Avatar, Chip, Tooltip, CircularProgress, Button, Divider, InputBase,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import EmailRounded from '@mui/icons-material/EmailRounded';
import PhoneRounded from '@mui/icons-material/PhoneRounded';
import BadgeRounded from '@mui/icons-material/BadgeRounded';
import BusinessRounded from '@mui/icons-material/BusinessRounded';
import CakeRounded from '@mui/icons-material/CakeRounded';
import WcRounded from '@mui/icons-material/WcRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import PersonAddAltRounded from '@mui/icons-material/PersonAddAltRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import StarBorderRounded from '@mui/icons-material/StarBorderRounded';
import PersonRemoveRounded from '@mui/icons-material/PersonRemoveRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import { fileVisual } from './FileCard.jsx';
import ConversationAvatar from '../common/ConversationAvatar.jsx';
import UserAvatar from '../common/UserAvatar.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { useAuthStore } from '../../store/authStore.js';
import { useChatStore } from '../../store/chatStore.js';
import { api } from '../../services/api.js';
import {
  formatBytes, formatBirthDate, formatDateLong, formatDateTime, formatLastSeen, getConversationMeta, normalizeSearch,
} from '../../utils/format.js';

const GENDER_LABELS = {
  masculino: 'Masculino',
  femenino: 'Femenino',
  otro: 'Otro',
  prefiero_no_decir: 'Prefiero no decirlo',
};

function InfoRow({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <Box className="info-row">
      <span className="info-row-ic"><Icon sx={{ fontSize: 19 }} /></span>
      <Box sx={{ minWidth: 0 }}>
        <Typography className="info-row-label">{label}</Typography>
        <Typography className="info-row-value">{value}</Typography>
      </Box>
    </Box>
  );
}

export default function InfoPanel({ conversation, open, onClose, onOpenGroup, onAddMembers, onOpenLightbox, refreshKey = 0 }) {
  const { enqueueSnackbar } = useSnackbar();
  const me = useAuthStore((s) => s.user);
  const removeConversation = useChatStore((s) => s.removeConversation);
  const upsertConversation = useChatStore((s) => s.upsertConversation);
  const [tab, setTab] = useState(0);
  const [media, setMedia] = useState([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [fileQuery, setFileQuery] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const convId = conversation?._id;
  const isGroup = conversation?.type === 'group';
  const meta = getConversationMeta(conversation, me?._id);
  const isGroupAdmin = isGroup && conversation?.admins?.includes(me?._id);

  useEffect(() => {
    setTab(0);
    setFileQuery('');
  }, [convId]);

  useEffect(() => {
    if (!convId || !open) return undefined;
    let cancelled = false;
    setMediaLoading(true);
    api(`/conversations/${convId}/media`, { silent401: true })
      .then((data) => { if (!cancelled) setMedia(data.files || []); })
      .catch(() => { if (!cancelled) setMedia([]); })
      .finally(() => { if (!cancelled) setMediaLoading(false); });
    return () => { cancelled = true; };
  }, [convId, open, refreshKey]);

  const images = useMemo(() => media.filter((f) => f.category === 'imagen'), [media]);
  const files = useMemo(() => {
    const q = normalizeSearch(fileQuery.trim());
    return media
      .filter((f) => f.category !== 'imagen')
      .filter((f) => !q || normalizeSearch(f.originalName || '').includes(q));
  }, [media, fileQuery]);

  if (!conversation) return null;

  const other = conversation.otherUser;
  const admins = conversation.admins || [];

  const toggleAdmin = async (userId) => {
    const making = !admins.includes(userId);
    try {
      const data = await api(`/conversations/${convId}/admins`, { method: 'PATCH', body: { userId, action: making ? 'add' : 'remove' } });
      upsertConversation(data.conversation);
      enqueueSnackbar(making ? 'Permisos de administrador otorgados.' : 'Permisos de administrador retirados.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo actualizar el rol.', { variant: 'error' });
    }
  };

  const doConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.type === 'leave') {
        await api(`/conversations/${convId}/members/${me._id}`, { method: 'DELETE' });
        removeConversation(convId);
        enqueueSnackbar('Has salido del equipo.', { variant: 'success' });
      } else if (confirm.type === 'remove') {
        await api(`/conversations/${convId}/members/${confirm.userId}`, { method: 'DELETE' });
        enqueueSnackbar('Miembro eliminado del equipo.', { variant: 'success' });
        try { const data = await api(`/conversations/${convId}/messages?limit=1`, { silent401: true }); } catch { /* ignorar */ }
      }
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo completar la acción.', { variant: 'error' });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  return (
    <Box component="aside" className={`info-panel ${open ? 'open' : 'closed'}`} aria-hidden={!open}>
      <Box className="info-hero">
        <svg className="info-hero-wave" viewBox="0 0 320 150" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="ih-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#2f9c98" />
              <stop offset="0.55" stopColor="#21807f" />
              <stop offset="1" stopColor="#176266" />
            </linearGradient>
            <pattern id="ih-p" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
              <path d="M0 13 Q 6.5 3 13 13 T 26 13" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
            </pattern>
          </defs>
          <rect width="320" height="150" fill="url(#ih-g)" />
          <rect width="320" height="150" fill="url(#ih-p)" />
          <path d="M0 108 C 60 80 110 132 170 112 C 230 92 270 118 320 96 V150 H0 Z" fill="rgba(255,255,255,0.10)" />
          <path d="M0 126 C 70 102 130 146 200 124 C 250 108 290 130 320 118 V150 H0 Z" fill="rgba(255,255,255,0.12)" />
          <circle cx="270" cy="34" r="46" fill="rgba(255,255,255,0.06)" />
          <circle cx="42" cy="24" r="28" fill="rgba(255,255,255,0.05)" />
        </svg>
        <IconButton className="info-close" onClick={onClose} size="small" aria-label="Cerrar panel de información">
          <CloseRounded sx={{ fontSize: 20 }} />
        </IconButton>
        <Box className="info-avatar-wrap">
          <ConversationAvatar conversation={conversation} size={86} showStatus={!isGroup} sx={{ border: '4px solid #ffffff', boxShadow: '0 8px 24px rgba(8,50,58,0.25)', borderRadius: '50%', bgcolor: '#fff' }} />
        </Box>
      </Box>

      <Box className="info-head">
        <Typography className="info-name" noWrap>{meta.title}</Typography>
        <Typography className="info-handle" noWrap>
          {isGroup ? meta.handle : meta.online ? 'En línea' : other ? formatLastSeen(other.lastSeen, 'offline') : 'No disponible'}
        </Typography>
        {!isGroup && other && (
          <Box sx={{ display: 'flex', gap: 0.6, mt: 0.8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {other.department && <Chip size="small" label={other.department} sx={{ bgcolor: '#e9f6f4', color: '#1e6f70', fontSize: 11.5, height: 23 }} />}
            {other.position && <Chip size="small" label={other.position} sx={{ bgcolor: '#f1f3fa', color: '#4a5a92', fontSize: 11.5, height: 23 }} />}
          </Box>
        )}
        {isGroup && (
          <Box sx={{ display: 'flex', gap: 0.8, mt: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Chip size="small" label={`${conversation.members?.length || 0} miembros`} sx={{ bgcolor: '#e9f6f4', color: '#1e6f70', fontSize: 11.5, height: 23 }} />
            {isGroupAdmin && <Chip size="small" label="Eres administrador" sx={{ bgcolor: '#fdf1e3', color: '#b56a1c', fontSize: 11.5, height: 23 }} />}
          </Box>
        )}
      </Box>

      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="fullWidth"
        sx={{ px: 1.5, minHeight: 42, '& .MuiTab-root': { minHeight: 42, fontSize: 12.5, fontWeight: 700, textTransform: 'none', color: '#6f8c92' }, '& .Mui-selected': { color: '#1c7c7e' }, '& .MuiTabs-indicator': { backgroundColor: '#2a9792', height: 3, borderRadius: 3 } }}
      >
        <Tab label="Información" />
        <Tab label={`Archivos${files.length ? ` (${files.length})` : ''}`} />
        <Tab label={`Fotos${images.length ? ` (${images.length})` : ''}`} />
      </Tabs>

      <Box className="info-body">
        {tab === 0 && (
          <>
            {!isGroup && other && (
              <>
                <Typography className="info-section-title">Datos de contacto</Typography>
                <Box className="info-card">
                  <InfoRow icon={EmailRounded} label="Correo electrónico" value={other.email} />
                  <InfoRow icon={PhoneRounded} label="Teléfono" value={other.phone} />
                  <InfoRow icon={BusinessRounded} label="Departamento" value={other.department} />
                  <InfoRow icon={BadgeRounded} label="Cargo" value={other.position} />
                  <InfoRow icon={CakeRounded} label="Cumpleaños" value={formatBirthDate(other.birthDate)} />
                  <InfoRow icon={WcRounded} label="Género" value={GENDER_LABELS[other.gender]} />
                  {!other.email && !other.phone && !other.department && !other.position && !other.birthDate && !other.gender && (
                    <Typography sx={{ fontSize: 13, color: '#81999e', textAlign: 'center', py: 1.5 }}>Este contacto aún no ha completado su perfil.</Typography>
                  )}
                </Box>
                {conversation.blocked && (
                  <Box className="info-warning">
                    <LockRounded sx={{ fontSize: 17 }} /> Has bloqueado a este contacto. No podrá intercambiar mensajes contigo hasta que lo desbloquees.
                  </Box>
                )}
              </>
            )}

            {isGroup && (
              <>
                <Typography className="info-section-title">
                  Miembros ({conversation.members?.length || 0})
                </Typography>
                {isGroupAdmin && (
                  <Box sx={{ display: 'flex', gap: 1, mb: 1.4 }}>
                    <Button size="small" variant="outlined" startIcon={<EditRounded />} onClick={onOpenGroup} sx={{ flex: 1, borderColor: '#cfe3e2', color: '#1d6a70' }}>
                      Editar equipo
                    </Button>
                    <Button size="small" variant="outlined" startIcon={<PersonAddAltRounded />} onClick={onAddMembers} sx={{ flex: 1, borderColor: '#cfe3e2', color: '#1d6a70' }}>
                      Agregar
                    </Button>
                  </Box>
                )}
                <Box className="info-members">
                  {(conversation.members || []).map((m) => {
                    const isSelf = m._id === me?._id;
                    const isAdmin = admins.includes(m._id);
                    return (
                      <Box key={m._id} className="info-member">
                        <UserAvatar user={m} size={38} showStatus status={m.status} />
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                            <Typography className="info-member-name" noWrap>{m.fullName}{isSelf ? ' (tú)' : ''}</Typography>
                            {isAdmin && (
                              <Tooltip title="Administrador del equipo">
                                <StarRounded sx={{ fontSize: 15, color: '#e6a23c' }} />
                              </Tooltip>
                            )}
                          </Box>
                          <Typography className="info-member-sub" noWrap>
                            @{m.username}{m.position ? ` · ${m.position}` : ''}
                          </Typography>
                        </Box>
                        {isGroupAdmin && !isSelf && (
                          <>
                            <Tooltip title={isAdmin ? 'Quitar administrador' : 'Hacer administrador'}>
                              <IconButton size="small" onClick={() => toggleAdmin(m._id)} aria-label="Cambiar rol de administrador">
                                {isAdmin ? <StarRounded sx={{ fontSize: 18, color: '#e6a23c' }} /> : <StarBorderRounded sx={{ fontSize: 18, color: '#7f9aa0' }} />}
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Quitar del equipo">
                              <IconButton size="small" onClick={() => setConfirm({ type: 'remove', userId: m._id, name: m.fullName })} aria-label="Quitar miembro">
                                <PersonRemoveRounded sx={{ fontSize: 18, color: '#c76862' }} />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                      </Box>
                    );
                  })}
                </Box>
                <Box className="info-card" sx={{ mt: 1.6 }}>
                  <InfoRow icon={BadgeRounded} label="Creado" value={formatDateLong(conversation.createdAt)} />
                </Box>
              </>
            )}
          </>
        )}

        {tab === 1 && (
          <>
            <Box className="info-search">
              <SearchRounded sx={{ fontSize: 19, color: '#6f8f96' }} />
              <InputBase placeholder="Buscar archivo por nombre" value={fileQuery} onChange={(e) => setFileQuery(e.target.value)} sx={{ flex: 1, fontSize: 13.5 }} />
            </Box>
            {mediaLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress size={24} sx={{ color: '#2f8f8a' }} /></Box>
            ) : files.length === 0 ? (
              <Box className="info-empty">
                <Typography sx={{ fontWeight: 700, color: '#486c74', fontSize: 14 }}>{fileQuery ? 'Sin resultados' : 'No hay archivos compartidos'}</Typography>
                <Typography sx={{ fontSize: 12.5, color: '#81999e', mt: 0.5, textAlign: 'center' }}>Los documentos, audios, videos y comprimidos enviados en este chat aparecerán aquí.</Typography>
              </Box>
            ) : (
              <Box className="info-files">
                {files.map((f) => {
                  const { Icon, bg, color } = fileVisual(f.category, f.ext);
                  return (
                    <Box key={f._id} className="info-file">
                      <span className="file-ic" style={{ background: bg, color }}><Icon sx={{ fontSize: 21 }} /></span>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography className="file-name" noWrap title={f.originalName}>{f.originalName}</Typography>
                        <Typography className="file-meta">{formatBytes(f.size)} · {formatDateTime(f.createdAt)}</Typography>
                      </Box>
                      <Tooltip title="Descargar">
                        <IconButton component="a" href={`/api/files/${f._id}?download=1`} size="small" aria-label={`Descargar ${f.originalName}`}>
                          <DownloadRounded sx={{ fontSize: 19 }} />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  );
                })}
              </Box>
            )}
          </>
        )}

        {tab === 2 && (
          <>
            {mediaLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress size={24} sx={{ color: '#2f8f8a' }} /></Box>
            ) : images.length === 0 ? (
              <Box className="info-empty">
                <Typography sx={{ fontWeight: 700, color: '#486c74', fontSize: 14 }}>Sin fotos todavía</Typography>
                <Typography sx={{ fontSize: 12.5, color: '#81999e', mt: 0.5, textAlign: 'center' }}>Las imágenes compartidas en la conversación se mostrarán en esta galería.</Typography>
              </Box>
            ) : (
              <Box className="info-gallery">
                {images.map((img, idx) => (
                  <button
                    key={img._id}
                    type="button"
                    className="info-gallery-item"
                    onClick={() => onOpenLightbox?.({ images, index: idx, senderName: null, createdAt: img.createdAt })}
                    aria-label={`Abrir imagen ${img.originalName}`}
                  >
                    <img src={`/api/files/${img._id}?inline=1`} alt={img.originalName} loading="lazy" />
                  </button>
                ))}
              </Box>
            )}
          </>
        )}
      </Box>

      {isGroup && (
        <Box className="info-footer">
          <Divider sx={{ mb: 1.2 }} />
          <Button
            fullWidth
            size="small"
            color="error"
            variant="text"
            startIcon={<LogoutRounded />}
            onClick={() => setConfirm({ type: 'leave' })}
          >
            Salir del equipo
          </Button>
        </Box>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.type === 'leave' ? 'Salir del equipo' : 'Quitar miembro'}
        message={
          confirm?.type === 'leave'
            ? `¿Seguro que deseas salir de "${conversation.name}"? Dejarás de recibir sus mensajes y no podrás ver el historial hasta que te agreguen de nuevo.`
            : `¿Quitar a ${confirm?.name || 'este miembro'} del equipo?`
        }
        confirmLabel={confirm?.type === 'leave' ? 'Salir' : 'Quitar'}
        danger
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={doConfirm}
      />
    </Box>
  );
}
