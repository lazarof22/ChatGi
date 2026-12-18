import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, Button, IconButton, Badge, Tooltip, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Alert, CircularProgress, Chip, Menu, MenuItem,
} from '@mui/material';
import HowToRegRounded from '@mui/icons-material/HowToRegRounded';
import PeopleAltRounded from '@mui/icons-material/PeopleAltRounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import FolderSharedRounded from '@mui/icons-material/FolderSharedRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import LockResetRounded from '@mui/icons-material/LockResetRounded';
import MenuRounded from '@mui/icons-material/MenuRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import NotificationsActiveRounded from '@mui/icons-material/NotificationsActiveRounded';
import ChatLogo from '../components/common/ChatLogo.jsx';
import UserAvatar from '../components/common/UserAvatar.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import RequestsSection from '../components/admin/RequestsSection.jsx';
import UsersSection from '../components/admin/UsersSection.jsx';
import LoginsSection from '../components/admin/LoginsSection.jsx';
import FilesSection from '../components/admin/FilesSection.jsx';
import { useAuthStore } from '../store/authStore.js';
import { connectSocket, disconnectSocket } from '../services/socket.js';
import { api } from '../services/api.js';
import { playNotificationSound, unlockAudio } from '../services/sound.js';

const SECTIONS = [
  { key: 'requests', label: 'Solicitudes', Icon: HowToRegRounded },
  { key: 'users', label: 'Usuarios', Icon: PeopleAltRounded },
  { key: 'logins', label: 'Historial de accesos', Icon: HistoryRounded },
  { key: 'files', label: 'Archivos enviados', Icon: FolderSharedRounded },
];

