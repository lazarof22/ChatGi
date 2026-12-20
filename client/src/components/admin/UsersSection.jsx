import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, Button, CircularProgress, Chip, TextField, MenuItem, InputAdornment, Table, TableHead, TableBody, TableRow,
  TableCell, TableContainer, Paper, Tooltip, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, Alert, Switch,
  FormControlLabel, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRounded from '@mui/icons-material/VisibilityOffRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import UserAvatar from '../common/UserAvatar.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import DateField from '../common/DateField.jsx';
import { GENDER_OPTIONS } from '../../utils/constants.js';
import { api } from '../../services/api.js';
import { formatDateShort, formatDateTime, formatLastSeen, toDateInput } from '../../utils/format.js';

const STATUS_FILTERS = [
  { value: 'all', label: 'Todos' },
  { value: 'online', label: 'En línea' },
  { value: 'approved', label: 'Aprobados' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'disabled', label: 'Deshabilitados' },
  { value: 'rejected', label: 'Rechazados' },
];

function StatusChips({ user }) {
  const chips = [];
  if (user.accountStatus === 'approved') {
    chips.push(user.enabled
      ? <Chip key="a" size="small" label="Aprobado" sx={{ bgcolor: '#e4f6ee', color: '#188267' }} />
      : <Chip key="d" size="small" label="Deshabilitado" sx={{ bgcolor: '#fdecea', color: '#c04a45' }} />);
  } else if (user.accountStatus === 'pending') {
    chips.push(<Chip key="p" size="small" label="Pendiente" sx={{ bgcolor: '#fdf1e3', color: '#b56a1c' }} />);
  } else if (user.accountStatus === 'rejected') {
    chips.push(<Chip key="r" size="small" label="Rechazado" sx={{ bgcolor: '#f1f1f3', color: '#6c7178' }} />);
  }
  return <Box sx={{ display: 'flex', gap: 0.6, flexWrap: 'wrap' }}>{chips}</Box>;
}

const EMPTY_FORM = {
  fullName: '', username: '', email: '', phone: '', birthDate: '', gender: '', position: '', department: '',
  accountStatus: 'approved', enabled: true, password: '',
};

