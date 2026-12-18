let ioInstance = null;

export function setIO(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

export const rooms = {
  user: (id) => `user:${String(id)}`,
  conversation: (id) => `conv:${String(id)}`,
  registration: (id) => `registration:${String(id)}`,
  admins: 'admins',
};
