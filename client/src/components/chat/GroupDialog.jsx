import { useEffect, useMemo, useRef, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography, IconButton, InputBase, CircularProgress, Tooltip, Avatar,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import PhotoCameraRounded from '@mui/icons-material/PhotoCameraRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import GroupAvatar from '../common/GroupAvatar.jsx';
import UserAvatar from '../common/UserAvatar.jsx';
import { GROUP_COLORS, GROUP_ICONS, GROUP_ICON_MAP } from '../../utils/constants.js';
import { useAuthStore } from '../../store/authStore.js';
import { useChatStore } from '../../store/chatStore.js';
import { api } from '../../services/api.js';
import { normalizeSearch } from '../../utils/format.js';

export default function GroupDialog({ open, mode = 'create', conversation = null, onClose }) {
  const { enqueueSnackbar } = useSnackbar();
  const me = useAuthStore((s) => s.user);
  const upsertConversation = useChatStore((s) => s.upsertConversation);
  const setActiveId = useChatStore((s) => s.setActiveId);
  const isEdit = mode === 'edit' && conversation;

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('groups');
  const [color, setColor] = useState('#1f8a8a');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selected, setSelected] = useState([]);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setName(isEdit ? conversation.name || '' : '');
    setIcon(isEdit ? conversation.icon || 'groups' : 'groups');
    setColor(isEdit ? conversation.color || '#1f8a8a' : GROUP_COLORS[Math.floor(Math.random() * 4)]);
    setQuery('');
    setSelected([]);
    setAvatarFile(null);
    setAvatarPreview('');
    setLoadingUsers(true);
    api('/users', { silent401: true })
      .then((data) => setUsers(data.users || []))
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, conversation?._id]);

  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const existingIds = useMemo(() => new Set((conversation?.members || []).map((m) => m._id)), [conversation]);
  const selectableUsers = useMemo(() => {
    const q = normalizeSearch(query.trim());
    return users
      .filter((u) => u._id !== me?._id)
      .filter((u) => u.accountStatus === 'approved' && u.enabled)
      .filter((u) => (isEdit ? !existingIds.has(u._id) : true))
      .filter((u) => !q || normalizeSearch(`${u.fullName} ${u.username} ${u.department || ''} ${u.position || ''}`).includes(q));
  }, [users, query, me?._id, isEdit, existingIds]);

  const toggle = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const pickAvatar = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      enqueueSnackbar('Selecciona una imagen (JPG, PNG, WebP o GIF).', { variant: 'warning' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      enqueueSnackbar('La imagen no puede superar 5 MB.', { variant: 'warning' });
      return;
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const uploadAvatar = async (convId) => {
    const fd = new FormData();
    fd.append('avatar', avatarFile, avatarFile.name);
    return api(`/conversations/${convId}/avatar`, { method: 'POST', formData: fd });
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      enqueueSnackbar('El nombre del equipo debe tener entre 2 y 80 caracteres.', { variant: 'warning' });
      return;
    }
    if (!isEdit && selected.length === 0) {
      enqueueSnackbar('Selecciona al menos un miembro para el equipo.', { variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      if (!isEdit) {
        const data = await api('/conversations', {
          method: 'POST',
          body: { type: 'group', name: trimmed, memberIds: selected, icon, color },
        });
        let conv = data.conversation;
        if (avatarFile) {
          try {
            const up = await uploadAvatar(conv._id);
            conv = up.conversation || conv;
          } catch (err) {
            enqueueSnackbar(`Equipo creado, pero no se pudo subir la foto: ${err?.message || 'error'}`, { variant: 'warning' });
          }
        }
        upsertConversation(conv);
        setActiveId(conv._id);
        enqueueSnackbar(`Equipo "${conv.name}" creado.`, { variant: 'success' });
        onClose?.();
        return;
      }

      const data = await api(`/conversations/${conversation._id}`, { method: 'PATCH', body: { name: trimmed, icon, color } });
      let conv = data.conversation;
      if (avatarFile) {
        const up = await uploadAvatar(conversation._id);
        conv = up.conversation || conv;
      }
      if (selected.length > 0) {
        const added = await api(`/conversations/${conversation._id}/members`, { method: 'POST', body: { userIds: selected } });
        conv = added.conversation || conv;
      }
      upsertConversation(conv);
      enqueueSnackbar(selected.length > 0 ? `Equipo actualizado y ${selected.length} miembro(s) agregado(s).` : 'Equipo actualizado.', { variant: 'success' });
      onClose?.();
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo guardar el equipo.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const previewConv = { name: name || 'Equipo', icon, color, avatarUrl: avatarPreview || '' };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 800, pb: 1 }}>
        {isEdit ? 'Editar equipo' : 'Crear nuevo equipo'}
        <IconButton size="small" onClick={onClose} disabled={saving} aria-label="Cerrar"><CloseRounded fontSize="small" /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 2 }}>
          <Box sx={{ position: 'relative' }}>
            <GroupAvatar conversation={previewConv} size={70} />
            <Tooltip title="Subir foto del equipo (opcional)">
              <IconButton
                size="small"
                onClick={() => fileRef.current?.click()}
                sx={{ position: 'absolute', right: -6, bottom: -6, bgcolor: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.18)', '&:hover': { bgcolor: '#f1f8f7' }, width: 28, height: 28 }}
                aria-label="Subir foto del equipo"
              >
                <PhotoCameraRounded sx={{ fontSize: 16, color: '#1f7f7f' }} />
              </IconButton>
            </Tooltip>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickAvatar} />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#5d7d84', mb: 0.6 }}>Nombre del equipo</Typography>
            <Box className="dialog-field">
              <InputBase
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Equipo de Desarrollo"
                inputProps={{ maxLength: 80, 'aria-label': 'Nombre del equipo' }}
                sx={{ flex: 1, fontSize: 14.5, fontWeight: 600 }}
                autoFocus
              />
              <Typography sx={{ fontSize: 11.5, color: '#93a9ae' }}>{name.length}/80</Typography>
            </Box>
          </Box>
        </Box>

        <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#5d7d84', mb: 0.8 }}>Icono</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.9, mb: 2 }}>
          {GROUP_ICONS.map(({ key, label, Icon }) => (
            <Tooltip key={key} title={label}>
              <button
                type="button"
                className={`icon-choice ${icon === key ? 'active' : ''}`}
                style={icon === key ? { background: color, color: '#fff', borderColor: color } : undefined}
                onClick={() => setIcon(key)}
                aria-label={`Icono ${label}`}
              >
                <Icon sx={{ fontSize: 21 }} />
              </button>
            </Tooltip>
          ))}
        </Box>

        <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#5d7d84', mb: 0.8 }}>Color</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2.2 }}>
          {GROUP_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-choice ${color === c ? 'active' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
            >
              {color === c && <CheckRounded sx={{ fontSize: 17, color: '#fff' }} />}
            </button>
          ))}
        </Box>

        <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#5d7d84', mb: 0.8 }}>
          {isEdit ? 'Agregar miembros' : 'Miembros del equipo'}
          {selected.length > 0 && <span style={{ color: '#1f8a8a' }}> · {selected.length} seleccionado{selected.length === 1 ? '' : 's'}</span>}
        </Typography>
        <Box className="dialog-search" sx={{ mb: 1 }}>
          <SearchRounded sx={{ fontSize: 20, color: '#6f8f96' }} />
          <InputBase placeholder="Buscar por nombre, usuario o departamento" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, fontSize: 14 }} />
        </Box>
        <Box className="member-picker">
          {loadingUsers ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={24} sx={{ color: '#2f8f8a' }} /></Box>
          ) : selectableUsers.length === 0 ? (
            <Typography sx={{ textAlign: 'center', color: '#7f979d', py: 3, fontSize: 13.5 }}>
              {isEdit ? 'No hay más usuarios disponibles para agregar.' : 'No se encontraron usuarios disponibles.'}
            </Typography>
          ) : (
            selectableUsers.map((u) => {
              const checked = selected.includes(u._id);
              return (
                <button key={u._id} type="button" className={`forward-row ${checked ? 'selected' : ''}`} onClick={() => toggle(u._id)}>
                  <UserAvatar user={u} size={38} showStatus status={u.status} />
                  <Box sx={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13.8, color: '#163b43' }} noWrap>{u.fullName}</Typography>
                    <Typography sx={{ fontSize: 12.3, color: '#7b969c' }} noWrap>@{u.username}{u.position ? ` · ${u.position}` : ''}</Typography>
                  </Box>
                  <span className={`pick-check ${checked ? 'on' : ''}`}>{checked ? <CheckRounded sx={{ fontSize: 16 }} /> : <AddRounded sx={{ fontSize: 16 }} />}</span>
                </button>
              );
            })
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={saving} sx={{ borderColor: '#d9e7e7', color: '#53737a' }}>Cancelar</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving || loadingUsers}>
          {saving && <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />}
          {isEdit ? 'Guardar cambios' : selected.length > 0 ? `Crear equipo (${selected.length + 1})` : 'Crear equipo'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
