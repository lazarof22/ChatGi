import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, Button, CircularProgress, Chip, TextField, MenuItem, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Paper, Tooltip, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, InputAdornment, Alert, LinearProgress,
} from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { fileVisual } from '../chat/FileCard.jsx';
import UserAvatar from '../common/UserAvatar.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import DateField from '../common/DateField.jsx';
import { FILE_CATEGORIES } from '../../utils/constants.js';
import { api } from '../../services/api.js';
import { formatBytes, formatDateTime, normalizeSearch } from '../../utils/format.js';

function PreviewContent({ file }) {
  if (!file) return null;
  const src = `/api/files/${file._id}?inline=1`;
  if (file.category === 'imagen') {
    return <img src={src} alt={file.originalName} style={{ maxWidth: '100%', maxHeight: '62vh', display: 'block', margin: '0 auto', borderRadius: 12 }} />;
  }
  if (file.category === 'video') {
    return <video src={src} controls style={{ width: '100%', maxHeight: '62vh', borderRadius: 12, background: '#04161c' }} />;
  }
  if (file.category === 'audio') {
    return (
      <Box sx={{ p: 2, borderRadius: '14px', bgcolor: '#f2faf9', border: '1px solid #dcefee' }}>
        <audio src={src} controls style={{ width: '100%' }} />
        {file.duration ? <Typography sx={{ fontSize: 12.5, color: '#6a8a90', mt: 1 }}>Duración: {Math.round(file.duration)} s</Typography> : null}
      </Box>
    );
  }
  if (String(file.ext).toLowerCase() === 'pdf') {
    return (
      <Box>
        <iframe title={file.originalName} src={src} style={{ width: '100%', height: '60vh', border: '1px solid #dce9e9', borderRadius: 12, background: '#fff' }} />
        <Typography sx={{ fontSize: 12.3, color: '#7f989e', mt: 1 }}>
          Si el visor no carga, usa “Abrir en pestaña nueva” o descarga el archivo.
        </Typography>
      </Box>
    );
  }
  const { Icon, bg, color } = fileVisual(file.category, file.ext);
  return (
    <Box sx={{ textAlign: 'center', py: 4 }}>
      <span className="file-ic" style={{ background: bg, color, width: 64, height: 64, borderRadius: 18, margin: '0 auto 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon sx={{ fontSize: 34 }} />
      </span>
      <Typography sx={{ fontWeight: 700, color: '#17444d' }}>{file.originalName}</Typography>
      <Typography sx={{ color: '#78949a', fontSize: 13.5, mt: 0.6 }}>
        Este tipo de archivo ({file.ext ? `.${file.ext}` : file.mimeType}) no tiene vista previa en el navegador. Puedes descargarlo o abrirlo en una pestaña nueva.
      </Typography>
    </Box>
  );
}

export default function FilesSection() {
  const { enqueueSnackbar } = useSnackbar();
  const [filters, setFilters] = useState({ q: '', category: '', uploadedBy: '', from: '', to: '' });
  const [applied, setApplied] = useState({ q: '', category: '', uploadedBy: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ files: [], summary: { totalCount: 0, totalSize: 0, byCategory: [], byUser: [] }, pagination: { page: 1, pages: 1, total: 0, limit: 10 } });
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [preview, setPreview] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '10');
      if (applied.q.trim()) params.set('q', applied.q.trim());
      if (applied.category) params.set('category', applied.category);
      if (applied.uploadedBy) params.set('uploadedBy', applied.uploadedBy);
      if (applied.from) params.set('from', applied.from);
      if (applied.to) params.set('to', applied.to);
      const res = await api(`/admin/files?${params.toString()}`, { silent401: true });
      setData(res);
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo cargar la lista de archivos.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [page, applied, enqueueSnackbar]);

  useEffect(() => { load(); }, [load, reloadKey]);

  const applyFilters = () => { setPage(1); setApplied({ ...filters }); setReloadKey((k) => k + 1); };
  const clearFilters = () => {
    const empty = { q: '', category: '', uploadedBy: '', from: '', to: '' };
    setFilters(empty); setApplied(empty); setPage(1); setReloadKey((k) => k + 1);
  };

  const summary = data.summary || { totalCount: 0, totalSize: 0, byCategory: [], byUser: [] };
  const catsWithData = useMemo(() => (summary.byCategory || []).filter((c) => c.count > 0), [summary]);
  const maxCat = Math.max(1, ...catsWithData.map((c) => c.count));
  const pagination = data.pagination || { page: 1, pages: 1, total: 0 };

  const doDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api(`/admin/files/${deleteTarget._id}`, { method: 'DELETE' });
      enqueueSnackbar(res.message || 'Archivo eliminado por moderación.', { variant: 'success' });
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo eliminar el archivo.', { variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800, color: '#12343b' }}>Archivos enviados</Typography>
          <Typography sx={{ color: '#64838a', fontSize: 14, mt: 0.3 }}>
            Supervisa todos los archivos compartidos, previsualiza o descarga su contenido y elimina los que infrinjan las políticas de la empresa.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshRounded />} onClick={() => setReloadKey((k) => k + 1)} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
          Actualizar
        </Button>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr 1fr' }, gap: 2, mb: 2 }}>
        <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', bgcolor: '#fff', p: 2.2 }}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#68868d', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total de archivos</Typography>
          <Typography sx={{ fontSize: 32, fontWeight: 800, color: '#15454e', lineHeight: 1.25 }}>{summary.totalCount}</Typography>
          <Typography sx={{ fontSize: 13.2, color: '#64838a' }}>Ocupan {formatBytes(summary.totalSize)} en el servidor</Typography>
        </Paper>
        <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', bgcolor: '#fff', p: 2.2 }}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#68868d', textTransform: 'uppercase', letterSpacing: '0.04em', mb: 1 }}>Por categoría</Typography>
          {catsWithData.length === 0 ? (
            <Typography sx={{ fontSize: 13.2, color: '#81999e' }}>Sin archivos todavía.</Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.9 }}>
              {catsWithData.map((c) => {
                const label = FILE_CATEGORIES.find((x) => x.key === c.category)?.label || c.category;
                return (
                  <Box key={c.category}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.6, color: '#3d6068', mb: 0.25 }}>
                      <span><b>{label}</b> · {c.count} · {formatBytes(c.totalSize)}</span>
                      <span>{Math.round((c.count / Math.max(1, summary.totalCount)) * 100)}%</span>
                    </Box>
                    <LinearProgress variant="determinate" value={(c.count / maxCat) * 100} sx={{ height: 6, borderRadius: 4, bgcolor: '#edf5f4', '& .MuiLinearProgress-bar': { bgcolor: '#2b9a93', borderRadius: 4 } }} />
                  </Box>
                );
              })}
            </Box>
          )}
        </Paper>
        <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', bgcolor: '#fff', p: 2.2 }}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#68868d', textTransform: 'uppercase', letterSpacing: '0.04em', mb: 1 }}>Por usuario</Typography>
          {summary.byUser.length === 0 ? (
            <Typography sx={{ fontSize: 13.2, color: '#81999e' }}>Sin archivos todavía.</Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.9, maxHeight: 168, overflowY: 'auto', pr: 0.5 }}>
              {summary.byUser.slice(0, 8).map((u) => (
                <Box key={u.userId} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <UserAvatar user={{ fullName: u.fullName, avatarUrl: u.avatarUrl }} name={u.fullName} size={30} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#1d444c' }} noWrap>{u.fullName}</Typography>
                    <Typography sx={{ fontSize: 11.8, color: '#7c979d' }} noWrap>@{u.username} · {u.count} archivo(s)</Typography>
                  </Box>
                  <Typography sx={{ fontSize: 12.3, color: '#3d6870', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatBytes(u.totalSize)}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </Paper>
      </Box>

      <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', bgcolor: '#fff', p: 2, mb: 2 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.5fr 1fr 1.2fr 1fr 1fr auto' }, gap: 1.3, alignItems: 'center' }}>
          <TextField
            size="small"
            label="Nombre del archivo"
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyFilters(); } }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded sx={{ color: '#6f8f96', fontSize: 19 }} /></InputAdornment> } }}
          />
          <TextField select size="small" label="Categoría" value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}>
            <MenuItem value="">Todas</MenuItem>
            {FILE_CATEGORIES.map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Subido por" value={filters.uploadedBy} onChange={(e) => setFilters((f) => ({ ...f, uploadedBy: e.target.value }))}>
            <MenuItem value="">Todos</MenuItem>
            {summary.byUser.map((u) => <MenuItem key={u.userId} value={u.userId}>{u.fullName} (@{u.username})</MenuItem>)}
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

      <Paper elevation={0} sx={{ borderRadius: '18px', border: '1px solid #dfecec', overflow: 'hidden', bgcolor: '#fff' }}>
        <Box sx={{ px: 2, py: 1.6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e6f0f0', flexWrap: 'wrap', gap: 1 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 14.5, color: '#163b43' }}>Archivos ({pagination.total})</Typography>
          <Typography sx={{ fontSize: 12.5, color: '#78949a' }}>Página {pagination.page} de {pagination.pages}</Typography>
        </Box>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 7 }}><CircularProgress size={28} sx={{ color: '#2f8f8a' }} /></Box>
        ) : data.files.length === 0 ? (
          <Box className="admin-empty">
            <Typography sx={{ fontWeight: 700, color: '#486c74' }}>No hay archivos</Typography>
            <Typography sx={{ color: '#81999e', fontSize: 13.5, mt: 0.5 }}>No se encontraron archivos con los filtros seleccionados.</Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ minWidth: 940 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Archivo</TableCell>
                  <TableCell>Tamaño</TableCell>
                  <TableCell>Subido por</TableCell>
                  <TableCell>Conversación</TableCell>
                  <TableCell>Fecha</TableCell>
                  <TableCell align="right">Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.files.map((f) => {
                  const { Icon, bg, color } = fileVisual(f.category, f.ext);
                  return (
                    <TableRow key={f._id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                          <span className="file-ic" style={{ background: bg, color }}><Icon sx={{ fontSize: 20 }} /></span>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: 13.3, color: '#163b43', maxWidth: 290 }} noWrap title={f.originalName}>{f.originalName}</Typography>
                            <Box sx={{ display: 'flex', gap: 0.6, alignItems: 'center', mt: 0.25, flexWrap: 'wrap' }}>
                              <Chip size="small" label={FILE_CATEGORIES.find((c) => c.key === f.category)?.label || f.category} sx={{ height: 19, fontSize: 10.8, bgcolor: '#f0f6f6', color: '#4c7077' }} />
                              {f.risky && (
                                <Tooltip title="Extensión potencialmente peligrosa (ejecutable o script). El archivo se descarga, nunca se ejecuta en el servidor.">
                                  <Chip size="small" icon={<WarningAmberRounded sx={{ fontSize: 14 }} />} label="Riesgo" sx={{ height: 19, fontSize: 10.8, bgcolor: '#fdf1e3', color: '#b56a1c' }} />
                                </Tooltip>
                              )}
                            </Box>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ fontSize: 12.7, color: '#34555d', whiteSpace: 'nowrap' }}>{formatBytes(f.size)}</TableCell>
                      <TableCell>
                        {f.uploadedBy ? (
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.9 }}>
                            <UserAvatar user={f.uploadedBy} size={28} />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography sx={{ fontSize: 12.9, fontWeight: 700, color: '#1d444c' }} noWrap>{f.uploadedBy.fullName}</Typography>
                              <Typography sx={{ fontSize: 11.8, color: '#78949a' }} noWrap>@{f.uploadedBy.username}</Typography>
                            </Box>
                          </Box>
                        ) : (
                          <Typography sx={{ fontSize: 12.7, color: '#8aa1a6' }}>Usuario eliminado</Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12.7, color: '#34555d' }}>
                        {f.conversation ? (f.conversation.type === 'group' ? `Equipo: ${f.conversation.name || 'Sin nombre'}` : 'Chat individual') : '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12.6, color: '#56757c', whiteSpace: 'nowrap' }}>{formatDateTime(f.createdAt)}</TableCell>
                      <TableCell align="right">
                        <Box sx={{ display: 'inline-flex', gap: 0.2 }}>
                          <Tooltip title="Vista previa"><IconButton size="small" onClick={() => setPreview(f)} aria-label={`Vista previa de ${f.originalName}`}><VisibilityRounded sx={{ fontSize: 19, color: '#2a7c82' }} /></IconButton></Tooltip>
                          <Tooltip title="Descargar"><IconButton component="a" href={`/api/files/${f._id}?download=1`} size="small" aria-label={`Descargar ${f.originalName}`}><DownloadRounded sx={{ fontSize: 19, color: '#2a7c82' }} /></IconButton></Tooltip>
                          <Tooltip title="Eliminar por moderación"><IconButton size="small" onClick={() => setDeleteTarget(f)} aria-label={`Eliminar ${f.originalName}`}><DeleteOutlineRounded sx={{ fontSize: 19, color: '#c76862' }} /></IconButton></Tooltip>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Box sx={{ px: 2, py: 1.4, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1, borderTop: '1px solid #eef5f5' }}>
          <Button size="small" variant="outlined" startIcon={<ChevronLeftRounded />} disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>Anterior</Button>
          <Typography sx={{ fontSize: 12.8, color: '#56757c', px: 1 }}>{pagination.page} / {pagination.pages}</Typography>
          <Button size="small" variant="outlined" endIcon={<ChevronRightRounded />} disabled={page >= pagination.pages || loading} onClick={() => setPage((p) => p + 1)} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>Siguiente</Button>
        </Box>
      </Paper>

      {/* Vista previa */}
      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} maxWidth="md" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px' } } }}>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, fontWeight: 800, pb: 1 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="div" sx={{ fontWeight: 800, fontSize: 17, color: '#12343b' }} noWrap>{preview?.originalName}</Typography>
            <Typography component="div" sx={{ fontSize: 12.5, color: '#6d8b92', fontWeight: 500 }}>
              {preview ? `${formatBytes(preview.size)} · ${preview.mimeType} · ${preview.uploadedBy?.fullName || 'Usuario eliminado'} · ${formatDateTime(preview.createdAt)}` : ''}
            </Typography>
          </Box>
          <IconButton size="small" onClick={() => setPreview(null)} aria-label="Cerrar vista previa"><CloseRounded fontSize="small" /></IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          {preview?.risky && (
            <Alert severity="warning" sx={{ mb: 1.6, borderRadius: '12px' }}>
              Extensión potencialmente peligrosa. Se recomienda descargar solo si confías en el remitente y analizarlo con un antivirus antes de abrirlo.
            </Alert>
          )}
          <PreviewContent file={preview} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          {preview && (
            <Button variant="outlined" startIcon={<OpenInNewRounded />} component="a" href={`/api/files/${preview._id}?inline=1`} target="_blank" rel="noreferrer" sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
              Abrir en pestaña nueva
            </Button>
          )}
          {preview && (
            <Button variant="contained" startIcon={<DownloadRounded />} component="a" href={`/api/files/${preview._id}?download=1`}>
              Descargar
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar archivo por moderación"
        message={deleteTarget ? `¿Eliminar "${deleteTarget.originalName}"? El archivo se borrará del servidor y todas las copias reenviadas quedarán bloqueadas. Los mensajes que lo contienen mostrarán “Archivo eliminado por moderación”. Esta acción no se puede deshacer.` : ''}
        confirmLabel="Eliminar archivo"
        danger
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={doDelete}
      />
    </Box>
  );
}
