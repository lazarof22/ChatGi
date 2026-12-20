import { useEffect, useMemo, useRef, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton, Box, Typography, Button, Tabs, Tab, CircularProgress,
  Switch, FormControlLabel, TextField, MenuItem, Alert, Chip, Tooltip,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import PhotoCameraRounded from '@mui/icons-material/PhotoCameraRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import NotificationsActiveRounded from '@mui/icons-material/NotificationsActiveRounded';
import VolumeUpRounded from '@mui/icons-material/VolumeUpRounded';
import VolumeOffRounded from '@mui/icons-material/VolumeOffRounded';
import BadgeRounded from '@mui/icons-material/BadgeRounded';
import UserAvatar from '../common/UserAvatar.jsx';
import DateField from '../common/DateField.jsx';
import { GENDER_OPTIONS } from '../../utils/constants.js';
import { useAuthStore } from '../../store/authStore.js';
import { api } from '../../services/api.js';
import { toDateInput } from '../../utils/format.js';
import { playNotificationSound, unlockAudio } from '../../services/sound.js';
import { notificationPermission, requestNotificationPermission, showDesktopNotification } from '../../services/notifications.js';

const EMAIL_RX = /^[^\s@]+@(gmail\.com|correo\.co\.cu)$/i;

function ProfileTab({ onClose }) {
  const { enqueueSnackbar } = useSnackbar();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', birthDate: '', gender: '', position: '', department: '' });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!user) return;
    setForm({
      fullName: user.fullName || '',
      email: user.email || '',
      phone: user.phone || '',
      birthDate: toDateInput(user.birthDate),
      gender: user.gender || '',
      position: user.position || '',
      department: user.department || '',
    });
  }, [user]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const uploadAvatar = async (e) => {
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
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file, file.name);
      const data = await api('/users/me/avatar', { method: 'POST', formData: fd });
      setUser(data.user);
      enqueueSnackbar('Foto de perfil actualizada.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo actualizar la foto.', { variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (form.fullName.trim().length < 3) {
      enqueueSnackbar('El nombre completo debe tener al menos 3 caracteres.', { variant: 'warning' });
      return;
    }
    if (!EMAIL_RX.test(form.email.trim())) {
      enqueueSnackbar('El correo debe ser @gmail.com o @correo.co.cu.', { variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const data = await api('/users/me', { method: 'PUT', body: { ...form, birthDate: form.birthDate || null } });
      setUser(data.user);
      enqueueSnackbar(data.message || 'Perfil actualizado correctamente.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo guardar el perfil.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogContent sx={{ pt: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2.4 }}>
          <Box sx={{ position: 'relative' }}>
            <UserAvatar user={user} size={84} />
            <IconButton
              size="small"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              sx={{ position: 'absolute', right: -4, bottom: -4, bgcolor: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.18)', '&:hover': { bgcolor: '#f1f8f7' }, width: 30, height: 30 }}
              aria-label="Cambiar foto de perfil"
            >
              {uploading ? <CircularProgress size={15} /> : <PhotoCameraRounded sx={{ fontSize: 17, color: '#1f7f7f' }} />}
            </IconButton>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={uploadAvatar} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: 17, color: '#12343b' }} noWrap>{user?.fullName}</Typography>
            <Typography sx={{ fontSize: 13.5, color: '#6d8a91', mb: 0.8 }}>@{user?.username}</Typography>
            <Chip size="small" icon={<BadgeRounded sx={{ fontSize: 15 }} />} label="Cuenta aprobada y activa" sx={{ bgcolor: '#e6f6ef', color: '#1a8164', fontSize: 11.5, height: 24 }} />
          </Box>
        </Box>

        <Box className="form-grid-2">
          <TextField label="Nombre completo" value={form.fullName} onChange={set('fullName')} size="small" fullWidth />
          <TextField label="Correo electrónico" value={form.email} onChange={set('email')} size="small" fullWidth helperText="Solo @gmail.com o @correo.co.cu" />
          <TextField label="Teléfono" value={form.phone} onChange={set('phone')} size="small" fullWidth />
          <DateField
            label="Fecha de nacimiento"
            value={form.birthDate}
            onChange={(birthDate) => setForm((f) => ({ ...f, birthDate }))}
            maxDate={new Date()}
            size="small"
            fullWidth
          />
          <TextField label="Género" select value={form.gender} onChange={set('gender')} size="small" fullWidth>
            {GENDER_OPTIONS.map((g) => <MenuItem key={g.value} value={g.value}>{g.label}</MenuItem>)}
          </TextField>
          <TextField label="Cargo" value={form.position} onChange={set('position')} size="small" fullWidth placeholder="Ej. Desarrollador Full Stack" />
          <TextField label="Departamento" value={form.department} onChange={set('department')} size="small" fullWidth placeholder="Ej. Tecnología" />
          <TextField label="Usuario" value={`@${user?.username || ''}`} size="small" fullWidth disabled helperText="El nombre de usuario solo lo cambia el administrador" />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button variant="outlined" color="inherit" onClick={onClose} sx={{ borderColor: '#d9e7e7', color: '#53737a' }}>Cerrar</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          {saving && <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />}
          Guardar perfil
        </Button>
      </DialogActions>
    </>
  );
}

function PasswordTab({ onClose }) {
  const { enqueueSnackbar } = useSnackbar();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const mismatch = form.confirmPassword.length > 0 && form.newPassword !== form.confirmPassword;

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setError(''); };

  const save = async () => {
    if (!form.currentPassword || !form.newPassword) { setError('Completa todos los campos.'); return; }
    if (form.newPassword.length < 8) { setError('La nueva contraseña debe tener al menos 8 caracteres.'); return; }
    if (form.newPassword !== form.confirmPassword) { setError('Las contraseñas nuevas no coinciden.'); return; }
    if (form.newPassword === form.currentPassword) { setError('La nueva contraseña debe ser diferente a la actual.'); return; }
    setSaving(true);
    try {
      const data = await api('/users/me/password', { method: 'PUT', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      if (data.user) useAuthStore.getState().setUser(data.user);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      enqueueSnackbar('Contraseña actualizada correctamente. Las demás sesiones se cerraron.', { variant: 'success' });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'No se pudo cambiar la contraseña.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogContent sx={{ pt: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 1.4, alignItems: 'flex-start', p: 1.6, borderRadius: '14px', bgcolor: '#f2faf9', border: '1px solid #dcefee', mb: 2 }}>
          <LockRounded sx={{ color: '#1f8a8a', fontSize: 22, mt: 0.2 }} />
          <Typography sx={{ fontSize: 13.3, color: '#4f7279', lineHeight: 1.6 }}>
            Usa una contraseña de al menos 8 caracteres. Al cambiarla, se cerrarán las sesiones abiertas en otros dispositivos y esta se mantendrá activa.
          </Typography>
        </Box>
        {error && <Alert severity="error" sx={{ mb: 1.6, borderRadius: '12px' }}>{error}</Alert>}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.6, maxWidth: 420 }}>
          <TextField label="Contraseña actual" type="password" value={form.currentPassword} onChange={set('currentPassword')} size="small" fullWidth autoComplete="current-password" />
          <TextField label="Nueva contraseña" type="password" value={form.newPassword} onChange={set('newPassword')} size="small" fullWidth autoComplete="new-password" />
          <TextField
            label="Confirmar nueva contraseña"
            type="password"
            value={form.confirmPassword}
            onChange={set('confirmPassword')}
            size="small"
            fullWidth
            autoComplete="new-password"
            error={mismatch}
            helperText={mismatch ? 'Las contraseñas no coinciden.' : ' '}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button variant="outlined" color="inherit" onClick={onClose} sx={{ borderColor: '#d9e7e7', color: '#53737a' }}>Cancelar</Button>
        <Button variant="contained" onClick={save} disabled={saving || mismatch}>
          {saving && <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />}
          Cambiar contraseña
        </Button>
      </DialogActions>
    </>
  );
}

function NotificationsTab({ onClose }) {
  const { enqueueSnackbar } = useSnackbar();
  const [sound, setSound] = useState(() => (typeof localStorage !== 'undefined' ? localStorage.getItem('chatgi_sound') !== 'off' : true));
  const [permission, setPermission] = useState(() => notificationPermission());

  const toggleSound = (e) => {
    const value = e.target.checked;
    setSound(value);
    try { localStorage.setItem('chatgi_sound', value ? 'on' : 'off'); } catch { /* ignorar */ }
    if (value) { unlockAudio(); playNotificationSound(); }
  };

  const askPermission = async () => {
    const res = await requestNotificationPermission();
    setPermission(res);
    if (res === 'granted') {
      enqueueSnackbar('Notificaciones de escritorio activadas.', { variant: 'success' });
      showDesktopNotification({ title: 'ChatGi', body: 'Las notificaciones de escritorio están activas.', icon: '/icons/icon-192.png', conversationId: 'test', tag: 'chatgi-test' });
    } else if (res === 'denied') {
      enqueueSnackbar('El navegador bloqueó las notificaciones. Habilítalas desde el candado de la barra de direcciones.', { variant: 'warning' });
    }
  };

  const testNotification = async () => {
    const ok = await showDesktopNotification({ title: 'ChatGi · Notificación de prueba', body: 'Así se verán los avisos de nuevos mensajes.', icon: '/icons/icon-192.png', conversationId: 'test', tag: `chatgi-test-${Date.now()}` });
    if (!ok) enqueueSnackbar('Activa primero los permisos de notificación.', { variant: 'info' });
  };

  const permissionLabel = { granted: 'Permiso concedido', denied: 'Permiso bloqueado', default: 'Permiso no solicitado', unsupported: 'No soportado en este navegador' }[permission];

  return (
    <>
      <DialogContent sx={{ pt: 1.5 }}>
        <Box className="settings-card">
          <span className="settings-ic" style={{ background: '#e6f6f0', color: '#1b8a70' }}>{sound ? <VolumeUpRounded /> : <VolumeOffRounded />}</span>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 14.5, color: '#163b43' }}>Sonido de notificación</Typography>
            <Typography sx={{ fontSize: 13, color: '#708d93' }}>Reproduce un tono breve cuando llega un mensaje y no estás viendo esa conversación.</Typography>
          </Box>
          <Switch checked={sound} onChange={toggleSound} />
        </Box>

        <Box className="settings-card">
          <span className="settings-ic" style={{ background: '#eaf1fb', color: '#3467c4' }}><NotificationsActiveRounded /></span>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 14.5, color: '#163b43' }}>Notificaciones de escritorio</Typography>
            <Typography sx={{ fontSize: 13, color: '#708d93', mb: 0.8 }}>
              Muestra avisos del sistema cuando llega un mensaje con ChatGi en segundo plano. Estado: <b>{permissionLabel}</b>.
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {permission !== 'granted' && permission !== 'unsupported' && (
                <Button size="small" variant="contained" onClick={askPermission} disabled={permission === 'denied'}>Activar notificaciones</Button>
              )}
              {permission === 'granted' && (
                <Chip size="small" label="Activadas" sx={{ bgcolor: '#e6f6ef', color: '#1a8164' }} />
              )}
              <Button size="small" variant="outlined" onClick={testNotification} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>Probar notificación</Button>
            </Box>
          </Box>
        </Box>

        <Box className="settings-card">
          <span className="settings-ic" style={{ background: '#fdf1e3', color: '#c47a22' }}>📲</span>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 14.5, color: '#163b43' }}>Instalar como aplicación (PWA)</Typography>
            <Typography sx={{ fontSize: 13, color: '#708d93' }}>
              En Chrome o Edge, usa el menú del navegador → “Instalar ChatGi” o el icono de instalación de la barra de direcciones. Se abrirá como una app independiente con su propio icono.
            </Typography>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button variant="contained" onClick={onClose}>Listo</Button>
      </DialogActions>
    </>
  );
}

export default function SettingsDialog({ open, onClose, initialTab = 0 }) {
  const [tab, setTab] = useState(initialTab);
  useEffect(() => { if (open) setTab(initialTab); }, [open, initialTab]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 800, pb: 0.5 }}>
        Ajustes
        <IconButton size="small" onClick={onClose} aria-label="Cerrar ajustes"><CloseRounded fontSize="small" /></IconButton>
      </DialogTitle>
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{ px: 2.5, borderBottom: '1px solid #e3eeee', '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, fontSize: 13.5, minHeight: 44 }, '& .MuiTabs-indicator': { backgroundColor: '#2a9792', height: 3, borderRadius: 3 } }}
      >
        <Tab label="Perfil" />
        <Tab label="Seguridad" />
        <Tab label="Notificaciones" />
      </Tabs>
      {tab === 0 && <ProfileTab onClose={onClose} />}
      {tab === 1 && <PasswordTab onClose={onClose} />}
      {tab === 2 && <NotificationsTab onClose={onClose} />}
    </Dialog>
  );
}