function ChangePasswordDialog({ open, onClose }) {
  const { enqueueSnackbar } = useSnackbar();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const mismatch = form.confirmPassword.length > 0 && form.newPassword !== form.confirmPassword;

  useEffect(() => {
    if (open) { setForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setError(''); }
  }, [open]);

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setError(''); };

  const save = async () => {
    if (!form.currentPassword || !form.newPassword) { setError('Completa todos los campos.'); return; }
    if (form.newPassword.length < 8) { setError('La nueva contraseña debe tener al menos 8 caracteres.'); return; }
    if (form.newPassword !== form.confirmPassword) { setError('Las contraseñas nuevas no coinciden.'); return; }
    if (form.newPassword === form.currentPassword) { setError('La nueva contraseña debe ser diferente a la actual.'); return; }
    setSaving(true);
    try {
      const data = await api('/users/me/password', { method: 'PUT', body: { currentPassword: form.currentPassword, newPassword: form.newPassword }, silent401: true });
      if (data.user) useAuthStore.getState().setUser(data.user);
      enqueueSnackbar('Contraseña del administrador actualizada correctamente.', { variant: 'success' });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'No se pudo cambiar la contraseña.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px' } } }}>
      <DialogTitle sx={{ fontWeight: 800, pb: 1 }}>Cambiar contraseña del administrador</DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        {error && <Alert severity="error" sx={{ mb: 1.6, borderRadius: '12px' }}>{error}</Alert>}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <TextField label="Contraseña actual" type="password" value={form.currentPassword} onChange={set('currentPassword')} size="small" fullWidth autoFocus autoComplete="current-password" />
          <TextField label="Nueva contraseña" type="password" value={form.newPassword} onChange={set('newPassword')} size="small" fullWidth helperText="Mínimo 8 caracteres" autoComplete="new-password" />
          <TextField label="Confirmar nueva contraseña" type="password" value={form.confirmPassword} onChange={set('confirmPassword')} size="small" fullWidth error={mismatch} helperText={mismatch ? 'Las contraseñas no coinciden.' : ' '} autoComplete="new-password" />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={saving} sx={{ borderColor: '#d9e7e7', color: '#53737a' }}>Cancelar</Button>
        <Button variant="contained" onClick={save} disabled={saving || mismatch}>
          {saving && <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />}
          Guardar contraseña
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const user = useAuthStore((s) => s.user);
  const authLogout = useAuthStore((s) => s.logout);

  const [section, setSection] = useState(() => {
    const hash = window.location.hash.replace('#', '');
    return SECTIONS.some((s) => s.key === hash) ? hash : 'requests';
  });
  const [pendingCount, setPendingCount] = useState(0);
  const [socketEvent, setSocketEvent] = useState(null);
  const [presenceEvent, setPresenceEvent] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [userMenu, setUserMenu] = useState(null);

  const refreshPendingCount = useCallback(async () => {
    try {
      const data = await api('/admin/requests', { silent401: true });
      setPendingCount(data.pendingCount ?? (data.pending?.length || 0));
    } catch { /* ignorar */ }
  }, []);

  useEffect(() => {
    refreshPendingCount();
    document.title = pendingCount > 0 ? `(${pendingCount}) Panel de administración · ChatGi` : 'Panel de administración · ChatGi';
  }, [pendingCount, refreshPendingCount]);

  // Socket exclusivo del administrador: nuevas solicitudes en tiempo real y presencia.
  useEffect(() => {
    const s = connectSocket();
    const onNew = ({ request }) => {
      if (!request) return;
      setSocketEvent({ type: 'new', request, ts: Date.now() });
      setPendingCount((c) => c + 1);
      playNotificationSound();
      enqueueSnackbar(`Nueva solicitud de registro: ${request.fullName || request.username}`, {
        variant: 'info',
        autoHideDuration: 6000,
        action: (key) => (
          <Button size="small" sx={{ color: '#fff' }} onClick={() => { setSection('requests'); document.querySelector(`[data-snackbar="${key}"] button`)?.click(); }}>
            Ver
          </Button>
        ),
      });
      refreshPendingCount();
    };
    const onResolved = ({ request }) => {
      if (!request) return;
      setSocketEvent({ type: 'resolved', request, ts: Date.now() });
      refreshPendingCount();
    };
    const onPresence = (payload) => setPresenceEvent({ ...payload, ts: Date.now() });
    s.on('registration:new', onNew);
    s.on('registration:resolved', onResolved);
    s.on('presence:online', onPresence);
    s.on('presence:offline', onPresence);
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      s.off('registration:new', onNew);
      s.off('registration:resolved', onResolved);
      s.off('presence:online', onPresence);
      s.off('presence:offline', onPresence);
      window.removeEventListener('pointerdown', unlock);
      disconnectSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectSection = (key) => {
    setSection(key);
    setSidebarOpen(false);
    window.history.replaceState(null, '', `/admin#${key}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const activeSection = SECTIONS.find((s) => s.key === section) || SECTIONS[0];

  return (
    <Box className="admin-page">
      {sidebarOpen && <Box className="admin-backdrop" onClick={() => setSidebarOpen(false)} />}
      <Box component="aside" className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <Box className="admin-brand">
          <ChatLogo size={40} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: 16.5, color: '#fff', lineHeight: 1.15 }}>ChatGi</Typography>
            <Typography sx={{ fontSize: 11.5, color: '#9ed3cf', fontWeight: 600, letterSpacing: '0.04em' }}>PANEL DE ADMINISTRACIÓN</Typography>
          </Box>
          <IconButton className="admin-side-close" size="small" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú"><CloseRounded sx={{ color: '#fff' }} /></IconButton>
        </Box>

        <Box className="admin-profile">
          <UserAvatar user={user} size={46} sx={{ border: '2px solid rgba(255,255,255,0.35)' }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 13.8, color: '#fff' }} noWrap>{user?.fullName || 'Administrador'}</Typography>
            <Typography sx={{ fontSize: 12, color: '#9ed3cf' }} noWrap>@{user?.username}</Typography>
          </Box>
        </Box>

        <Typography className="admin-nav-title">Gestión</Typography>
        <Box component="nav" className="admin-nav" aria-label="Secciones de administración">
          {SECTIONS.map(({ key, label, Icon }) => (
            <button key={key} type="button" className={`admin-nav-item ${section === key ? 'active' : ''}`} onClick={() => selectSection(key)}>
              <Icon sx={{ fontSize: 21 }} />
              <span>{label}</span>
              {key === 'requests' && pendingCount > 0 && <span className="admin-nav-badge">{pendingCount}</span>}
            </button>
          ))}
        </Box>

        <Box sx={{ flex: 1 }} />

        <Box className="admin-note">
          <NotificationsActiveRounded sx={{ fontSize: 18, mb: 0.5 }} />
          <Typography sx={{ fontSize: 12.2, lineHeight: 1.55 }}>
            Este panel recibe solicitudes en tiempo real. El administrador no participa en el chat de usuarios.
          </Typography>
        </Box>

        <Box className="admin-side-bottom">
          <button type="button" className="admin-side-btn" onClick={() => { setSidebarOpen(false); setPasswordOpen(true); }}>
            <LockResetRounded sx={{ fontSize: 19 }} /> Cambiar mi contraseña
          </button>
          <button type="button" className="admin-side-btn danger" onClick={() => { setSidebarOpen(false); setLogoutConfirm(true); }}>
            <LogoutRounded sx={{ fontSize: 19 }} /> Cerrar sesión
          </button>
        </Box>
      </Box>

      <Box component="main" className="admin-main">
        <Box className="admin-topbar">
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, minWidth: 0 }}>
            <IconButton className="admin-menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Abrir menú"><MenuRounded /></IconButton>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 12.3, color: '#6c8b92', fontWeight: 600 }}>Panel de administración</Typography>
              <Typography sx={{ fontSize: 17, fontWeight: 800, color: '#12343b' }} noWrap>{activeSection.label}</Typography>
            </Box>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {pendingCount > 0 && (
              <Chip
                icon={<HowToRegRounded sx={{ fontSize: 16 }} />}
                label={`${pendingCount} solicitud${pendingCount === 1 ? '' : 'es'} pendiente${pendingCount === 1 ? '' : 's'}`}
                color="warning"
                size="small"
                onClick={() => selectSection('requests')}
                sx={{ cursor: 'pointer', fontWeight: 700, display: { xs: 'none', sm: 'inline-flex' } }}
              />
            )}
            <Tooltip title="Opciones de administrador">
              <IconButton onClick={(e) => setUserMenu(e.currentTarget)} sx={{ p: 0.4 }} aria-label="Opciones de administrador">
                <Badge badgeContent={pendingCount} color="warning" overlap="circular">
                  <UserAvatar user={user} size={38} />
                </Badge>
              </IconButton>
            </Tooltip>
            <Menu anchorEl={userMenu} open={Boolean(userMenu)} onClose={() => setUserMenu(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { minWidth: 230, mt: 0.8 } } }}>
              <Box sx={{ px: 2, py: 1.2, borderBottom: '1px solid #edf4f4' }}>
                <Typography sx={{ fontWeight: 800, fontSize: 14, color: '#143c45' }}>{user?.fullName}</Typography>
                <Typography sx={{ fontSize: 12.3, color: '#759198' }}>{user?.email}</Typography>
              </Box>
              <MenuItem onClick={() => { setUserMenu(null); setPasswordOpen(true); }}><LockResetRounded sx={{ fontSize: 19, mr: 1.4, color: '#56757c' }} /> Cambiar mi contraseña</MenuItem>
              <MenuItem onClick={() => { setUserMenu(null); setLogoutConfirm(true); }} sx={{ color: '#c94843' }}><LogoutRounded sx={{ fontSize: 19, mr: 1.4 }} /> Cerrar sesión</MenuItem>
            </Menu>
          </Box>
        </Box>

        <Box className="admin-content">
          {section === 'requests' && (
            <RequestsSection
              socketEvent={socketEvent}
              onPendingCount={setPendingCount}
              onChanged={refreshPendingCount}
            />
          )}
          {section === 'users' && (
            <UsersSection presenceEvent={presenceEvent} onChanged={refreshPendingCount} onPendingCount={setPendingCount} />
          )}
          {section === 'logins' && <LoginsSection />}
          {section === 'files' && <FilesSection />}
        </Box>
      </Box>

      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <ConfirmDialog
        open={logoutConfirm}
        title="Cerrar sesión"
        message="¿Seguro que deseas cerrar la sesión del panel de administración?"
        confirmLabel="Cerrar sesión"
        loading={loggingOut}
        onClose={() => setLogoutConfirm(false)}
        onConfirm={handleLogout}
      />
    </Box>
  );
}
