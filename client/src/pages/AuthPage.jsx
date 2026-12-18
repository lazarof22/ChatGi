import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputBase, Typography, CircularProgress } from '@mui/material';
import PersonRounded from '@mui/icons-material/PersonRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRounded from '@mui/icons-material/VisibilityOffRounded';
import EmailRounded from '@mui/icons-material/EmailRounded';
import PhoneIphoneRounded from '@mui/icons-material/PhoneIphoneRounded';
import LoginRounded from '@mui/icons-material/LoginRounded';
import PersonAddRounded from '@mui/icons-material/PersonAddRounded';
import AlternateEmailRounded from '@mui/icons-material/AlternateEmailRounded';
import ChatLogo from '../components/common/ChatLogo.jsx';
import AuthScene from '../components/auth/AuthScene.jsx';
import PendingDialog from '../components/auth/PendingDialog.jsx';
import { useAuthStore } from '../store/authStore.js';
import { api } from '../services/api.js';

const EMAIL_RX = /^[^\s@]+@(gmail\.com|correo\.co\.cu)$/i;
const USERNAME_RX = /^[a-zA-Z0-9._-]{3,20}$/;

const registerSchema = z
  .object({
    fullName: z.string().trim().min(3, 'Ingresa tu nombre completo (mínimo 3 caracteres).').max(80, 'Máximo 80 caracteres.'),
    username: z.string().trim().regex(USERNAME_RX, 'Usuario: 3 a 20 caracteres, sin espacios (letras, números, . _ -).'),
    email: z.string().trim().regex(EMAIL_RX, 'Solo se permiten correos @gmail.com o @correo.co.cu.'),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s()-]{7,20}$/, 'Ingresa un teléfono válido (7 a 15 dígitos).')
      .refine((v) => {
        const digits = v.replace(/\D/g, '').length;
        return digits >= 7 && digits <= 15;
      }, 'El teléfono debe tener entre 7 y 15 dígitos.'),
    password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128, 'Máximo 128 caracteres.'),
    confirmPassword: z.string().min(1, 'Confirma tu contraseña.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden.',
    path: ['confirmPassword'],
  });

function WindowsIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2.5 4.6 10.8 3.4v8.1H2.5V4.6Zm9.3-1.3L21.5 2v9.5h-9.7V3.3ZM2.5 12.5h8.3v8.1L2.5 19.4v-6.9Zm9.3 0h9.7V22l-9.7-1.4v-8.1Z" />
    </svg>
  );
}

function AuthField({ icon: Icon, error, endAdornment, ...inputProps }) {
  return (
    <Box sx={{ mb: 1.45 }}>
      <Box className={`auth-field ${error ? 'has-error' : ''}`}>
        <span className="auth-field-icon"><Icon sx={{ fontSize: 21 }} /></span>
        <input className="auth-field-input" {...inputProps} />
        {endAdornment}
      </Box>
      {error && <Typography className="auth-field-error" role="alert">{error}</Typography>}
    </Box>
  );
}

function PasswordField({ icon: Icon, error, registration, ...inputProps }) {
  const [show, setShow] = useState(false);
  return (
    <AuthField
      icon={Icon}
      error={error}
      autoComplete="new-password"
      {...inputProps}
      type={show ? 'text' : 'password'}
      endAdornment={
        <button type="button" className="auth-eye" onClick={() => setShow((v) => !v)} tabIndex={-1} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
          {show ? <VisibilityOffRounded sx={{ fontSize: 21 }} /> : <VisibilityRounded sx={{ fontSize: 21 }} />}
        </button>
      }
    />
  );
}

