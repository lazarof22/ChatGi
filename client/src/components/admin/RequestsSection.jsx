import { useCallback, useEffect, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, Button, CircularProgress, Chip, Tabs, Tab, Table, TableHead, TableBody, TableRow, TableCell, TableContainer, Paper, Tooltip, IconButton,
} from '@mui/material';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import EmailRounded from '@mui/icons-material/EmailRounded';
import PhoneRounded from '@mui/icons-material/PhoneRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import HowToRegRounded from '@mui/icons-material/HowToRegRounded';
import PersonOffRounded from '@mui/icons-material/PersonOffRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import UserAvatar from '../common/UserAvatar.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { api } from '../../services/api.js';
import { formatDateTime, formatLastSeen } from '../../utils/format.js';

export default function RequestsSection({ socketEvent, onPendingCount, onChanged }) {
  const { enqueueSnackbar } = useSnackbar();
  const [pending, setPending] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [denyTarget, setDenyTarget] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await api('/admin/requests', { silent401: true });
      const p = data.pending || [];
      setPending(p);
      setHistory(data.history || []);
      onPendingCount?.(p.length);
    } catch (err) {
      if (!silent) enqueueSnackbar(err?.message || 'No se pudieron cargar las solicitudes.', { variant: 'error' });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [enqueueSnackbar, onPendingCount]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!socketEvent) return;
    const { type, request } = socketEvent;
    if (!request?._id) return;
    if (type === 'new') {
      setPending((prev) => {
        if (prev.some((r) => r._id === request._id)) return prev;
        const next = [request, ...prev];
        onPendingCount?.(next.length);
        return next;
      });
    } else if (type === 'resolved') {
      setPending((prev) => {
        const next = prev.filter((r) => r._id !== request._id);
        onPendingCount?.(next.length);
        return next;
      });
      setHistory((prev) => (prev.some((r) => r._id === request._id) ? prev : [request, ...prev]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socketEvent]);

  const resolve = async (request, decision) => {
    setBusyId(request._id);
    try {
      const data = await api(`/admin/requests/${request._id}/${decision}`, { method: 'PATCH' });
      setPending((prev) => {
        const next = prev.filter((r) => r._id !== request._id);
        onPendingCount?.(next.length);
        return next;
      });
      if (data.request) setHistory((prev) => [data.request, ...prev.filter((r) => r._id !== data.request._id)]);
      enqueueSnackbar(
        decision === 'accept'
          ? `Solicitud de ${request.fullName || request.username} aceptada. El usuario ya fue notificado en tiempo real.`
          : `Solicitud de ${request.fullName || request.username} denegada.`,
        { variant: decision === 'accept' ? 'success' : 'info' }
      );
      onChanged?.();
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo procesar la solicitud.', { variant: 'error' });
      load({ silent: true });
    } finally {
      setBusyId(null);
      setDenyTarget(null);
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800, color: '#12343b' }}>Solicitudes de registro</Typography>
          <Typography sx={{ color: '#64838a', fontSize: 14, mt: 0.3 }}>
            Aprueba o deniega en tiempo real las solicitudes de nuevos usuarios. El solicitante recibe la decisión al instante.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshRounded />} onClick={() => load()} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
          Actualizar
        </Button>
      </Box>

      <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', overflow: 'hidden', bgcolor: '#fff' }}>
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          sx={{ px: 2, borderBottom: '1px solid #e6f0f0', '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, minHeight: 48, fontSize: 14 }, '& .MuiTabs-indicator': { bgcolor: '#2a9792', height: 3, borderRadius: 3 } }}
        >
          <Tab label={<span>Pendientes {pending.length > 0 && <span className="pending-pill">{pending.length}</span>}</span>} />
          <Tab label={`Historial (${history.length})`} />
        </Tabs>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 7 }}><CircularProgress size={28} sx={{ color: '#2f8f8a' }} /></Box>
        ) : tab === 0 ? (
          <Box sx={{ p: { xs: 2, md: 2.5 } }}>
            {pending.length === 0 ? (
              <Box className="admin-empty">
                <span className="admin-empty-ic" style={{ background: '#e9f6f0', color: '#1e8f72' }}><HowToRegRounded sx={{ fontSize: 36 }} /></span>
                <Typography sx={{ fontWeight: 800, color: '#1b4a52', fontSize: 17 }}>No hay solicitudes pendientes</Typography>
                <Typography sx={{ color: '#749097', fontSize: 13.8, mt: 0.6, textAlign: 'center', maxWidth: 380 }}>
                  Cuando un nuevo usuario se registre, aparecerá aquí al instante y sonará una notificación en este panel.
                </Typography>
              </Box>
            ) : (
              <Box className="req-grid">
                {pending.map((r) => {
                  const user = typeof r.user === 'object' && r.user ? r.user : { fullName: r.fullName, username: r.username, avatarUrl: '' };
                  const busy = busyId === r._id;
                  return (
                    <Box key={r._id} className="req-card">
                      <Box sx={{ display: 'flex', gap: 1.6, alignItems: 'center' }}>
                        <UserAvatar user={user} name={r.fullName} size={54} />
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography sx={{ fontWeight: 800, fontSize: 15.5, color: '#143c45' }} noWrap>{r.fullName}</Typography>
                          <Typography sx={{ fontSize: 13, color: '#1f8a8a', fontWeight: 600 }} noWrap>@{r.username}</Typography>
                          <Chip size="small" label="Pendiente" sx={{ mt: 0.5, height: 21, fontSize: 11, bgcolor: '#fdf1e3', color: '#b56a1c' }} />
                        </Box>
                      </Box>
                      <Box sx={{ mt: 1.8, display: 'flex', flexDirection: 'column', gap: 0.7 }}>
                        <Typography className="req-line"><EmailRounded sx={{ fontSize: 17 }} /> {r.email}</Typography>
                        <Typography className="req-line"><PhoneRounded sx={{ fontSize: 17 }} /> {r.phone || 'Sin teléfono'}</Typography>
                        <Typography className="req-line"><ScheduleRounded sx={{ fontSize: 17 }} /> Solicitada el {formatDateTime(r.createdAt)}</Typography>
                      </Box>
                      <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
                        <Button
                          fullWidth
                          variant="contained"
                          color="success"
                          startIcon={busy === r._id && denyTarget === null ? <CircularProgress size={15} color="inherit" /> : <CheckRounded />}
                          disabled={busy}
                          onClick={() => resolve(r, 'accept')}
                          sx={{ background: 'linear-gradient(135deg,#2bb38a,#1b9274)', '&:hover': { background: 'linear-gradient(135deg,#22a37c,#158468)' } }}
                        >
                          Aceptar
                        </Button>
                        <Button
                          fullWidth
                          variant="outlined"
                          color="error"
                          startIcon={<CloseRounded />}
                          disabled={busy}
                          onClick={() => setDenyTarget(r)}
                          sx={{ borderColor: '#f0cbc9' }}
                        >
                          Denegar
                        </Button>
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}
          </Box>
        ) : (
          <TableContainer>
            {history.length === 0 ? (
              <Box className="admin-empty">
                <Typography sx={{ fontWeight: 700, color: '#486c74' }}>Aún no hay solicitudes procesadas</Typography>
                <Typography sx={{ color: '#81999e', fontSize: 13.5, mt: 0.5 }}>Las solicitudes aceptadas o denegadas se listarán aquí.</Typography>
              </Box>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Usuario</TableCell>
                    <TableCell>Correo / Teléfono</TableCell>
                    <TableCell>Estado</TableCell>
                    <TableCell>Solicitada</TableCell>
                    <TableCell>Resuelta</TableCell>
                    <TableCell>Procesada por</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {history.map((r) => (
                    <TableRow key={r._id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                          <UserAvatar user={typeof r.user === 'object' ? r.user : { fullName: r.fullName }} name={r.fullName} size={34} />
                          <Box>
                            <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: '#163b43' }}>{r.fullName}</Typography>
                            <Typography sx={{ fontSize: 12.2, color: '#78949a' }}>@{r.username}</Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: 13 }}>{r.email}</Typography>
                        <Typography sx={{ fontSize: 12.2, color: '#78949a' }}>{r.phone || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        {r.status === 'accepted' ? (
                          <Chip size="small" label="Aceptada" sx={{ bgcolor: '#e4f6ee', color: '#188267', fontWeight: 700 }} />
                        ) : (
                          <Chip size="small" icon={<PersonOffRounded sx={{ fontSize: 15 }} />} label="Denegada" sx={{ bgcolor: '#fdecea', color: '#c04a45', fontWeight: 700 }} />
                        )}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12.8, color: '#56757c' }}>{formatDateTime(r.createdAt)}</TableCell>
                      <TableCell sx={{ fontSize: 12.8, color: '#56757c' }}>{r.resolvedAt ? formatDateTime(r.resolvedAt) : '—'}</TableCell>
                      <TableCell sx={{ fontSize: 12.8, color: '#56757c' }}>{r.resolvedBy?.fullName || r.resolvedBy?.username || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TableContainer>
        )}
      </Paper>

      <ConfirmDialog
        open={Boolean(denyTarget)}
        title="Denegar solicitud"
        message={denyTarget ? `¿Denegar la solicitud de ${denyTarget.fullName} (@${denyTarget.username})? El usuario será notificado de inmediato y no podrá acceder al chat.` : ''}
        confirmLabel="Denegar solicitud"
        danger
        loading={busyId === denyTarget?._id}
        onClose={() => setDenyTarget(null)}
        onConfirm={() => resolve(denyTarget, 'deny')}
      />
    </Box>
  );
}
