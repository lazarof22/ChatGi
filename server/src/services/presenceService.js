import { rooms } from '../utils/io.js';

export async function forceLogout(io, userId, reason = 'disabled') {
  if (!io) return;
  const room = rooms.user(userId);
  const sockets = await io.in(room).fetchSockets();
  for (const s of sockets) {
    try {
      s.emit('user:disabled', { reason });
    } catch {
      // ignorar
    }
    s.disconnect(true);
  }
}

export function isUserConnected(io, userId) {
  if (!io) return false;
  const room = io.sockets.adapter.rooms.get(rooms.user(userId));
  return Boolean(room && room.size > 0);
}