export default function UsersSection({ presenceEvent, onChanged, onPendingCount }) {
  const { enqueueSnackbar } = useSnackbar();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [users, setUsers] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, disabled: 0, rejected: 0, online: 0 });
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const [editUser, setEditUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [confirm, setConfirm] = useState(null); // {type:'disable'|'enable'|'delete', user}
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (status !== 'all') params.set('status', status);
      const data = await api(`/admin/users?${params.toString()}`, { silent401: true });
      setUsers(data.users || []);
      setCounts(data.counts || counts);
      onPendingCount?.(data.counts?.pending ?? 0);
    } catch (err) {
      if (!silent) enqueueSnackbar(err?.message || 'No se pudieron cargar los usuarios.', { variant: 'error' });
    } finally {
      if (!silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, status, enqueueSnackbar]);

  useEffect(() => {
    const t = setTimeout(() => load(), query ? 280 : 0);
    return () => clearTimeout(t);
  }, [load, query, reloadKey]);

  useEffect(() => {
    if (!presenceEvent?.userId) return;
    setUsers((prev) => prev.map((u) => (u._id === presenceEvent.userId ? { ...u, status: presenceEvent.status, lastSeen: presenceEvent.lastSeen || u.lastSeen } : u)));
  }, [presenceEvent]);

  const refresh = () => setReloadKey((k) => k + 1);

  const openEdit = (user) => {
    setEditUser(user);
    setForm({
      fullName: user.fullName || '',
      username: user.username || '',
      email: user.email || '',
      phone: user.phone || '',
      birthDate: toDateInput(user.birthDate),
      gender: user.gender || '',
      position: user.position || '',
      department: user.department || '',
      accountStatus: user.accountStatus || 'approved',
      enabled: Boolean(user.enabled),
      password: '',
    });
    setShowPass(false);
    setFormError('');
  };

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const saveEdit = async () => {
    if (!editUser) return;
    if (form.fullName.trim().length < 3) { setFormError('El nombre completo debe tener al menos 3 caracteres.'); return; }
    if (!/^[a-zA-Z0-9._-]{3,20}$/.test(form.username.trim())) { setFormError('El usuario debe tener 3 a 20 caracteres, sin espacios (letras, números, . _ -).'); return; }
    if (!/^[^\s@]+@(gmail\.com|correo\.co\.cu)$/i.test(form.email.trim())) { setFormError('El correo debe ser @gmail.com o @correo.co.cu.'); return; }
    if (form.password && form.password.length < 8) { setFormError('La nueva contraseña debe tener al menos 8 caracteres.'); return; }
    setSaving(true);
    setFormError('');
    try {
      const body = {
        fullName: form.fullName.trim(),
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        birthDate: form.birthDate || null,
        gender: form.gender,
        position: form.position.trim(),
        department: form.department.trim(),
        accountStatus: form.accountStatus,
        enabled: form.enabled,
      };
      if (form.password) body.password = form.password;
      const data = await api(`/admin/users/${editUser._id}`, { method: 'PUT', body });
      enqueueSnackbar(data.message || 'Usuario actualizado correctamente.', { variant: 'success' });
      setEditUser(null);
      refresh();
      onChanged?.();
    } catch (err) {
      setFormError(err?.message || 'No se pudo actualizar el usuario.');
    } finally {
      setSaving(false);
    }
  };

  const doConfirm = async () => {
    if (!confirm) return;
    const { type, user } = confirm;
    setBusyId(user._id);
    try {
      if (type === 'delete') {
        const data = await api(`/admin/users/${user._id}`, { method: 'DELETE' });
        enqueueSnackbar(data.message || 'Usuario eliminado correctamente.', { variant: 'success' });
      } else {
        const data = await api(`/admin/users/${user._id}/${type}`, { method: 'PATCH' });
        if (data.user) setUsers((prev) => prev.map((u) => (u._id === user._id ? data.user : u)));
        enqueueSnackbar(data.message || (type === 'disable' ? 'Usuario deshabilitado.' : 'Usuario habilitado.'), { variant: 'success' });
      }
      refresh();
      onChanged?.();
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo completar la acción.', { variant: 'error' });
    } finally {
      setBusyId(null);
      setConfirm(null);
    }
  };

  const summary = useMemo(() => ([
    { key: 'all', label: 'Total de usuarios', color: '#1f8a8a', bg: '#e8f6f4' },
    { key: 'online', label: 'En línea', color: '#1a9a76', bg: '#e4f6ee' },
    { key: 'approved', label: 'Aprobados', color: '#2b6fbf', bg: '#e8f1fc' },
    { key: 'pending', label: 'Pendientes', color: '#c17a22', bg: '#fdf2e3' },
    { key: 'disabled', label: 'Deshabilitados', color: '#c04a45', bg: '#fdecea' },
    { key: 'rejected', label: 'Rechazados', color: '#6c7178', bg: '#f1f2f4' },
  ]), []);

  const confirmText = {
    disable: { title: 'Deshabilitar usuario', message: `¿Deshabilitar a ${confirm?.user?.fullName}? Su sesión activa se cerrará de inmediato y no podrá iniciar sesión hasta que lo habilites nuevamente.`, label: 'Deshabilitar', danger: true },
    enable: { title: 'Habilitar usuario', message: `¿Habilitar a ${confirm?.user?.fullName}? Podrá iniciar sesión nuevamente con su usuario y contraseña.`, label: 'Habilitar', danger: false },
    delete: { title: 'Eliminar usuario', message: `¿Eliminar definitivamente a ${confirm?.user?.fullName} (@${confirm?.user?.username})? Se borrará su cuenta, se cerrará su sesión y saldrá de todos sus equipos. Esta acción no se puede deshacer.`, label: 'Eliminar usuario', danger: true },
  }[confirm?.type || 'disable'];

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800, color: '#12343b' }}>Usuarios</Typography>
          <Typography sx={{ color: '#64838a', fontSize: 14, mt: 0.3 }}>
            Gestiona cuentas, datos de perfil, contraseñas y acceso. Deshabilitar corta la sesión activa al instante.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshRounded />} onClick={refresh} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
          Actualizar
        </Button>
      </Box>

      <Box className="stat-grid">
        {summary.map((s) => (
          <button
            key={s.key}
            type="button"
            className={`stat-card ${status === s.key || (s.key === 'all' && status === 'all') ? 'active' : ''}`}
            onClick={() => setStatus(status === s.key && s.key !== 'all' ? 'all' : s.key)}
            style={{ '--sc': s.color, '--sb': s.bg }}
          >
            <span className="stat-num">{counts[s.key] ?? 0}</span>
            <span className="stat-label">{s.label}</span>
          </button>
        ))}
      </Box>

      <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', overflow: 'hidden', bgcolor: '#fff' }}>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', p: 2, flexWrap: 'wrap', borderBottom: '1px solid #e6f0f0' }}>
          <TextField
            size="small"
            placeholder="Buscar por nombre, usuario, correo, teléfono, departamento o cargo"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            sx={{ flex: 1, minWidth: 260 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded sx={{ color: '#6f8f96', fontSize: 20 }} /></InputAdornment> } }}
          />
          <TextField select size="small" label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 180 }}>
            {STATUS_FILTERS.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>)}
          </TextField>
        </Box>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 7 }}><CircularProgress size={28} sx={{ color: '#2f8f8a' }} /></Box>
        ) : users.length === 0 ? (
          <Box className="admin-empty">
            <Typography sx={{ fontWeight: 700, color: '#486c74' }}>No se encontraron usuarios</Typography>
            <Typography sx={{ color: '#81999e', fontSize: 13.5, mt: 0.5 }}>Prueba con otro término de búsqueda o cambia el filtro de estado.</Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 980 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Usuario</TableCell>
                  <TableCell>Contacto</TableCell>
                  <TableCell>Departamento / Cargo</TableCell>
                  <TableCell>Estado</TableCell>
                  <TableCell>Presencia</TableCell>
                  <TableCell>Registro</TableCell>
                  <TableCell align="right">Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((u) => {
                  const canDisable = u.accountStatus === 'approved' && u.enabled;
                  const canEnable = u.accountStatus === 'approved' && !u.enabled;
                  return (
                    <TableRow key={u._id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.3 }}>
                          <UserAvatar user={u} size={38} showStatus status={u.status} />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: 13.6, color: '#163b43' }} noWrap>{u.fullName}</Typography>
                            <Typography sx={{ fontSize: 12.2, color: '#1f8a8a', fontWeight: 600 }} noWrap>@{u.username}</Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: 12.9, color: '#34555d' }} noWrap>{u.email}</Typography>
                        <Typography sx={{ fontSize: 12.2, color: '#78949a' }}>{u.phone || 'Sin teléfono'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: 12.9, color: '#34555d' }}>{u.department || '—'}</Typography>
                        <Typography sx={{ fontSize: 12.2, color: '#78949a' }}>{u.position || '—'}</Typography>
                      </TableCell>
                      <TableCell><StatusChips user={u} /></TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.7 }}>
                          <span className={`presence-dot ${u.status === 'online' ? 'online' : ''}`} />
                          <Typography sx={{ fontSize: 12.5, color: u.status === 'online' ? '#188267' : '#78949a' }}>
                            {u.status === 'online' ? 'En línea' : u.lastSeen ? formatLastSeen(u.lastSeen, 'offline').replace('Última vez ', '') : 'Desconectado'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ fontSize: 12.6, color: '#56757c' }}>{formatDateShort(u.createdAt)}</TableCell>
                      <TableCell align="right">
                        <Box sx={{ display: 'inline-flex', gap: 0.2 }}>
                          <Tooltip title="Editar usuario">
                            <IconButton size="small" onClick={() => openEdit(u)} aria-label={`Editar a ${u.username}`}><EditRounded sx={{ fontSize: 19, color: '#2a7c82' }} /></IconButton>
                          </Tooltip>
                          <Tooltip title={canEnable ? 'Habilitar usuario' : 'Solo se habilita a usuarios aprobados y deshabilitados'}>
                            <span>
                              <IconButton size="small" disabled={!canEnable} onClick={() => setConfirm({ type: 'enable', user: u })} aria-label={`Habilitar a ${u.username}`}>
                                <CheckCircleRounded sx={{ fontSize: 19, color: canEnable ? '#1b9a78' : '#c3d2d4' }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title={canDisable ? 'Deshabilitar y cerrar sesión' : 'Solo se deshabilitan usuarios aprobados y habilitados'}>
                            <span>
                              <IconButton size="small" disabled={!canDisable} onClick={() => setConfirm({ type: 'disable', user: u })} aria-label={`Deshabilitar a ${u.username}`}>
                                <BlockRounded sx={{ fontSize: 19, color: canDisable ? '#d07a35' : '#c3d2d4' }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Eliminar usuario">
                            <IconButton size="small" onClick={() => setConfirm({ type: 'delete', user: u })} aria-label={`Eliminar a ${u.username}`}>
                              <DeleteOutlineRounded sx={{ fontSize: 19, color: '#c76862' }} />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Box sx={{ px: 2, py: 1.2, borderTop: '1px solid #eef5f5', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Typography sx={{ fontSize: 12.4, color: '#7b969c' }}>Mostrando {users.length} usuario(s)</Typography>
          <Typography sx={{ fontSize: 12.4, color: '#7b969c' }}>El botón “Habilitar” solo se activa para usuarios aprobados que estén deshabilitados.</Typography>
        </Box>
      </Paper>

      {/* Diálogo de edición */}
      <Dialog open={Boolean(editUser)} onClose={saving ? undefined : () => setEditUser(null)} maxWidth="sm" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px' } } }}>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 800, pb: 1 }}>
          <Box>
            Editar usuario
            {editUser && <Typography component="div" sx={{ fontSize: 12.5, color: '#6d8b92', fontWeight: 500, mt: 0.2 }}>@{editUser.username}</Typography>}
          </Box>
          <IconButton size="small" onClick={() => setEditUser(null)} disabled={saving}><CloseRounded fontSize="small" /></IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          {formError && <Alert severity="error" sx={{ mb: 1.8, borderRadius: '12px' }}>{formError}</Alert>}
          <Typography className="edit-section-label">Datos personales</Typography>
          <Box className="form-grid-2">
            <TextField label="Nombre completo" value={form.fullName} onChange={setField('fullName')} size="small" fullWidth />
            <TextField label="Nombre de usuario" value={form.username} onChange={setField('username')} size="small" fullWidth helperText="3-20 caracteres, sin espacios" />
            <TextField label="Correo electrónico" value={form.email} onChange={setField('email')} size="small" fullWidth helperText="@gmail.com o @correo.co.cu" />
            <TextField label="Teléfono" value={form.phone} onChange={setField('phone')} size="small" fullWidth />
            <DateField
              label="Fecha de nacimiento"
              value={form.birthDate}
              onChange={(birthDate) => setForm((f) => ({ ...f, birthDate }))}
              maxDate={new Date()}
              size="small"
              fullWidth
            />
            <TextField label="Género" select value={form.gender} onChange={setField('gender')} size="small" fullWidth>
              {GENDER_OPTIONS.map((g) => <MenuItem key={g.value} value={g.value}>{g.label}</MenuItem>)}
            </TextField>
            <TextField label="Cargo" value={form.position} onChange={setField('position')} size="small" fullWidth />
            <TextField label="Departamento" value={form.department} onChange={setField('department')} size="small" fullWidth />
          </Box>

          <Typography className="edit-section-label" sx={{ mt: 1 }}>Cuenta y acceso</Typography>
          <Box className="form-grid-2">
            <TextField label="Estado de la cuenta" select value={form.accountStatus} onChange={setField('accountStatus')} size="small" fullWidth>
              <MenuItem value="approved">Aprobado</MenuItem>
              <MenuItem value="pending">Pendiente</MenuItem>
              <MenuItem value="rejected">Rechazado</MenuItem>
            </TextField>
            <TextField
              label="Nueva contraseña (opcional)"
              type={showPass ? 'text' : 'password'}
              value={form.password}
              onChange={setField('password')}
              size="small"
              fullWidth
              helperText="Déjala vacía para conservar la actual. Al cambiarla se cierra su sesión."
              autoComplete="new-password"
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setShowPass((v) => !v)} tabIndex={-1} aria-label="Mostrar u ocultar contraseña">
                        {showPass ? <VisibilityOffRounded fontSize="small" /> : <VisibilityRounded fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Box>
          <FormControlLabel
            sx={{ mt: 0.4 }}
            control={<Switch checked={form.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} />}
            label={<Typography sx={{ fontSize: 13.5, color: '#42646c' }}>Cuenta habilitada (puede iniciar sesión)</Typography>}
          />
          {editUser && (editUser.email !== form.email.trim().toLowerCase() || form.password) && (
            <Alert severity="info" sx={{ mt: 1, borderRadius: '12px', fontSize: 13 }}>
              {form.password ? 'Al guardar se actualizará la contraseña y se cerrará la sesión activa del usuario. ' : ''}
              {editUser.email !== form.email.trim().toLowerCase() ? 'El cambio de correo se reflejará de inmediato en sus conversaciones.' : ''}
            </Alert>
          )}
          {editUser && (
            <Typography sx={{ fontSize: 12.3, color: '#8aa1a6', mt: 1.2 }}>
              Última sesión: {editUser.status === 'online' ? 'En línea ahora' : editUser.lastSeen ? formatDateTime(editUser.lastSeen) : 'Sin registros'} · Registrado el {formatDateTime(editUser.createdAt)}
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button variant="outlined" color="inherit" onClick={() => setEditUser(null)} disabled={saving} sx={{ borderColor: '#d9e7e7', color: '#53737a' }}>Cancelar</Button>
          <Button variant="contained" onClick={saveEdit} disabled={saving}>
            {saving && <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />}
            Guardar cambios
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirmText?.title}
        message={confirmText?.message}
        confirmLabel={confirmText?.label}
        danger={confirmText?.danger}
        loading={busyId === confirm?.user?._id}
        onClose={() => setConfirm(null)}
        onConfirm={doConfirm}
      />
    </Box>
  );
}