function LoginForm({ onAlert, onInfo, onPending }) {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const authNotice = useAuthStore((s) => s.authNotice);
  const setAuthNotice = useAuthStore((s) => s.setAuthNotice);
  const {
    register, handleSubmit, formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { identifier: '', password: '', remember: true } });

  useEffect(() => {
    if (authNotice) {
      onAlert(authNotice);
      setAuthNotice(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (values) => {
    onAlert(null);
    try {
      const user = await login({ identifier: values.identifier.trim(), password: values.password, remember: values.remember });
      navigate(user.role === 'admin' ? '/admin' : '/', { replace: true });
    } catch (err) {
      if (err?.code === 'ACCOUNT_PENDING' && err?.data?.waitToken) {
        // La cuenta sigue pendiente: reabrir el diálogo de espera en tiempo real.
        onPending?.({
          requestId: err.data.request?._id || null,
          waitToken: err.data.waitToken,
          username: err.data.request?.username || values.identifier.trim().toLowerCase(),
          email: err.data.request?.email || '',
        });
        return;
      }
      onAlert({ severity: 'error', message: err?.message || 'No se pudo iniciar sesión. Intenta nuevamente.' });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Typography className="auth-title">Iniciar Sesión</Typography>
      <Typography className="auth-subtitle">Accede a tu cuenta corporativa</Typography>

      <AuthField
        icon={PersonRounded}
        placeholder="Usuario o correo"
        aria-label="Usuario o correo"
        autoComplete="username"
        autoFocus
        error={errors.identifier?.message}
        {...register('identifier', { required: 'Ingresa tu usuario o correo.' })}
      />
      <PasswordField
        icon={LockRounded}
        placeholder="Contraseña"
        aria-label="Contraseña"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password', { required: 'Ingresa tu contraseña.' })}
      />

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2.1, mt: 0.2 }}>
        <label className="auth-check">
          <input type="checkbox" {...register('remember')} />
          <span className="auth-check-box" />
          <span>Recordarme</span>
        </label>
        <button type="button" className="auth-link" onClick={() => onInfo('forgot')}>¿Olvidaste tu contraseña?</button>
      </Box>

      <button type="submit" className="auth-submit" disabled={isSubmitting}>
        {isSubmitting ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : <LoginRounded sx={{ fontSize: 22 }} />}
        <span>Entrar</span>
      </button>

      <Box className="auth-divider"><span /><i>•</i><span /></Box>

      <button type="button" className="auth-windows" onClick={() => onInfo('windows-login')}>
        <WindowsIcon />
        <span>Iniciar con Windows</span>
      </button>

      <Typography className="auth-switch">
        ¿No tienes una cuenta?{' '}
        <button type="button" className="auth-link strong" onClick={() => navigate('/register')}>Crear cuenta</button>
      </Typography>
    </form>
  );
}

function RegisterForm({ onAlert, onInfo, onPending }) {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const {
    register, handleSubmit, watch, formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    mode: 'onChange',
    defaultValues: { fullName: '', username: '', email: '', phone: '', password: '', confirmPassword: '' },
  });
  const password = watch('password');
  const confirmPassword = watch('confirmPassword');
  const mismatch = Boolean(confirmPassword) && password !== confirmPassword;

  const onSubmit = async (values) => {
    onAlert(null);
    setSubmitting(true);
    try {
      const data = await api('/auth/register', {
        method: 'POST',
        body: {
          fullName: values.fullName.trim(),
          username: values.username.trim().toLowerCase(),
          email: values.email.trim().toLowerCase(),
          phone: values.phone.trim(),
          password: values.password,
        },
      });
      onPending({
        requestId: data.requestId,
        waitToken: data.waitToken,
        username: values.username.trim().toLowerCase(),
        email: values.email.trim().toLowerCase(),
      });
    } catch (err) {
      onAlert({ severity: 'error', message: err?.message || 'No se pudo enviar la solicitud. Intenta nuevamente.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Typography className="auth-title">Crear Cuenta</Typography>
      <Typography className="auth-subtitle">Únete a nuestro chat corporativo</Typography>

      <div className="auth-grid-2">
        <AuthField
          icon={PersonRounded}
          placeholder="Nombre completo"
          aria-label="Nombre completo"
          autoComplete="name"
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <AuthField
          icon={AlternateEmailRounded}
          placeholder="Usuario"
          aria-label="Nombre de usuario"
          autoComplete="username"
          error={errors.username?.message}
          {...register('username')}
        />
      </div>
      <div className="auth-grid-2">
        <AuthField
          icon={EmailRounded}
          placeholder="Correo corporativo"
          aria-label="Correo corporativo"
          autoComplete="email"
          type="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <AuthField
          icon={PhoneIphoneRounded}
          placeholder="Teléfono"
          aria-label="Número de teléfono"
          autoComplete="tel"
          type="tel"
          error={errors.phone?.message}
          {...register('phone')}
        />
      </div>
      <div className="auth-grid-2">
        <PasswordField
          icon={LockRounded}
          placeholder="Contraseña"
          aria-label="Contraseña"
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          icon={LockRounded}
          placeholder="Repetir contraseña"
          aria-label="Confirmar contraseña"
          error={errors.confirmPassword?.message || (mismatch ? 'Las contraseñas no coinciden.' : '')}
          {...register('confirmPassword')}
        />
      </div>
      <Typography className="auth-hint">
        Correo permitido: <b>@gmail.com</b> o <b>@correo.co.cu</b> · Contraseña mínima de 8 caracteres.
      </Typography>

      <button type="submit" className="auth-submit" disabled={submitting || mismatch}>
        {submitting ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : <PersonAddRounded sx={{ fontSize: 22 }} />}
        <span>Registrarse</span>
      </button>

      <Box className="auth-divider"><span /><i>•</i><span /></Box>

      <button type="button" className="auth-windows" onClick={() => onInfo('windows-register')}>
        <WindowsIcon />
        <span>Registrarse con Windows</span>
      </button>

      <Typography className="auth-switch">
        ¿Ya tienes una cuenta?{' '}
        <button type="button" className="auth-link strong" onClick={() => navigate('/login')}>Iniciar Sesión</button>
      </Typography>
    </form>
  );
}

export default function AuthPage({ mode = 'login' }) {
  const isLogin = mode === 'login';
  const navigate = useNavigate();
  const location = useLocation();
  const { user, status } = useAuthStore();
  const [alert, setAlert] = useState(location.state?.alert || null);
  const [pending, setPending] = useState(null);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (status === 'authenticated' && user) {
      navigate(user.role === 'admin' ? '/admin' : '/', { replace: true });
    }
  }, [status, user, navigate]);

  useEffect(() => {
    if (location.state?.alert) {
      setAlert(location.state.alert);
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  useEffect(() => {
    if (isLogin) return;
    try {
      const raw = sessionStorage.getItem('chatgi_pending');
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved?.waitToken) setPending(saved);
      }
    } catch {
      // ignorar
    }
  }, [isLogin]);

  useEffect(() => {
    if (!pending) return;
    try { sessionStorage.setItem('chatgi_pending', JSON.stringify(pending)); } catch { /* ignorar */ }
  }, [pending]);

  const clearPending = () => {
    setPending(null);
    try { sessionStorage.removeItem('chatgi_pending'); } catch { /* ignorar */ }
  };

  const handleAccepted = () => {
    clearPending();
    navigate('/login', {
      replace: true,
      state: { alert: { severity: 'success', message: 'Su solicitud ha sido aceptada, por favor inicie sesión para acceder al chat' } },
    });
  };

  const handleDenied = () => {
    clearPending();
    setAlert({ severity: 'error', message: 'Su solicitud fue denegada por un administrador.' });
  };

  const handleExpired = () => {
    clearPending();
    navigate('/login', { replace: true });
  };

  const openInfo = (kind) => setInfo(kind);

  const infoContent = {
    forgot: {
      title: '¿Olvidaste tu contraseña?',
      body: 'Por seguridad, las contraseñas no se muestran ni se envían por correo. Solicita al administrador del sistema que restablezca tu contraseña desde el panel de usuarios. Después podrás iniciar sesión con la nueva contraseña y cambiarla desde Ajustes.',
    },
    'windows-login': {
      title: 'Iniciar sesión con Windows',
      body: 'El acceso integrado con cuentas de Windows (Active Directory) requiere configuración de dominio en el servidor. En esta instalación utiliza tu usuario o correo y contraseña de ChatGi. Si tu empresa cuenta con dominio, el administrador puede habilitar el inicio de sesión con Windows en el servidor.',
    },
    'windows-register': {
      title: 'Registrarse con Windows',
      body: 'El registro con Windows no está habilitado en esta instalación. Completa el formulario con tu nombre, usuario, correo permitido (@gmail.com o @correo.co.cu), teléfono y contraseña. Un administrador revisará y aprobará tu solicitud.',
    },
  }[info || 'forgot'];

  return (
    <Box className="auth-page">
      <div className="auth-orb auth-orb-1" />
      <div className="auth-orb auth-orb-2" />
      <div className="auth-orb auth-orb-3" />
      <div className="auth-beam auth-beam-1" />
      <div className="auth-beam auth-beam-2" />

      <Box className="auth-shell">
        <Box className="auth-brand">
          <Box className="auth-brand-content">
            <div className="auth-logo"><ChatLogo size={92} /></div>
            <Typography component="h1" className="auth-brand-title">Chat Corporativo</Typography>
            <Typography component="div" className="auth-brand-lan">LAN</Typography>
            <Typography className="auth-brand-tag">Conecta • Comparte • Trabaja en equipo</Typography>
          </Box>
          <AuthScene className="auth-scene" />
          <div className="auth-brand-shade" />
        </Box>

        <Box className="auth-panel-wrap">
          <Box className="auth-panel">
            <Box className="auth-accent" />
            {alert && (
              <Alert severity={alert.severity || 'info'} onClose={() => setAlert(null)} sx={{ mb: 2, borderRadius: '12px', fontSize: 13.5, alignItems: 'center' }}>
                {alert.message}
              </Alert>
            )}
            {isLogin ? (
              <LoginForm onAlert={setAlert} onInfo={openInfo} onPending={setPending} />
            ) : (
              <RegisterForm onAlert={setAlert} onInfo={openInfo} onPending={setPending} />
            )}
          </Box>
        </Box>
      </Box>

      <Typography className="auth-footer">ChatGi · Comunicación privada para tu red local</Typography>

      <PendingDialog pending={pending} onAccepted={handleAccepted} onDenied={handleDenied} onExpired={handleExpired} />

      <Dialog open={Boolean(info)} onClose={() => setInfo(null)} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px', p: 1 } } }}>
        <DialogTitle sx={{ fontWeight: 800, color: '#12343b' }}>{infoContent?.title}</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: '#57757d', lineHeight: 1.65, fontSize: 14.5 }}>{infoContent?.body}</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="contained" onClick={() => setInfo(null)}>Entendido</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
