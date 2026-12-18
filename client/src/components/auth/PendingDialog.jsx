import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Dialog, Box, Typography, CircularProgress, Button, Alert } from '@mui/material';
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded';
import ChatLogo from '../common/ChatLogo.jsx';

/**
 * Diálogo bloqueante mientras el administrador revisa la solicitud.
 * Se conecta por Socket.IO con el waitToken (sin sesión) y escucha la decisión en tiempo real.
 */
export default function PendingDialog({ pending, onAccepted, onDenied }) {
  const [status, setStatus] = useState('waiting'); // waiting | error
  const [error, setError] = useState('');
  const socketRef = useRef(null);
  const callbacks = useRef({ onAccepted, onDenied });
  callbacks.current = { onAccepted, onDenied };

  useEffect(() => {
    if (!pending?.waitToken) return undefined;
    setStatus('waiting');
    setError('');
    const s = io({
      withCredentials: true,
      auth: { waitToken: pending.waitToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 8,
      reconnectionDelay: 1500,
    });
    socketRef.current = s;
    s.on('registration:accepted', () => callbacks.current.onAccepted?.());
    s.on('registration:denied', () => callbacks.current.onDenied?.());
    s.on('registration:pending', () => setStatus('waiting'));
    s.on('connect_error', (err) => {
      const msg = String(err?.message || '');
      if (msg === 'unauthorized') {
        setStatus('error');
        setError('La solicitud expiró o ya no es válida. Vuelve a intentar iniciar sesión para ver su estado.');
      } else {
        setError('Reintentando conexión con el servidor…');
      }
    });
    s.on('connect', () => {
      setError('');
      setStatus('waiting');
    });
    return () => {
      s.removeAllListeners();
      s.disconnect();
      socketRef.current = null;
    };
  }, [pending?.waitToken]);

  return (
    <Dialog
      open={Boolean(pending)}
      onClose={() => {}}
      disableEscapeKeyDown
      maxWidth="xs"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '24px', p: 0, overflow: 'hidden' } } }}
    >
      <Box sx={{ p: 4, textAlign: 'center', background: 'linear-gradient(180deg,#f1fbf9 0%,#ffffff 55%)' }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
          <Box sx={{ position: 'relative', width: 74, height: 74, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CircularProgress size={74} thickness={2.2} sx={{ position: 'absolute', color: '#cdeae5' }} variant="determinate" value={100} />
            <CircularProgress size={74} thickness={2.6} sx={{ position: 'absolute', color: '#1f8a8a' }} />
            <ChatLogo size={42} />
          </Box>
        </Box>
        <Typography variant="h5" sx={{ fontWeight: 800, color: '#12343b', mb: 1, fontSize: 22 }}>
          Solicitud enviada
        </Typography>
        <Typography sx={{ color: '#55757d', fontSize: 15, lineHeight: 1.6 }}>
          Espere a que el administrador acepte su solicitud
        </Typography>
        {pending?.username && (
          <Box sx={{ mt: 2.5, p: 1.8, borderRadius: '14px', bgcolor: '#f2f8f8', border: '1px solid #e0eeee', textAlign: 'left' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <HourglassTopRounded sx={{ fontSize: 18, color: '#e08a3c' }} />
              <Typography sx={{ fontSize: 13.5, color: '#35565f' }}>
                Usuario: <b>{pending.username}</b>
              </Typography>
            </Box>
            {pending.email && (
              <Typography sx={{ fontSize: 13, color: '#6d8b92', mt: 0.6, pl: 3.2 }}>
                {pending.email}
              </Typography>
            )}
            <Typography sx={{ fontSize: 13, color: '#6d8b92', mt: 0.6, pl: 3.2 }}>
              Estado: <b style={{ color: '#c97728' }}>Pendiente de aprobación</b>
            </Typography>
          </Box>
        )}
        {status === 'error' ? (
          <>
            <Alert severity="error" sx={{ mt: 2.5, textAlign: 'left', borderRadius: '12px' }}>{error}</Alert>
            <Button variant="contained" sx={{ mt: 2 }} onClick={() => callbacks.current.onExpired?.()}>
              Volver
            </Button>
          </>
        ) : (
          <Typography sx={{ mt: 2.5, fontSize: 12.5, color: '#7b959b', lineHeight: 1.55 }}>
            Puedes dejar esta ventana abierta. Si la cierras, al intentar iniciar sesión verás el estado actual de tu solicitud.
            {error ? ` ${error}` : ''}
          </Typography>
        )}
      </Box>
      <Box sx={{ height: 5, background: 'linear-gradient(90deg,#2aa39b,#7ad8cf,#2aa39b)', backgroundSize: '200% 100%', animation: 'pendingBar 2.4s linear infinite' }} />
    </Dialog>
  );
}
