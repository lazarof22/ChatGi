import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, Button, CircularProgress, Chip, TextField, MenuItem, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Paper, Tooltip, InputAdornment,
} from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import CancelRounded from '@mui/icons-material/CancelRounded';
import PeopleAltRounded from '@mui/icons-material/PeopleAltRounded';
import LoginRounded from '@mui/icons-material/LoginRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import UserAvatar from '../common/UserAvatar.jsx';
import { api } from '../../services/api.js';
import { describeUserAgent, formatDateTime, formatTime24, toDateInput } from '../../utils/format.js';
import DateField from '../common/DateField.jsx';

const REASON_LABELS = {
  ok: 'Acceso correcto',
  not_found: 'Usuario inexistente',
  bad_password: 'Contraseña incorrecta',
  pending: 'Solicitud pendiente de aprobación',
  disabled: 'Cuenta deshabilitada',
  rejected: 'Solicitud denegada',
};

function shortDay(iso) {
  const parts = String(iso || '').split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

function longDay(iso) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function LoginsSection() {
  const { enqueueSnackbar } = useSnackbar();
  const [filters, setFilters] = useState({ username: '', success: 'all', from: '', to: '' });
  const [applied, setApplied] = useState({ username: '', success: 'all', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ logs: [], daily: [], filterUsers: [], stats: { total: 0, success: 0, failed: 0, successUsers: 0 }, pagination: { page: 1, pages: 1, total: 0, limit: 25 }, timezone: '' });
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '25');
      if (applied.username.trim()) params.set('username', applied.username.trim());
      if (applied.success !== 'all') params.set('success', applied.success);
      if (applied.from) params.set('from', applied.from);
      if (applied.to) params.set('to', applied.to);
      const res = await api(`/admin/logins?${params.toString()}`, { silent401: true });
      setData(res);
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo cargar el historial de accesos.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [page, applied, enqueueSnackbar]);

  useEffect(() => { load(); }, [load, reloadKey]);

  const applyFilters = () => {
    setPage(1);
    setApplied({ ...filters });
    setReloadKey((k) => k + 1);
  };

  const clearFilters = () => {
    const empty = { username: '', success: 'all', from: '', to: '' };
    setFilters(empty);
    setApplied(empty);
    setPage(1);
    setReloadKey((k) => k + 1);
  };

  // Serie diaria (sumando todos los usuarios) para la gráfica de barras.
  const chart = useMemo(() => {
    const map = new Map();
    for (const d of data.daily || []) map.set(d.date, (map.get(d.date) || 0) + d.count);
    const arr = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
    const max = Math.max(1, ...arr.map(([, c]) => c));
    return { arr, max };
  }, [data.daily]);

  // Resumen diario por usuario (máximo 40 filas).
  const dailyRows = useMemo(() => (data.daily || []).slice(0, 40), [data.daily]);

  const topUser = useMemo(() => {
    const map = new Map();
    for (const d of data.daily || []) {
      const cur = map.get(d.username) || { username: d.username, fullName: d.fullName, count: 0 };
      cur.count += d.count;
      if (d.fullName) cur.fullName = d.fullName;
      map.set(d.username, cur);
    }
    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  }, [data.daily]);

  const pagination = data.pagination || { page: 1, pages: 1, total: 0 };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800, color: '#12343b' }}>Historial de accesos</Typography>
          <Typography sx={{ color: '#64838a', fontSize: 14, mt: 0.3 }}>
            Registro de inicios de sesión exitosos y fallidos, con fecha, hora, IP, navegador y resumen diario por usuario.
            {data.timezone ? ` Zona horaria: ${data.timezone}.` : ''}
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshRounded />} onClick={() => setReloadKey((k) => k + 1)} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
          Actualizar
        </Button>
      </Box>

      <Box className="stat-grid" sx={{ gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
        <Box className="stat-card static"><span className="stat-ic" style={{ background: '#e8f6f4', color: '#1f8a8a' }}><HistoryRounded /></span><span className="stat-num">{data.stats.total}</span><span className="stat-label">Registros (según filtros)</span></Box>
        <Box className="stat-card static"><span className="stat-ic" style={{ background: '#e4f6ee', color: '#1a9a76' }}><LoginRounded /></span><span className="stat-num">{data.stats.success}</span><span className="stat-label">Accesos exitosos</span></Box>
        <Box className="stat-card static"><span className="stat-ic" style={{ background: '#fdecea', color: '#c04a45' }}><ErrorOutlineRounded /></span><span className="stat-num">{data.stats.failed}</span><span className="stat-label">Intentos fallidos</span></Box>
        <Box className="stat-card static"><span className="stat-ic" style={{ background: '#e8f1fc', color: '#2b6fbf' }}><PeopleAltRounded /></span><span className="stat-num">{data.stats.successUsers}</span><span className="stat-label">Usuarios únicos con acceso</span></Box>
      </Box>

      <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', bgcolor: '#fff', p: 2, mb: 2 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.4fr 1fr 1fr 1fr auto' }, gap: 1.4, alignItems: 'center' }}>
          <TextField
            size="small"
            label="Usuario"
            placeholder="Nombre de usuario"
            value={filters.username}
            onChange={(e) => setFilters((f) => ({ ...f, username: e.target.value }))}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyFilters(); } }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded sx={{ color: '#6f8f96', fontSize: 19 }} /></InputAdornment> } }}
          />
          <TextField select size="small" label="Resultado" value={filters.success} onChange={(e) => setFilters((f) => ({ ...f, success: e.target.value }))}>
            <MenuItem value="all">Todos</MenuItem>
            <MenuItem value="true">Exitosos</MenuItem>
            <MenuItem value="false">Fallidos</MenuItem>
          </TextField>
          <DateField
            label="Desde"
            value={filters.from}
            onChange={(from) => setFilters((f) => ({ ...f, from }))}
            maxDate={filters.to ? new Date(`${filters.to}T00:00:00`) : undefined}
            size="small"
            fullWidth
          />
          <DateField
            label="Hasta"
            value={filters.to}
            onChange={(to) => setFilters((f) => ({ ...f, to }))}
            minDate={filters.from ? new Date(`${filters.from}T00:00:00`) : undefined}
            maxDate={new Date()}
            size="small"
            fullWidth
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="contained" onClick={applyFilters}>Filtrar</Button>
            <Button variant="text" color="inherit" onClick={clearFilters} sx={{ color: '#5d7d84' }}>Limpiar</Button>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.35fr 1fr' }, gap: 2, mb: 2 }}>
        <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', bgcolor: '#fff', p: 2.2 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 14.5, color: '#163b43' }}>Accesos exitosos por día</Typography>
          <Typography sx={{ fontSize: 12.5, color: '#78949a', mb: 1.6 }}>Últimos {chart.arr.length || 0} día(s) con actividad · total de inicios de sesión</Typography>
          {chart.arr.length === 0 ? (
            <Box className="admin-empty" sx={{ py: 4 }}>
              <Typography sx={{ color: '#81999e', fontSize: 13.5 }}>No hay accesos exitosos para los filtros seleccionados.</Typography>
            </Box>
          ) : (
            <Box className="login-chart" role="img" aria-label="Gráfica de accesos por día">
              {chart.arr.map(([date, count]) => (
                <Tooltip key={date} title={`${longDay(date)}: ${count} acceso(s)`}>
                  <Box className="login-bar-col">
                    <span className="login-bar-val">{count}</span>
                    <span className="login-bar" style={{ height: `${Math.max(8, Math.round((count / chart.max) * 100))}%` }} />
                    <span className="login-bar-day">{shortDay(date)}</span>
                  </Box>
                </Tooltip>
              ))}
            </Box>
          )}
        </Paper>
        <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', bgcolor: '#fff', p: 2.2 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 14.5, color: '#163b43' }}>Resumen diario por usuario</Typography>
          <Typography sx={{ fontSize: 12.5, color: '#78949a', mb: 1.2 }}>Cantidad de inicios de sesión exitosos por usuario y día (según filtros)</Typography>
          {dailyRows.length === 0 ? (
            <Typography sx={{ color: '#81999e', fontSize: 13.5, py: 3, textAlign: 'center' }}>Sin datos para mostrar.</Typography>
          ) : (
            <TableContainer sx={{ maxHeight: 236 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Fecha</TableCell>
                    <TableCell>Usuario</TableCell>
                    <TableCell align="right">Accesos</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {dailyRows.map((d, i) => (
                    <TableRow key={`${d.date}-${d.username}-${i}`} hover>
                      <TableCell sx={{ fontSize: 12.6, whiteSpace: 'nowrap' }}>{longDay(d.date)}</TableCell>
                      <TableCell sx={{ fontSize: 12.6 }}>
                        <b>{d.username}</b>{d.fullName ? <span style={{ color: '#7c979d' }}> · {d.fullName}</span> : null}
                      </TableCell>
                      <TableCell align="right"><Chip size="small" label={d.count} sx={{ height: 21, fontSize: 11.5, bgcolor: '#e8f6f4', color: '#1c7b7c' }} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {topUser.length > 0 && (
            <Box sx={{ mt: 1.4, pt: 1.2, borderTop: '1px dashed #e0eded' }}>
              <Typography sx={{ fontSize: 12.3, fontWeight: 700, color: '#5d7d84', mb: 0.6 }}>Usuarios con más accesos en el periodo filtrado</Typography>
              <Box sx={{ display: 'flex', gap: 0.8, flexWrap: 'wrap' }}>
                {topUser.map((u) => (
                  <Chip key={u.username} size="small" label={`@${u.username} · ${u.count}`} sx={{ bgcolor: '#f0f8f7', color: '#256c72', fontSize: 11.8 }} />
                ))}
              </Box>
            </Box>
          )}
        </Paper>
      </Box>

      <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', overflow: 'hidden', bgcolor: '#fff' }}>
        <Box sx={{ px: 2, py: 1.6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e6f0f0', flexWrap: 'wrap', gap: 1 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 14.5, color: '#163b43' }}>Detalle de accesos</Typography>
          <Typography sx={{ fontSize: 12.5, color: '#78949a' }}>{pagination.total} registro(s) · página {pagination.page} de {pagination.pages}</Typography>
        </Box>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 7 }}><CircularProgress size={28} sx={{ color: '#2f8f8a' }} /></Box>
        ) : data.logs.length === 0 ? (
          <Box className="admin-empty">
            <Typography sx={{ fontWeight: 700, color: '#486c74' }}>Sin registros de acceso</Typography>
            <Typography sx={{ color: '#81999e', fontSize: 13.5, mt: 0.5 }}>No hay inicios de sesión que coincidan con los filtros aplicados.</Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 860 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Fecha y hora</TableCell>
                  <TableCell>Usuario</TableCell>
                  <TableCell>Resultado</TableCell>
                  <TableCell>Motivo</TableCell>
                  <TableCell>Dirección IP</TableCell>
                  <TableCell>Navegador / dispositivo</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.logs.map((l) => (
                  <TableRow key={l._id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: 12.8, color: '#34555d' }}>{formatDateTime(l.timestamp)}</TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <UserAvatar user={l.user || { fullName: l.fullName || l.username }} name={l.fullName || l.username} size={30} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 700, fontSize: 13, color: '#163b43' }} noWrap>{l.fullName || l.username || 'Desconocido'}</Typography>
                          <Typography sx={{ fontSize: 12, color: '#1f8a8a' }} noWrap>@{l.username || '—'}{l.user?.exists === false ? ' · cuenta eliminada' : ''}</Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell>
                      {l.success ? (
                        <Chip size="small" icon={<CheckCircleRounded sx={{ fontSize: 15 }} />} label="Exitoso" sx={{ bgcolor: '#e4f6ee', color: '#188267' }} />
                      ) : (
                        <Chip size="small" icon={<CancelRounded sx={{ fontSize: 15 }} />} label="Fallido" sx={{ bgcolor: '#fdecea', color: '#c04a45' }} />
                      )}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12.8, color: l.success ? '#56757c' : '#a2544f' }}>{REASON_LABELS[l.reason] || l.reason || '—'}</TableCell>
                    <TableCell sx={{ fontSize: 12.7, color: '#34555d', fontFamily: 'Consolas, monospace' }}>{l.ip || '—'}</TableCell>
                    <TableCell sx={{ fontSize: 12.6, color: '#56757c' }}>
                      <Tooltip title={l.userAgent || 'Sin datos'}>
                        <span>{describeUserAgent(l.userAgent)}</span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Box sx={{ px: 2, py: 1.4, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1, borderTop: '1px solid #eef5f5' }}>
          <Button size="small" variant="outlined" startIcon={<ChevronLeftRounded />} disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
            Anterior
          </Button>
          <Typography sx={{ fontSize: 12.8, color: '#56757c', px: 1 }}>{pagination.page} / {pagination.pages}</Typography>
          <Button size="small" variant="outlined" endIcon={<ChevronRightRounded />} disabled={page >= pagination.pages || loading} onClick={() => setPage((p) => p + 1)} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
            Siguiente
          </Button>
        </Box>
      </Paper>
    </Box>
  );
}
