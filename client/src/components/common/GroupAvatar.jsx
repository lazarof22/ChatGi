import { Avatar, Box } from '@mui/material';
import { GROUP_ICON_MAP } from '../../utils/constants.js';
import { initials } from '../../utils/format.js';

function shade(hex, percent = -22) {
  const h = String(hex || '#1f8a8a').replace('#', '');
  if (h.length !== 6) return '#1f8a8a';
  const num = parseInt(h, 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((num >> 16) + Math.round(2.55 * percent));
  const g = clamp(((num >> 8) & 0xff) + Math.round(2.55 * percent));
  const b = clamp((num & 0xff) + Math.round(2.55 * percent));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export default function GroupAvatar({ conversation, size = 46, sx = {} }) {
  const color = conversation?.color || '#1f8a8a';
  const Icon = GROUP_ICON_MAP[conversation?.icon] || GROUP_ICON_MAP.groups;
  const src = conversation?.avatarUrl || '';
  if (src) {
    return (
      <Avatar
        src={src}
        alt={conversation?.name || 'Equipo'}
        sx={{ width: size, height: size, flexShrink: 0, fontWeight: 800, bgcolor: color, ...sx }}
      >
        {initials(conversation?.name || 'Equipo')}
      </Avatar>
    );
  }
  return (
    <Box
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
        background: `linear-gradient(145deg, ${color} 0%, ${shade(color, -20)} 100%)`,
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)',
        ...sx,
      }}
    >
      <Icon sx={{ fontSize: Math.round(size * 0.5) }} />
    </Box>
  );
}
