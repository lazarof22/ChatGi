import { Avatar, Box } from '@mui/material';
import { initials } from '../../utils/format.js';

const GRADIENTS = [
  ['#2aa7a0', '#156f75'],
  ['#5f8fe8', '#3557b7'],
  ['#a078e0', '#6b43b8'],
  ['#f0955e', '#c55e2c'],
  ['#3db88a', '#1a7c63'],
  ['#e07088', '#b64362'],
  ['#4ab3c8', '#22788f'],
];

export function colorForName(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 9973;
  return GRADIENTS[hash % GRADIENTS.length];
}

/**
 * Avatar de usuario. El punto de presencia va sobre el borde inferior derecho.
 */
export default function UserAvatar({ user, name, size = 44, showStatus = false, status, sx = {}, dotBorder = '#ffffff' }) {
  const displayName = name || user?.fullName || user?.username || 'Usuario';
  const src = user?.avatarUrl || '';
  const isOnline = (status || user?.status) === 'online';
  const [c1, c2] = colorForName(displayName);
  return (
    <Box sx={{ position: 'relative', display: 'inline-flex', flexShrink: 0, width: size, height: size, ...sx }}>
      <Avatar
        src={src || undefined}
        alt={displayName}
        sx={{
          width: size,
          height: size,
          fontSize: Math.max(11, Math.round(size * 0.36)),
          fontWeight: 800,
          color: '#fff',
          background: `linear-gradient(135deg, ${c1}, ${c2})`,
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.25)',
        }}
      >
        {initials(displayName)}
      </Avatar>
      {showStatus && (
        <Box
          component="span"
          sx={{
            position: 'absolute',
            right: -size * 0.02,
            bottom: -size * 0.02,
            width: Math.max(10, size * 0.26),
            height: Math.max(10, size * 0.26),
            borderRadius: '50%',
            bgcolor: isOnline ? '#26c281' : '#a7b9bd',
            border: `2px solid ${dotBorder}`,
            boxShadow: '0 1px 3px rgba(0,0,0,0.18)',
          }}
        />
      )}
    </Box>
  );
}
