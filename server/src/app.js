import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import conversationRoutes from './routes/conversations.js';
import fileRoutes from './routes/files.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = config.clientOrigin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Avatares públicos (los archivos del chat están protegidos por /api/files/:id).
  app.use('/uploads/avatars', express.static(config.avatarsDir, { maxAge: '7d', dotfiles: 'deny', fallthrough: true }));
  app.use('/uploads/group-avatars', express.static(config.groupAvatarsDir, { maxAge: '7d', dotfiles: 'deny', fallthrough: true }));
  app.use('/uploads', (req, res) => res.status(404).json({ message: 'Recurso no encontrado.' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, app: 'ChatGi', time: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/conversations', conversationRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/api', (req, res) => {
    res.status(404).json({ message: 'Endpoint no encontrado.' });
  });

  // Servir el frontend compilado (producción / LAN).
  const indexHtml = path.join(config.clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path.startsWith('/uploads') || req.path.startsWith('/socket.io')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (req, res) => {
      res.type('text/plain').send('ChatGi API activa. Compila el frontend con "npm run build" o usa Vite en desarrollo (puerto 5173).');
    });
  }

  // Manejo centralizado de errores.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (res.headersSent) return res.destroy();
    let status = err.status || err.statusCode || 500;
    let message = err.message || 'Error interno del servidor.';
    let code = err.code;
    if (err.type === 'entity.too.large') {
      status = 413;
      message = 'El fragmento o cuerpo enviado es demasiado grande.';
      code = 'TOO_LARGE';
    } else if (err.type === 'entity.parse.failed') {
      status = 400;
      message = 'El cuerpo de la solicitud no es JSON válido.';
    } else if (err.name === 'CastError') {
      status = 400;
      message = 'Identificador inválido.';
    } else if (err.code === 11000) {
      status = 409;
      message = 'Ya existe un registro con esos datos.';
    }
    if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
    if (req.path?.startsWith('/api')) {
      return res.status(status).json({ message, code, ...(err.extra || {}) });
    }
    return res.status(status).send(message);
  });

  return app;
}
