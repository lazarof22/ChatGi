import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ThemeProvider, CssBaseline, Box, Typography, CircularProgress, Button } from '@mui/material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { esES } from '@mui/x-date-pickers/locales';
import { es } from 'date-fns/locale';
import { SnackbarProvider, useSnackbar } from 'notistack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { theme } from './theme/index.js';
import AuthPage from './pages/AuthPage.jsx';
import ChatPage from './pages/ChatPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import ChatLogo from './components/common/ChatLogo.jsx';
import { useAuthStore } from './store/authStore.js';
import { useChatStore } from './store/chatStore.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

function Splash() {
  return (
    <Box className="splash">
      <Box className="splash-logo"><ChatLogo size={84} /></Box>
      <Typography className="splash-text">Cargando ChatGi…</Typography>
    </Box>
  );
}

function RequireUser({ children }) {
  const { user, status } = useAuthStore();
  const location = useLocation();
  if (status === 'loading') return <Splash />;
  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  return children;
}

function RequireAdmin({ children }) {
  const { user, status } = useAuthStore();
  if (status === 'loading') return <Splash />;
  if (status !== 'authenticated' || !user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}

function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();
  const { enqueueSnackbar } = useSnackbar();
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const clearUser = useAuthStore((s) => s.clearUser);
  const status = useAuthStore((s) => s.status);
  const bootedRef = useRef(false);

  // Comprobar sesión una sola vez al cargar la aplicación.
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    fetchMe();
  }, [fetchMe]);

  // El identificador de usuario se usa para reacciones y notificaciones.
  useEffect(() => {
    const unsub = useAuthStore.subscribe((state) => {
      window.__chatgiUserId = state.user?._id || '';
    });
    window.__chatgiUserId = useAuthStore.getState().user?._id || '';
    return unsub;
  }, []);

  // Sesión inválida / usuario deshabilitado / token revocado.
  useEffect(() => {
    const onUnauthorized = (event) => {
      const detail = event?.detail || {};
      const wasAuthed = useAuthStore.getState().status === 'authenticated';
      const message = detail.code === 'ACCOUNT_DISABLED'
        ? 'Tu cuenta fue deshabilitada por un administrador. Se cerró tu sesión.'
        : detail.message || 'Tu sesión expiró. Inicia sesión nuevamente.';
      useChatStore.getState().reset();
      clearUser({ severity: 'warning', message });
      enqueueSnackbar(message, { variant: 'warning' });
      if (wasAuthed || !['/login', '/register'].includes(window.location.pathname)) {
        navigate('/login', { replace: true, state: { alert: { severity: 'warning', message } } });
      }
    };
    window.addEventListener('chatgi:unauthorized', onUnauthorized);
    return () => window.removeEventListener('chatgi:unauthorized', onUnauthorized);
  }, [clearUser, enqueueSnackbar, navigate]);

  // Notificaciones del Service Worker (clic en una notificación → abrir conversación).
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const onMessage = (event) => {
      const data = event.data || {};
      if (data.type === 'OPEN_CONVERSATION' && data.conversationId) {
        window.dispatchEvent(new CustomEvent('chatgi:open-conversation', { detail: { conversationId: data.conversationId } }));
        if (useAuthStore.getState().user?.role === 'user') navigate('/');
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate]);

  // Si la ruta cambia y el usuario está autenticado, limpiar avisos de redirección antiguos.
  useEffect(() => {
    if (status === 'authenticated' && location.state?.alert) {
      // El aviso se consume en la página de destino.
    }
  }, [status, location]);

  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/" element={<RequireUser><ChatPage /></RequireUser>} />
      <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
      <Route path="*" element={<FallbackRedirect />} />
    </Routes>
  );
}

function FallbackRedirect() {
  const { user, status } = useAuthStore();
  if (status === 'loading') return <Splash />;
  if (status === 'authenticated' && user) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />;
  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <LocalizationProvider
          dateAdapter={AdapterDateFns}
          adapterLocale={es}
          localeText={esES.components.MuiLocalizationProvider.defaultProps.localeText}
        >
          <CssBaseline />
          <SnackbarProvider
            maxSnack={3}
            anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
            autoHideDuration={3800}
            Components={{ default: undefined }}
            dense
          >
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </SnackbarProvider>
        </LocalizationProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
