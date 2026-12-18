import { Box, Typography, IconButton, Tooltip } from '@mui/material';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import ImageRounded from '@mui/icons-material/ImageRounded';
import MovieRounded from '@mui/icons-material/MovieRounded';
import AudiotrackRounded from '@mui/icons-material/AudiotrackRounded';
import DescriptionRounded from '@mui/icons-material/DescriptionRounded';
import FolderZipRounded from '@mui/icons-material/FolderZipRounded';
import TerminalRounded from '@mui/icons-material/TerminalRounded';
import InsertDriveFileRounded from '@mui/icons-material/InsertDriveFileRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import { formatBytes } from '../../utils/format.js';

export function fileVisual(category, ext = '') {
  switch (category) {
    case 'imagen': return { Icon: ImageRounded, bg: '#e1f4fd', color: '#2593cf' };
    case 'video': return { Icon: MovieRounded, bg: '#f0e9fb', color: '#7b52c7' };
    case 'audio': return { Icon: AudiotrackRounded, bg: '#e4f6ee', color: '#1b9a78' };
    case 'comprimido': return { Icon: FolderZipRounded, bg: '#fdf1dc', color: '#d28a1f' };
    case 'ejecutable': return { Icon: TerminalRounded, bg: '#fde9e7', color: '#c94a45' };
    case 'documento':
      if (['pdf'].includes(String(ext).toLowerCase())) return { Icon: DescriptionRounded, bg: '#fde8e6', color: '#d94842' };
      if (['xls', 'xlsx', 'csv'].includes(String(ext).toLowerCase())) return { Icon: DescriptionRounded, bg: '#e4f5ec', color: '#1e916b' };
      return { Icon: DescriptionRounded, bg: '#e6eefb', color: '#3367c9' };
    default: return { Icon: InsertDriveFileRounded, bg: '#e9f1f2', color: '#587b84' };
  }
}

export default function FileCard({ attachment, own = false }) {
  if (!attachment) return null;
  if (attachment.removed) {
    return (
      <Box className={`file-card removed ${own ? 'own' : ''}`}>
        <span className="file-ic" style={{ background: '#eef2f2', color: '#8ba0a4' }}><BlockRounded sx={{ fontSize: 22 }} /></span>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography className="file-name" noWrap sx={{ textDecoration: 'line-through', color: '#8ba0a4' }}>{attachment.originalName}</Typography>
          <Typography className="file-meta">Archivo eliminado por moderación</Typography>
        </Box>
      </Box>
    );
  }
  const { Icon, bg, color } = fileVisual(attachment.category, attachment.ext);
  return (
    <Box className={`file-card ${own ? 'own' : ''}`}>
      <span className="file-ic" style={{ background: bg, color }}><Icon sx={{ fontSize: 23 }} /></span>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography className="file-name" noWrap title={attachment.originalName}>{attachment.originalName}</Typography>
        <Typography className="file-meta">
          {formatBytes(attachment.size)}{attachment.risky ? ' · ⚠ Extensión potencialmente peligrosa' : ''}
        </Typography>
      </Box>
      <Tooltip title="Descargar">
        <IconButton component="a" href={`/api/files/${attachment._id}?download=1`} size="small" className="file-download" aria-label={`Descargar ${attachment.originalName}`}>
          <DownloadRounded sx={{ fontSize: 21 }} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}
