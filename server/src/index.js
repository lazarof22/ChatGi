import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import { Server } from 'socket.io';
import { config, ensureDirs } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { User } from './models/User.js';

function localIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) out.push(item.address);
    }
  }
  return out;
}

async function main() {
  ensureDirs();
  await connectDb();
  // Al iniciar no hay sockets conectados: limpiar presencias que quedaron colgadas.
  await User.updateMany({ role: 'user', status: 'online' }, { $set: { status: 'offline', lastSeen: new Date() } });

  const app = createApp();
  let server;
  let protocol = 'http';
  if (config.useHttps) {
    if (!config.sslKey || !config.sslCert || !fs.existsSync(config.sslKey) || !fs.existsSync(config.sslCert)) {
      throw new Error('HTTPS=true requiere SSL_KEY y SSL_CERT apuntando a archivos PEM válidos.');
    }
    server = https.createServer({ key: fs.readFileSync(config.sslKey), cert: fs.readFileSync(config.sslCert) }, app);
    protocol = 'https';
  } else {
    server = http.createServer(app);
  }

  // Sin límite de tamaño para subidas grandes: desactivar timeouts de solicitud.
  server.requestTimeout = 0;
  server.timeout = 0;
  server.headersTimeout = 65000;
  server.keepAliveTimeout = 65000;

  const allowedOrigins = config.clientOrigin.split(',').map((s) => s.trim()).filter(Boolean);
  const io = new Server(server, {
    maxHttpBufferSize: 2 * 1024 * 1024,
    pingTimeout: 60000,
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
    },
  });
  initSockets(io);

  await new Promise((resolve) => server.listen(config.port, config.host, resolve));
  const ips = localIps();
  console.log(`\nChatGi servidor iniciado (${protocol})`);
  console.log(`  Local:   ${protocol}://localhost:${config.port}`);
  for (const ip of ips) console.log(`  LAN:     ${protocol}://${ip}:${config.port}`);
  console.log(`  MongoDB: ${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')}`);
  console.log(`  Subidas: ${config.uploadsDir}\n`);

  const shutdown = async (signal) => {
    console.log(`\n[${signal}] Cerrando ChatGi...`);
    io.close();
    server.close(async () => {
      await disconnectDb().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 4000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('No se pudo iniciar ChatGi:', err.message);
  if (String(err.message).includes('ECONNREFUSED')) {
    console.error('Verifica que MongoDB esté ejecutándose (servicio de Windows o "npm run db" desde la raíz).');
  }
  process.exit(1);
});
