import { io } from 'socket.io-client';

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io({
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
    });
  }
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

/** Emite un evento con acknowledgement y convierte las respuestas {ok:false} en errores. */
export function emitAck(event, payload = {}, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const s = getSocket();
    if (!s.connected) {
      reject(new Error('Sin conexión con el servidor. Reintentando…'));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('El servidor tardó demasiado en responder. Intenta de nuevo.'));
    }, timeout);
    s.emit(event, payload, (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (res && res.ok) resolve(res);
      else {
        const err = new Error(res?.error || 'No se pudo completar la operación.');
        err.code = res?.code;
        reject(err);
      }
    });
  });
}
