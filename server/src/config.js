import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const uploadsDir = path.resolve(SERVER_ROOT, process.env.UPLOADS_DIR || 'uploads');
const useHttps = String(process.env.HTTPS || '').toLowerCase() === 'true';

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4080),
  host: process.env.HOST || '0.0.0.0',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/chatgi',
  jwtSecret: process.env.JWT_SECRET || 'chatgi-dev-secret-cambia-esto',
  adminUsername: (process.env.ADMIN_USERNAME || 'administrador').toLowerCase(),
  adminEmail: (process.env.ADMIN_EMAIL || 'administrador@correo.co.cu').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  cookieName: 'chatgi_token',
  clientOrigin: process.env.CLIENT_ORIGIN || '',
  appTimezone: process.env.APP_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  chunkSize: Number(process.env.CHUNK_SIZE || 5 * 1024 * 1024),
  useHttps,
  cookieSecure: String(process.env.COOKIE_SECURE || '').toLowerCase() === 'true' || useHttps,
  sslKey: process.env.SSL_KEY || '',
  sslCert: process.env.SSL_CERT || '',
  uploadsDir,
  avatarsDir: path.join(uploadsDir, 'avatars'),
  groupAvatarsDir: path.join(uploadsDir, 'group-avatars'),
  filesDir: path.join(uploadsDir, 'files'),
  chunksDir: path.join(uploadsDir, 'chunks'),
  tmpDir: path.join(uploadsDir, 'tmp'),
  clientDist: path.resolve(PROJECT_ROOT, 'client', 'dist'),
  demoAssetsDir: path.join(SERVER_ROOT, 'demo-assets'),
  maxAvatarBytes: 5 * 1024 * 1024,
  maxMessageLength: 10000,
};

export function ensureDirs() {
  for (const dir of [
    config.uploadsDir,
    config.avatarsDir,
    config.groupAvatarsDir,
    config.filesDir,
    config.chunksDir,
    config.tmpDir,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
