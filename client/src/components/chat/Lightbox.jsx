import { useEffect } from 'react';
import { Dialog, Box, IconButton, Typography, Tooltip } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import { formatDateTime, formatBytes } from '../../utils/format.js';

export default function Lightbox({ open, images = [], index = 0, onClose, onIndexChange, senderName, createdAt }) {
  const current = images[index] || null;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowLeft' && images.length > 1) onIndexChange?.((index - 1 + images.length) % images.length);
      if (e.key === 'ArrowRight' && images.length > 1) onIndexChange?.((index + 1) % images.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, index, images.length, onClose, onIndexChange]);

  if (!current) return null;
  return (
    <Dialog open={open} onClose={onClose} fullScreen slotProps={{ paper: { sx: { bgcolor: 'rgba(4, 20, 25, 0.97)', backgroundImage: 'radial-gradient(circle at 50% 30%, rgba(35,120,125,0.25), transparent 60%)' } } }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: { xs: 2, sm: 3 }, py: 2, color: '#eaf7f6' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 15 }} noWrap>{current.originalName}</Typography>
            <Typography sx={{ fontSize: 12.5, color: '#9dc3c8' }}>
              {senderName ? `${senderName} · ` : ''}{createdAt ? `${formatDateTime(createdAt)} · ` : ''}{formatBytes(current.size)}
              {images.length > 1 ? ` · ${index + 1} de ${images.length}` : ''}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Tooltip title="Descargar">
              <IconButton component="a" href={`/api/files/${current._id}?download=1`} sx={{ color: '#eaf7f6', bgcolor: 'rgba(255,255,255,0.08)' }}>
                <DownloadRounded />
              </IconButton>
            </Tooltip>
            <IconButton onClick={onClose} sx={{ color: '#eaf7f6', bgcolor: 'rgba(255,255,255,0.08)' }} aria-label="Cerrar visor">
              <CloseRounded />
            </IconButton>
          </Box>
        </Box>
        <Box sx={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', px: { xs: 1, sm: 7 }, pb: 3, minHeight: 0 }}>
          {images.length > 1 && (
            <IconButton
              onClick={() => onIndexChange?.((index - 1 + images.length) % images.length)}
              sx={{ position: 'absolute', left: { xs: 6, sm: 18 }, zIndex: 2, color: '#fff', bgcolor: 'rgba(255,255,255,0.1)', '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' } }}
              aria-label="Imagen anterior"
            >
              <ChevronLeftRounded fontSize="large" />
            </IconButton>
          )}
          <img
            key={current._id}
            src={`/api/files/${current._id}?inline=1`}
            alt={current.originalName}
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 12, boxShadow: '0 20px 70px rgba(0,0,0,0.55)' }}
          />
          {images.length > 1 && (
            <IconButton
              onClick={() => onIndexChange?.((index + 1) % images.length)}
              sx={{ position: 'absolute', right: { xs: 6, sm: 18 }, zIndex: 2, color: '#fff', bgcolor: 'rgba(255,255,255,0.1)', '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' } }}
              aria-label="Imagen siguiente"
            >
              <ChevronRightRounded fontSize="large" />
            </IconButton>
          )}
        </Box>
        {images.length > 1 && (
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center', pb: 2.5, px: 2, overflowX: 'auto' }}>
            {images.map((img, i) => (
              <button
                key={img._id}
                type="button"
                onClick={() => onIndexChange?.(i)}
                className={`lightbox-thumb ${i === index ? 'active' : ''}`}
                aria-label={`Ver imagen ${i + 1}`}
              >
                <img src={`/api/files/${img._id}?inline=1`} alt={img.originalName} />
              </button>
            ))}
          </Box>
        )}
      </Box>
    </Dialog>
  );
}
