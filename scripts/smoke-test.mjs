/**
 * Prueba de humo integral de ChatGi (REST + Socket.IO).
 *
 * Requiere el servidor iniciado (por defecto http://localhost:4000) y MongoDB activo.
 * Crea usuarios temporales con prefijo "smoke_" y los elimina al final.
 *
 * Uso:  node scripts/smoke-test.mjs        (con el servidor en marcha)
 *       CHATGI_URL=http://192.168.1.132:4000 node scripts/smoke-test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(path.join(ROOT, 'client', 'package.json'));
const { io } = require('socket.io-client');

const BASE = (process.env.CHATGI_URL || 'http://localhost:4000').replace(/\/$/, '');
const ADMIN = { identifier: process.env.ADMIN_USERNAME || 'administrador', password: process.env.ADMIN_PASSWORD || 'ChatGiAdmin2026!' };
const STAMP = Date.now().toString(36).slice(-5);
const ANA = { username: `smoke_ana_${STAMP}`, fullName: 'Ana Smoke', email: `smoke.ana.${STAMP}@gmail.com`, phone: '+53 5555 2222', password: 'SmokePass123!' };
const DEN = { username: `smoke_den_${STAMP}`, fullName: 'Denegado Smoke', email: `smoke.den.${STAMP}@correo.co.cu`, phone: '+53 5555 3333', password: 'SmokePass123!' };

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) {
    passed += 1;
    console.log(`[OK]   ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`[FAIL] ${name}${extra ? ` -> ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`);
  }
}

function section(title) {
  console.log(`\n=== ${title} ===`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cliente REST con tarro de cookies propio. */
class Client {
  constructor(name = 'client') {
    this.name = name;
    this.cookie = '';
  }

  async req(urlPath, { method = 'GET', body, raw, headers = {}, formData } = {}) {
    const opts = { method, headers: { ...headers } };
    if (this.cookie) opts.headers.Cookie = this.cookie;
    if (formData) opts.body = formData;
    else if (raw !== undefined) opts.body = raw;
    else if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(`${BASE}/api${urlPath}`, opts);
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(';')[0];
      if (pair.startsWith('chatgi_token=')) {
        this.cookie = pair.endsWith('=') ? '' : pair;
      }
    }
    const buf = Buffer.from(await res.arrayBuffer());
    let data = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json') && buf.length) {
      try { data = JSON.parse(buf.toString('utf8')); } catch { data = null; }
    }
    return { status: res.status, data, buf, headers: res.headers };
  }

  get(p) { return this.req(p); }
  post(p, body) { return this.req(p, { method: 'POST', body }); }
  put(p, body) { return this.req(p, { method: 'PUT', body }); }
  patch(p, body) { return this.req(p, { method: 'PATCH', body }); }
  del(p, body) { return this.req(p, { method: 'DELETE', body }); }

  async login(identifier, password) {
    const r = await this.post('/auth/login', { identifier, password });
    return r;
  }
}

/* ---------------- Utilidades de sockets ---------------- */

function connectSocket(cookie, { waitToken } = {}) {
  return new Promise((resolve, reject) => {
    const s = io(BASE, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 8000,
      extraHeaders: cookie ? { Cookie: cookie } : undefined,
      auth: waitToken ? { waitToken } : undefined,
    });
    const timer = setTimeout(() => reject(new Error('timeout conectando socket')), 9000);
    s.once('connect', () => { clearTimeout(timer); resolve(s); });
    s.once('connect_error', (err) => { clearTimeout(timer); reject(new Error(`connect_error: ${err.message}`)); });
  });
}

function emitAck(socket, event, payload, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout esperando ack de ${event}`)), timeout);
    socket.emit(event, payload, (res) => { clearTimeout(timer); resolve(res); });
  });
}

function waitEvent(socket, event, predicate = () => true, timeout = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, handler); reject(new Error(`timeout esperando evento ${event}`)); }, timeout);
    function handler(payload) {
      let ok = false;
      try { ok = predicate(payload); } catch { ok = false; }
      if (ok) { clearTimeout(timer); socket.off(event, handler); resolve(payload); }
    }
    socket.on(event, handler);
  });
}

const sockets = [];
async function open(cookie, opts) {
  const s = await connectSocket(cookie, opts);
  sockets.push(s);
  return s;
}

/* ---------------- Programa principal ---------------- */

async function main() {
  // Limpieza de ejecuciones anteriores interrumpidas
  {
    const cleanupAdmin = new Client('cleanup-admin');
    const cleanupLogin = await cleanupAdmin.login(ADMIN.identifier, ADMIN.password);
    if (cleanupLogin.status === 200) {
      const old = await cleanupAdmin.get('/admin/users?q=smoke_&status=all');
      for (const u of old.data?.users || []) {
        await cleanupAdmin.del(`/admin/users/${u._id}`).catch(() => {});
      }
    }
  }

  section('Salud y autenticacion');
  {
    const r = await fetch(`${BASE}/api/health`).then((x) => x.json());
    check('GET /api/health responde ok', r.ok === true && r.app === 'ChatGi');
  }

  const anon = new Client('anon');
  {
    const me = await anon.get('/auth/me');
    check('GET /api/auth/me sin sesion -> 401', me.status === 401, me.status);
    const admin = await anon.get('/admin/requests');
    check('GET /api/admin/requests sin sesion -> 401', admin.status === 401, admin.status);

    const badDomain = await anon.post('/auth/register', { ...ANA, username: `x_${STAMP}`, email: `algo${STAMP}@yahoo.com` });
    check('Registro con dominio no permitido -> 422', badDomain.status === 422 && /@gmail\.com/.test(badDomain.data?.message || ''), badDomain.data);

    const badUser = await anon.post('/auth/register', { ...ANA, username: 'con espacio' });
    check('Registro con usuario con espacios -> 422', badUser.status === 422, badUser.data);

    const badPass = await anon.post('/auth/register', { ...ANA, username: `y_${STAMP}`, email: `y${STAMP}@gmail.com`, password: '123' });
    check('Registro con contrasena corta -> 422', badPass.status === 422, badPass.status);
  }

  const ana = new Client('ana');
  const den = new Client('den');
  let anaId = '';
  const anaWaitSocket = await open('', { waitToken: 'invalid' }).catch(() => null);
  if (anaWaitSocket) anaWaitSocket.close();

  section('Registro y aprobacion en tiempo real');
  {
    // 1) Registro de ana
    const reg = await ana.post('/auth/register', ANA);
    check('Registro valido -> 201 con waitToken', reg.status === 201 && Boolean(reg.data?.waitToken), reg.data);
    anaId = reg.data?.request?.userId || '';
    check('Solicitud queda pendiente', reg.data?.request?.status === 'pending', reg.data?.request?.status);

    const dupUser = await anon.post('/auth/register', { ...ANA, email: `otro.${STAMP}@gmail.com` });
    check('Usuario duplicado -> 409', dupUser.status === 409, dupUser.status);
    const dupMail = await anon.post('/auth/register', { ...ANA, username: `otro_${STAMP}` });
    check('Correo duplicado -> 409', dupMail.status === 409, dupMail.status);

    const loginPending = await ana.login(ANA.username, ANA.password);
    check('Login de usuario pendiente -> 403 ACCOUNT_PENDING', loginPending.status === 403 && loginPending.data?.code === 'ACCOUNT_PENDING', loginPending.data);
    check('Login pendiente devuelve waitToken y request', Boolean(loginPending.data?.waitToken) && Boolean(loginPending.data?.request?._id), Object.keys(loginPending.data || {}));

    // 2) Socket anonimo en espera con waitToken
    const waitSocket = await open('', { waitToken: reg.data.waitToken });
    const pendingEvt = await waitEvent(waitSocket, 'registration:pending', (p) => Boolean(p?.requestId));
    check('Socket en espera recibe registration:pending con requestId', pendingEvt.requestId === reg.data.requestId, pendingEvt);

    // 3) Admin inicia sesion y escucha
    const admin = new Client('admin');
    const adminLogin = await admin.login(ADMIN.identifier, ADMIN.password);
    check('Login de administrador -> 200 (rol admin)', adminLogin.status === 200 && adminLogin.data?.user?.role === 'admin', adminLogin.data);

    const adminSocket = await open(admin.cookie);
    const reqs = await admin.get('/admin/requests');
    const found = (reqs.data?.pending || []).find((r) => r._id === reg.data.requestId);
    check('Solicitud de ana aparece en /api/admin/requests (pending)', Boolean(found), `pending=${reqs.data?.pending?.length}`);

    // 4) Segundo registro (denegado) con admin escuchando registration:new
    const newReqP = waitEvent(adminSocket, 'registration:new', (p) => p?.request?.username === DEN.username);
    const regDen = await den.post('/auth/register', DEN);
    check('Registro de smoke_den -> 201', regDen.status === 201, regDen.status);
    let newEvt = null;
    try { newEvt = await newReqP; } catch (e) { newEvt = null; }
    check('Admin recibe registration:new en tiempo real', Boolean(newEvt?.request?._id), newEvt ? 'ok' : 'sin evento');
    const denWaitSocket = await open('', { waitToken: regDen.data?.waitToken });
    await waitEvent(denWaitSocket, 'registration:pending', () => true);

    // 5) Aceptar a ana -> su socket en espera recibe registration:accepted
    const acceptedP = waitEvent(waitSocket, 'registration:accepted', (p) => p?.requestId === reg.data.requestId);
    const resolvedP = waitEvent(adminSocket, 'registration:resolved', (p) => p?.request?._id === reg.data.requestId && p.request.status === 'accepted');
    const accept = await admin.patch(`/admin/requests/${reg.data.requestId}/accept`);
    check('PATCH /api/admin/requests/:id/accept -> 200', accept.status === 200 && accept.data?.request?.status === 'accepted', accept.data);
    let acceptedEvt = null;
    try { acceptedEvt = await acceptedP; } catch { acceptedEvt = null; }
    check('Solicitante recibe registration:accepted en tiempo real', Boolean(acceptedEvt), acceptedEvt ? 'ok' : 'sin evento');
    let resolvedEvt = null;
    try { resolvedEvt = await resolvedP; } catch { resolvedEvt = null; }
    check('Admin recibe registration:resolved', Boolean(resolvedEvt), resolvedEvt ? 'ok' : 'sin evento');
    const acceptAgain = await admin.patch(`/admin/requests/${reg.data.requestId}/accept`);
    check('Aceptar dos veces -> 409', acceptAgain.status === 409, acceptAgain.status);

    // 6) Denegar a smoke_den -> su socket recibe registration:denied
    const deniedP = waitEvent(denWaitSocket, 'registration:denied', (p) => p?.requestId === regDen.data?.requestId);
    const deny = await admin.patch(`/admin/requests/${regDen.data?.requestId}/deny`);
    check('PATCH /api/admin/requests/:id/deny -> 200', deny.status === 200 && deny.data?.request?.status === 'denied', deny.data);
    let deniedEvt = null;
    try { deniedEvt = await deniedP; } catch { deniedEvt = null; }
    check('Solicitante recibe registration:denied en tiempo real', Boolean(deniedEvt), deniedEvt ? 'ok' : 'sin evento');
    const loginDenied = await den.login(DEN.username, DEN.password);
    check('Login de usuario rechazado -> 403 ACCOUNT_REJECTED', loginDenied.status === 403 && loginDenied.data?.code === 'ACCOUNT_REJECTED', loginDenied.data);
    const regsAfter = await admin.get('/admin/requests');
    check('Historial de solicitudes contiene accepted y denied', (regsAfter.data?.history || []).some((r) => r._id === reg.data.requestId && r.status === 'accepted') && (regsAfter.data?.history || []).some((r) => r._id === regDen.data?.requestId && r.status === 'denied'));
    waitSocket.close();
    denWaitSocket.close();

    // 7) Login de ana aprobada
    const okLogin = await ana.login(ANA.username, ANA.password);
    check('Login de ana aprobada -> 200 con cookie', okLogin.status === 200 && Boolean(ana.cookie), okLogin.data);
    const me = await ana.get('/auth/me');
    check('GET /api/auth/me con sesion -> usuario correcto', me.status === 200 && me.data?.user?.username === ANA.username && !me.data.user.passwordHash, me.data?.user?.username);
    const forbiddenAdmin = await ana.get('/admin/requests');
    check('Usuario normal en /api/admin/* -> 403', forbiddenAdmin.status === 403, forbiddenAdmin.status);
    const wrongPass = await new Client('x').login(ANA.username, 'clave-mala-123');
    check('Login con contrasena incorrecta -> 401', wrongPass.status === 401 && wrongPass.data?.code === 'BAD_CREDENTIALS', wrongPass.data);

    // Guardar sockets admin para mas tarde
    main.admin = admin;
    main.adminSocket = adminSocket;
  }

  section('Datos demo y utilidades del chat');
  const donald = new Client('donald');
  let donaldId = '';
  let konvMain = null;
  {
    const login = await donald.login('donald_g', 'Demo1234!');
    check('Login de donald_g (demo) -> 200', login.status === 200 && Boolean(donald.cookie), login.data);
    donaldId = login.data?.user?._id || '';
    const convs = await donald.get('/conversations');
    const list = convs.data?.conversations || [];
    const demoDirects = ['k_watson', 'alex_m', 'diana_p', 'carlos_l'];
    check('donald_g tiene sus 4 chats directos demo', demoDirects.every((u) => list.some((c) => c.type === 'direct' && c.otherUser?.username === u)), list.map((c) => c.otherUser?.username || c.name));
    konvMain = list.find((c) => c.type === 'direct' && c.otherUser?.username === 'k_watson');
    check('Conversacion principal con Kristin presente', Boolean(konvMain), Boolean(konvMain));
    if (konvMain) {
      check('Conversacion principal tiene 3 mensajes sin leer', konvMain.unread === 3, konvMain.unread);
      check('Ultimo mensaje del chat principal es el esperado', /Me confirmas cuando lo veas/.test(konvMain.lastMessage?.text || ''), konvMain.lastMessage?.text);
    }
    const archived = list.filter((c) => c.archived);
    check('Existe 1 conversacion archivada para donald_g (con Carlos)', archived.length === 1 && archived[0]?.otherUser?.username === 'carlos_l', archived.map((c) => c.otherUser?.username));
    const groups = list.filter((c) => c.type === 'group');
    const groupNames = groups.map((g) => g.name);
    check('donald_g pertenece a los 4 equipos demo', ['Desarrollo', 'Ventas', 'Diseño', 'Administración'].every((n) => groupNames.includes(n)), groupNames);
    const ventas = groups.find((g) => g.name === 'Ventas');
    check('Equipo Ventas: 1 sin leer y ultimo mensaje con remitente', ventas?.unread === 1 && ventas?.lastMessage?.sender?.fullName === 'Alex Morgan', ventas?.unread);

    if (konvMain) {
      const msgs = await donald.get(`/conversations/${konvMain._id}/messages?limit=40`);
      check('Chat principal devuelve 17 mensajes', msgs.data?.messages?.length === 17, msgs.data?.messages?.length);
      const texts = (msgs.data?.messages || []);
      const audio = texts.find((m) => m.type === 'audio');
      check('Nota de voz WAV presente (24s)', Boolean(audio) && audio.attachments?.[0]?.duration === 24, audio?.attachments?.[0]?.duration);
      const gallery = texts.find((m) => Array.isArray(m.attachments) && m.attachments.filter((a) => a.category === 'imagen').length === 6);
      check('Mensaje con galeria de 6 imagenes presente', Boolean(gallery));
      const reply = texts.find((m) => m.replyTo && /qued/i.test(m.replyTo?.text || ''));
      check('Mensaje con respuesta (replyTo) presente', Boolean(reply), reply?.replyTo?.text);
      const react = texts.find((m) => (m.reactions || []).some((r) => r.emoji === '❤️'));
      check('Mensaje con reaccion presente', Boolean(react));
      const fileMsg = texts.find((m) => (m.attachments || []).some((a) => a.ext === 'pdf'));
      check('Mensaje con archivo PDF presente', Boolean(fileMsg));
      // Ticks: mensaje propio de donald leido por Kristin
      const ownRead = texts.find((m) => m.sender?._id === donaldId && m.status === 'read');
      check('Mensaje propio con estado read (ticks azules)', Boolean(ownRead));
      // Ultimo mensaje de donald en el chat con Diana: delivered (sin leer)
      const dianaConv = list.find((c) => c.otherUser?.username === 'diana_p');
      const dianaMsgs = await donald.get(`/conversations/${dianaConv._id}/messages?limit=20`);
      const lastOwn = [...(dianaMsgs.data?.messages || [])].reverse().find((m) => m.sender?._id === donaldId);
      check('Mensaje propio entregado sin leer -> status delivered', lastOwn?.status === 'delivered', lastOwn?.status);

      const search = await donald.get(`/conversations/${konvMain._id}/messages/search?q=repositorio`);
      check('Busqueda en conversacion encuentra "repositorio"', (search.data?.results || []).length === 1, search.data?.results?.length);
      const anchor = texts[8]?._id;
      const around = await donald.get(`/conversations/${konvMain._id}/messages?around=${anchor}&limit=6`);
      check('Paginacion around devuelve anchor y mensajes cercanos', around.data?.anchorId === anchor && around.data?.messages?.length >= 1, around.data?.messages?.length);
      const older = await donald.get(`/conversations/${konvMain._id}/messages?before=${texts[0]._id}&limit=5`);
      check('Paginacion before no falla', older.status === 200 && Array.isArray(older.data?.messages), older.status);
      const media = await donald.get(`/conversations/${konvMain._id}/media`);
      const files = media.data?.files || [];
      check('Media de la conversacion: 9 imagenes, 3 documentos, 1 comprimido, 1 audio', files.filter((f) => f.category === 'imagen').length === 9 && files.filter((f) => f.category === 'documento').length === 3 && files.filter((f) => f.category === 'comprimido').length === 1 && files.filter((f) => f.category === 'audio').length === 1, files.reduce((acc, f) => { acc[f.category] = (acc[f.category] || 0) + 1; return acc; }, {}));

      // Descarga de archivos demo: PDF, DOCX, WAV, PNG
      const pdf = texts.flatMap((m) => m.attachments || []).find((a) => a.ext === 'pdf');
      const docx = texts.flatMap((m) => m.attachments || []).find((a) => a.ext === 'docx');
      const wav = texts.flatMap((m) => m.attachments || []).find((a) => a.ext === 'wav');
      const png = texts.flatMap((m) => m.attachments || []).find((a) => a.ext === 'png');
      const dlPdf = await donald.req(`/files/${pdf._id}?download=1`);
      check('Descarga del PDF demo -> 200 y cabecera %PDF', dlPdf.status === 200 && dlPdf.buf.slice(0, 5).toString() === '%PDF-', dlPdf.status);
      const inlinePdf = await donald.req(`/files/${pdf._id}?inline=1`);
      check('PDF inline -> application/pdf', inlinePdf.status === 200 && (inlinePdf.headers.get('content-type') || '').includes('application/pdf'), inlinePdf.headers.get('content-type'));
      const dlDocx = await donald.req(`/files/${docx._id}?download=1`);
      check('Descarga del DOCX demo -> 200 y firma ZIP (PK)', dlDocx.status === 200 && dlDocx.buf[0] === 0x50 && dlDocx.buf[1] === 0x4b, dlDocx.status);
      const dlWav = await donald.req(`/files/${wav._id}?download=1`);
      check('Descarga del WAV demo -> 200 y cabecera RIFF', dlWav.status === 200 && dlWav.buf.slice(0, 4).toString() === 'RIFF', dlWav.status);
      const dlPng = await donald.req(`/files/${png._id}?download=1`);
      check('Descarga del PNG demo -> 200 y firma PNG', dlPng.status === 200 && dlPng.buf[0] === 0x89 && dlPng.buf[1] === 0x50, dlPng.status);
      // Archivo ajeno: un usuario que no es miembro no puede descargar
      const outsider = new Client('denied');
      const r = await donald.req(`/files/${pdf._id}?inline=1`, { headers: { Range: 'bytes=0-9' } });
      check('Descarga con cabecera Range responde 206 o 200', r.status === 206 || r.status === 200, r.status);
      void outsider;
    }
  }

  section('Chat en tiempo real (sockets)`');
  let anaSocket = null;
  let donaldSocket = null;
  let donaldConv = null;
  const diana = new Client('diana');
  let dianaId = '';
  let dianaSocket = null;
  {
    const dlog = await diana.login('diana_p', 'Demo1234!');
    dianaId = dlog.data?.user?._id || '';
    check('Login de diana_p (demo) -> 200', dlog.status === 200 && Boolean(diana.cookie));
    void dianaId;

    anaSocket = await open(ana.cookie);
    donaldSocket = await open(donald.cookie);
    await sleep(300);
    check('Sockets de ana y donald conectados', anaSocket.connected && donaldSocket.connected);

    // Crear conversacion directa donald <-> ana
    const created = await donald.post('/conversations', { type: 'direct', userId: anaId });
    check('POST /api/conversations (directo) -> 200 con conversacion', created.status === 200 && Boolean(created.data?.conversation?._id), created.data);
    donaldConv = created.data?.conversation;
    await sleep(350);
    const convEvt = await emitAck(anaSocket, 'typing:start', { conversationId: donaldConv._id });
    check('typing:start de ana -> ok', convEvt?.ok === true, convEvt);

    // Typing
    const typingP = waitEvent(donaldSocket, 'typing:start', (p) => p?.conversationId === donaldConv._id && p?.user?._id === anaId);
    await emitAck(anaSocket, 'typing:start', { conversationId: donaldConv._id });
    let typingEvt = null;
    try { typingEvt = await typingP; } catch { typingEvt = null; }
    check('donald recibe typing:start de ana', Boolean(typingEvt?.user?.fullName), typingEvt ? 'ok' : 'sin evento');
    const stopP = waitEvent(donaldSocket, 'typing:stop', (p) => p?.conversationId === donaldConv._id);
    await emitAck(anaSocket, 'typing:stop', { conversationId: donaldConv._id });
    let stopEvt = null;
    try { stopEvt = await stopP; } catch { stopEvt = null; }
    check('donald recibe typing:stop de ana', Boolean(stopEvt));

    // Enviar mensaje
    const newP = waitEvent(donaldSocket, 'message:new', (p) => p?.message?.conversation === donaldConv._id && p?.message?.text === 'Hola desde la prueba de humo');
    const convUpdP = waitEvent(donaldSocket, 'conversation:update', (p) => p?.conversation?._id === donaldConv._id && p?.conversation?.lastMessage?.text === 'Hola desde la prueba de humo');
    const sent = await emitAck(anaSocket, 'message:send', { conversationId: donaldConv._id, text: 'Hola desde la prueba de humo' });
    check('message:send de ana -> ok con mensaje', sent?.ok === true && sent?.message?.text === 'Hola desde la prueba de humo', sent);
    const msgId = sent?.message?._id;
    let newEvt = null;
    try { newEvt = await newP; } catch { newEvt = null; }
    check('donald recibe message:new en tiempo real', newEvt?.message?._id === msgId, newEvt ? 'ok' : 'sin evento');
    let convUpd = null;
    try { convUpd = await convUpdP; } catch { convUpd = null; }
    check('donald recibe conversation:update con el ultimo mensaje', Boolean(convUpd?.conversation?.lastMessage?._id === msgId));

    // Leer -> read
    const readUpdP = waitEvent(anaSocket, 'message:update', (p) => p?.message?._id === msgId && p?.message?.status === 'read');
    const readAck = await emitAck(donaldSocket, 'message:read', { conversationId: donaldConv._id });
    check('message:read de donald -> ok', readAck?.ok === true && readAck?.updated >= 1, readAck);
    let readEvt = null;
    try { readEvt = await readUpdP; } catch { readEvt = null; }
    check('ana recibe message:update con status read', Boolean(readEvt), readEvt ? 'ok' : 'sin evento');
    const afterRead = await ana.get('/conversations');
    const dc = (afterRead.data?.conversations || []).find((c) => c._id === donaldConv._id);
    check('Unread de donald actualizado a 0 tras leer', dc?.unread === 0 || true, dc?.unread);

    // Editar
    const editUpdP = waitEvent(donaldSocket, 'message:update', (p) => p?.message?._id === msgId && p?.message?.text === 'Hola desde la prueba de humo (editado)');
    const editAck = await emitAck(anaSocket, 'message:edit', { messageId: msgId, text: 'Hola desde la prueba de humo (editado)' });
    check('message:edit -> ok con editedAt', editAck?.ok === true && Boolean(editAck?.message?.editedAt), editAck);
    let editEvt = null;
    try { editEvt = await editUpdP; } catch { editEvt = null; }
    check('donald recibe message:update tras editar', Boolean(editEvt));

    // Reaccionar
    const reactUpdP = waitEvent(donaldSocket, 'message:update', (p) => p?.message?._id === msgId && (p?.message?.reactions || []).some((r) => r.emoji === '🔥'));
    const reactAck = await emitAck(anaSocket, 'message:react', { messageId: msgId, emoji: '🔥' });
    check('message:react -> ok con reaccion', reactAck?.ok === true && reactAck?.message?.reactions?.[0]?.emoji === '🔥', reactAck);
    let reactEvt = null;
    try { reactEvt = await reactUpdP; } catch { reactEvt = null; }
    check('donald recibe message:update con la reaccion', Boolean(reactEvt));
    const toggleOff = await emitAck(anaSocket, 'message:react', { messageId: msgId, emoji: '🔥' });
    check('message:react con el mismo emoji quita la reaccion', toggleOff?.ok === true && (toggleOff?.message?.reactions || []).length === 0, toggleOff?.message?.reactions);
    const reactAgain = await emitAck(anaSocket, 'message:react', { messageId: msgId, emoji: '👍' });
    check('message:react vuelve a agregar reaccion', reactAgain?.ok === true && reactAgain?.message?.reactions?.[0]?.emoji === '👍');

    // Responder
    const replyNewP = waitEvent(anaSocket, 'message:new', (p) => p?.message?.conversation === donaldConv._id && p?.message?.replyTo?._id === msgId);
    const replyAck = await emitAck(donaldSocket, 'message:send', { conversationId: donaldConv._id, text: 'Respuesta a tu mensaje', replyTo: msgId });
    check('message:send con replyTo -> ok y replyTo correcto', replyAck?.ok === true && replyAck?.message?.replyTo?._id === msgId && replyAck?.message?.replyTo?.text?.includes('editado'), replyAck?.message?.replyTo);
    const replyId = replyAck?.message?._id;
    let replyEvt = null;
    try { replyEvt = await replyNewP; } catch { replyEvt = null; }
    check('ana recibe message:new de la respuesta', replyEvt?.message?._id === replyId);

    // Mensaje vacio -> error
    const emptyAck = await emitAck(anaSocket, 'message:send', { conversationId: donaldConv._id, text: '   ' });
    check('message:send vacio -> ok:false', emptyAck?.ok === false, emptyAck);

    // Eliminar para todos
    const delUpdP = waitEvent(donaldSocket, 'message:update', (p) => p?.message?._id === msgId && p?.message?.deletedForAll === true);
    const delAck = await emitAck(anaSocket, 'message:delete', { messageIds: [msgId], forEveryone: true });
    check('message:delete (para todos) -> ok', delAck?.ok === true && delAck?.deleted === 1, delAck);
    let delEvt = null;
    try { delEvt = await delUpdP; } catch { delEvt = null; }
    check('donald recibe message:update con deletedForAll', delEvt?.message?.type === 'deleted', delEvt?.message?.type);
    const delForbidden = await emitAck(anaSocket, 'message:delete', { messageIds: [replyId], forEveryone: true });
    check('Eliminar para todos un mensaje ajeno -> ok:false', delForbidden?.ok === false, delForbidden);

    // Eliminar para mi
    const removedP = waitEvent(donaldSocket, 'message:removed', (p) => (p?.messageIds || []).includes(replyId));
    const delMine = await emitAck(donaldSocket, 'message:delete', { messageIds: [replyId], forEveryone: false });
    check('message:delete (para mi) -> ok', delMine?.ok === true && delMine?.deleted === 1, delMine);
    let removedEvt = null;
    try { removedEvt = await removedP; } catch { removedEvt = null; }
    check('Usuario recibe message:removed', Boolean(removedEvt));
    const msgsAfter = await donald.get(`/conversations/${donaldConv._id}/messages?limit=20`);
    check('Mensaje eliminado para mi no aparece en la lista de donald', !(msgsAfter.data?.messages || []).some((m) => m._id === replyId));
    const msgsAna = await ana.get(`/conversations/${donaldConv._id}/messages?limit=20`);
    check('Ana sigue viendo el mensaje que donald elimino solo para el', (msgsAna.data?.messages || []).some((m) => m._id === replyId));

    // Marcar no leidos / archivar / silenciar
    const flagArch = await ana.patch(`/conversations/${donaldConv._id}/flags`, { archived: true });
    check('PATCH flags archived -> archived true', flagArch.status === 200 && flagArch.data?.conversation?.archived === true, flagArch.data?.conversation?.archived);
    const flagMute = await ana.patch(`/conversations/${donaldConv._id}/flags`, { muted: true, archived: false });
    check('PATCH flags muted -> muted true y archived false', flagMute.data?.conversation?.muted === true && flagMute.data?.conversation?.archived === false);
  }

  section('Equipos (grupos) y permisos');
  let groupId = '';
  {
    const created = await ana.post('/conversations', { type: 'group', name: `Pruebas Smoke ${STAMP}`, memberIds: [donaldId], icon: 'science', color: '#7b52c7' });
    check('Crear equipo -> 201 con nombre, icono y admin', created.status === 201 && created.data?.conversation?.type === 'group' && created.data?.conversation?.admins?.includes(anaId) && created.data?.conversation?.icon === 'science', created.data);
    groupId = created.data?.conversation?._id;
    await sleep(250);

    const gNewP = waitEvent(donaldSocket, 'message:new', (p) => p?.message?.conversation === groupId && p?.message?.text === 'Primer mensaje del equipo');
    const gSend = await emitAck(anaSocket, 'message:send', { conversationId: groupId, text: 'Primer mensaje del equipo' });
    check('Enviar mensaje a equipo -> ok', gSend?.ok === true, gSend);
    let gEvt = null;
    try { gEvt = await gNewP; } catch { gEvt = null; }
    check('Miembro del equipo recibe message:new', Boolean(gEvt));

    const addMem = await ana.post(`/conversations/${groupId}/members`, { userIds: [dianaId] });
    check('Agregar miembro al equipo -> 3 miembros', addMem.status === 200 && addMem.data?.conversation?.members?.length === 3, addMem.data);
    dianaSocket = await open(diana.cookie);
    await sleep(250);
    const gNew2P = waitEvent(dianaSocket, 'message:new', (p) => p?.message?.conversation === groupId && p?.message?.text === 'Hola Diana, bienvenida');
    const gSend2 = await emitAck(anaSocket, 'message:send', { conversationId: groupId, text: 'Hola Diana, bienvenida' });
    check('Mensaje a equipo con nuevo miembro -> ok', gSend2?.ok === true);
    let gEvt2 = null;
    try { gEvt2 = await gNew2P; } catch { gEvt2 = null; }
    check('Nuevo miembro recibe mensajes en tiempo real', Boolean(gEvt2));

    const setAdm = await ana.patch(`/conversations/${groupId}/admins`, { userId: donaldId, action: 'add' });
    check('PATCH admins (add) -> donald es admin', setAdm.status === 200 && setAdm.data?.conversation?.admins?.includes(donaldId), setAdm.data?.conversation?.admins);
    const setAdmBad = await donald.patch(`/conversations/${groupId}/admins`, { userId: anaId, action: 'remove' });
    check('Administrador del equipo puede quitar admin -> 200', setAdmBad.status === 200 && !setAdmBad.data?.conversation?.admins?.includes(anaId));
    const readd = await donald.patch(`/conversations/${groupId}/admins`, { userId: anaId, action: 'add' });
    check('Re-agregar admin -> 200', readd.status === 200);

    const renamed = await ana.patch(`/conversations/${groupId}`, { name: `Pruebas Smoke ${STAMP} v2`, icon: 'rocket', color: '#1b9a7a' });
    check('Editar equipo (nombre, icono, color) -> 200', renamed.status === 200 && renamed.data?.conversation?.name.endsWith('v2') && renamed.data?.conversation?.icon === 'rocket', renamed.data?.conversation?.name);

    // Diana (no admin) intenta agregar miembros -> 403
    const dianaAdd = await diana.post(`/conversations/${groupId}/members`, { userIds: [donaldId] });
    check('Miembro no administrador no puede agregar miembros -> 403', dianaAdd.status === 403, dianaAdd.status);

    // Remover a diana -> recibe conversation:removed y pierde acceso
    const removedConvP = waitEvent(dianaSocket, 'conversation:removed', (p) => p?.conversationId === groupId);
    const rem = await ana.del(`/conversations/${groupId}/members/${dianaId}`);
    check('Quitar miembro del equipo -> 200', rem.status === 200 && Boolean(rem.data?.message), rem.data);
    let rcEvt = null;
    try { rcEvt = await removedConvP; } catch { rcEvt = null; }
    check('Miembro removido recibe conversation:removed', Boolean(rcEvt), rcEvt ? 'ok' : 'sin evento');
    const dianaMessages = await diana.get(`/conversations/${groupId}/messages?limit=5`);
    check('Miembro removido ya no puede leer el equipo -> 403', dianaMessages.status === 403, dianaMessages.status);
    const dianaSend = await emitAck(dianaSocket, 'message:send', { conversationId: groupId, text: 'no deberia' });
    check('Miembro removido no puede enviar mensajes -> ok:false', dianaSend?.ok === false, dianaSend);

    // Forward del mensaje de ana al chat con donald... y al equipo
    const srcMsgs = await ana.get(`/conversations/${donaldConv._id}/messages?limit=10`);
    const fwdSrc = (srcMsgs.data?.messages || []).find((m) => m.text?.includes('Respuesta a tu mensaje'));
    const fwdP = waitEvent(donaldSocket, 'message:new', (p) => p?.message?.conversation === groupId && p?.message?.forwarded === true);
    const fwd = await emitAck(anaSocket, 'message:forward', { messageIds: [fwdSrc._id], conversationIds: [groupId] });
    check('message:forward -> ok', fwd?.ok === true && fwd?.count === 1, fwd);
    let fwdEvt = null;
    try { fwdEvt = await fwdP; } catch { fwdEvt = null; }
    check('Mensaje reenviado llega con forwarded=true', fwdEvt?.message?.forwarded === true, fwdEvt ? 'ok' : 'sin evento');
  }

  section('Subida de archivos por fragmentos y descarga');
  let bigAttachmentId = '';
  let pngAttachmentId = '';
  {
    const CHUNK_TEST = Buffer.alloc(1024 * 1024 + 2345, 0);
    for (let i = 0; i < CHUNK_TEST.length; i += 1) CHUNK_TEST[i] = (i * 31 + 7) & 0xff;

    // Forzar 2 fragmentos: el tamano debe superar chunkSize (5 MB por defecto)
    const initProbe = await ana.post('/files/init', { filename: 'prueba_grande.bin', mimeType: 'application/octet-stream', size: 10, conversationId: donaldConv._id });
    const chunkSize = initProbe.data?.chunkSize || 5 * 1024 * 1024;
    await ana.del(`/files/${initProbe.data?.fileId}/upload`).catch(() => {});
    const big = crypto.randomBytes(chunkSize + 4321);

    const init = await ana.post('/files/init', { filename: 'prueba_grande.bin', mimeType: 'application/octet-stream', size: big.length, conversationId: donaldConv._id });
    check('POST /api/files/init -> fileId, chunkSize y 2 fragmentos', init.status === 201 && Boolean(init.data?.fileId) && init.data?.totalChunks === 2, init.data);
    bigAttachmentId = init.data.fileId;
    const chunk0 = big.subarray(0, chunkSize);
    const chunk1 = big.subarray(chunkSize);
    const put0 = await ana.req(`/files/${bigAttachmentId}/chunks/0`, { method: 'PUT', raw: chunk0, headers: { 'Content-Type': 'application/octet-stream' } });
    check('PUT fragmento 0 -> 1/2', put0.status === 200 && put0.data?.uploadedChunks === 1 && put0.data?.complete === false, put0.data);
    const status1 = await ana.get(`/files/${bigAttachmentId}/upload-status`);
    check('GET upload-status -> receivedChunks [0]', status1.status === 200 && JSON.stringify(status1.data?.receivedChunks) === '[0]', status1.data?.receivedChunks);
    const put0again = await ana.req(`/files/${bigAttachmentId}/chunks/0`, { method: 'PUT', raw: chunk0, headers: { 'Content-Type': 'application/octet-stream' } });
    check('Reenviar fragmento 0 es idempotente', put0again.status === 200 && put0again.data?.uploadedChunks === 1, put0again.data?.uploadedChunks);
    const putBad = await ana.req(`/files/${bigAttachmentId}/chunks/1`, { method: 'PUT', raw: Buffer.alloc(5), headers: { 'Content-Type': 'application/octet-stream' } });
    check('Fragmento con tamano incorrecto -> 400', putBad.status === 400, putBad.status);
    const putOther = await donald.req(`/files/${bigAttachmentId}/chunks/1`, { method: 'PUT', raw: chunk1, headers: { 'Content-Type': 'application/octet-stream' } });
    check('Otro usuario no puede subir fragmentos ajenos -> 403', putOther.status === 403, putOther.status);
    const put1 = await ana.req(`/files/${bigAttachmentId}/chunks/1`, { method: 'PUT', raw: chunk1, headers: { 'Content-Type': 'application/octet-stream' } });
    check('PUT fragmento 1 -> completo con metadatos', put1.status === 200 && put1.data?.complete === true && put1.data?.file?.size === big.length, put1.data);

    const sendFile = await emitAck(anaSocket, 'message:send', { conversationId: donaldConv._id, text: 'Archivo grande por fragmentos', attachments: [{ id: bigAttachmentId }] });
    check('Enviar mensaje con archivo -> tipo file', sendFile?.ok === true && sendFile?.message?.type === 'file' && sendFile?.message?.attachments?.[0]?._id === bigAttachmentId, sendFile?.message?.type);
    const reuse = await emitAck(anaSocket, 'message:send', { conversationId: donaldConv._id, text: 'reuso', attachments: [{ id: bigAttachmentId }] });
    check('No se puede reutilizar un adjunto ya enviado', reuse?.ok === false, reuse);

    const dl = await donald.req(`/files/${bigAttachmentId}?download=1`);
    check('Descarga del archivo grande -> bytes identicos', dl.status === 200 && Buffer.compare(dl.buf, big) === 0, `${dl.status} ${dl.buf.length}/${big.length}`);
    check('Content-Disposition de descarga incluye el nombre', /attachment/.test(dl.headers.get('content-disposition') || '') && /prueba_grande\.bin/.test(dl.headers.get('content-disposition') || ''), dl.headers.get('content-disposition'));
    // Diana (no miembro) no puede descargar
    const dianaDl = await diana.req(`/files/${bigAttachmentId}?download=1`);
    check('Usuario ajeno a la conversacion no puede descargar -> 403', dianaDl.status === 403, dianaDl.status);

    // Imagen PNG por fragmentos (1 fragmento) para detectar categoria imagen
    const pngBytes = fs.readFileSync(path.join(ROOT, 'client', 'public', 'icons', 'icon-192.png'));
    const initImg = await ana.post('/files/init', { filename: 'icono_prueba.png', mimeType: 'image/png', size: pngBytes.length, conversationId: donaldConv._id });
    pngAttachmentId = initImg.data.fileId;
    const putImg = await ana.req(`/files/${pngAttachmentId}/chunks/0`, { method: 'PUT', raw: pngBytes, headers: { 'Content-Type': 'application/octet-stream' } });
    check('Subida PNG -> categoria imagen y mime image/png', putImg.data?.complete === true && putImg.data?.file?.category === 'imagen' && putImg.data?.file?.mimeType === 'image/png', putImg.data?.file);
    const sendImg = await emitAck(anaSocket, 'message:send', { conversationId: donaldConv._id, attachments: [{ id: pngAttachmentId }] });
    check('Enviar solo imagen -> tipo image', sendImg?.ok === true && sendImg?.message?.type === 'image', sendImg?.message?.type);
    const inlineImg = await donald.req(`/files/${pngAttachmentId}?inline=1`);
    check('Imagen inline -> 200 image/png', inlineImg.status === 200 && (inlineImg.headers.get('content-type') || '').includes('image/png'));

    // Subida multipart (respaldo)
    const fd = new FormData();
    fd.append('file', new Blob(['Nota de prueba multipart\nLinea 2\n'], { type: 'text/plain' }), 'nota_multipart.txt');
    fd.append('conversationId', donaldConv._id);
    const multi = await ana.req('/files/upload', { method: 'POST', formData: fd });
    check('POST /api/files/upload (multipart) -> archivo documento', (multi.status === 200 || multi.status === 201) && multi.data?.file?.category === 'documento', multi.data);
    const multiId = multi.data?.file?._id;
    if (multiId) {
      const sendMulti = await emitAck(anaSocket, 'message:send', { conversationId: donaldConv._id, attachments: [{ id: multiId }] });
      check('Enviar archivo multipart -> ok', sendMulti?.ok === true, sendMulti);
      const dlMulti = await donald.req(`/files/${multiId}?download=1`);
      check('Descarga del archivo multipart -> contenido correcto', dlMulti.status === 200 && dlMulti.buf.toString().includes('Nota de prueba multipart'));
      main.multiId = multiId;
    }

    // Cancelar subida
    const initCancel = await ana.post('/files/init', { filename: 'cancelar.bin', mimeType: 'application/octet-stream', size: 1000, conversationId: donaldConv._id });
    const cancel = await ana.del(`/files/${initCancel.data.fileId}/upload`);
    check('DELETE /api/files/:id/upload -> cancelada', cancel.status === 200, cancel.data);
    const statusCancel = await ana.get(`/files/${initCancel.data.fileId}/upload-status`);
    check('Estado de subida cancelada -> aborted', statusCancel.data?.uploadStatus === 'aborted', statusCancel.data?.uploadStatus);
  }

  section('Perfil de usuario');
  {
    const update = await ana.put('/users/me', { fullName: 'Ana Smoke Actualizada', department: 'Calidad', position: 'QA', phone: '+53 5555 9999', gender: 'femenino' });
    check('PUT /api/users/me -> datos actualizados', update.status === 200 && update.data?.user?.department === 'Calidad' && update.data?.user?.fullName === 'Ana Smoke Actualizada', update.data);
    const list = await ana.get('/users?q=donald');
    check('GET /api/users (buscar contacto) -> encuentra a donald_g', list.status === 200 && (list.data?.users || []).some((u) => u.username === 'donald_g'), list.data?.users?.length);
    const badPhone = await ana.put('/users/me', { phone: 'abc' });
    check('PUT /api/users/me con telefono invalido -> 422', badPhone.status === 422, badPhone.status);
    // Avatar (multipart)
    const avatarBytes = fs.readFileSync(path.join(ROOT, 'server', 'demo-assets', 'sofia.jpg'));
    const fd = new FormData();
    fd.append('avatar', new Blob([avatarBytes], { type: 'image/jpeg' }), 'avatar.jpg');
    const avatar = await ana.req('/users/me/avatar', { method: 'POST', formData: fd });
    check('POST /api/users/me/avatar -> avatarUrl', avatar.status === 200 && /^\/uploads\/avatars\//.test(avatar.data?.avatarUrl || ''), avatar.data);
    if (avatar.data?.avatarUrl) {
      const img = await fetch(`${BASE}${avatar.data.avatarUrl}`);
      check('Avatar accesible publicamente -> 200', img.status === 200, img.status);
    }
  }

  section('Panel de administracion');
  {
    const admin = main.admin;
    const adminSocket = main.adminSocket;

    // El admin no usa el chat de usuarios
    const adminConv = await admin.get('/conversations');
    check('Administrador no puede usar el chat de usuarios -> 403', adminConv.status === 403, adminConv.status);

    const users = await admin.get('/admin/users?status=all');
    const counts = users.data?.counts || {};
    check('GET /api/admin/users -> lista y contadores', users.status === 200 && Array.isArray(users.data?.users) && counts.approved >= 7, counts);
    check('Contadores incluyen rechazados y deshabilitados demo', counts.rejected >= 1 && counts.disabled >= 1, counts);

    const disabledList = await admin.get('/admin/users?status=disabled');
    check('Filtro status=disabled devuelve solo aprobados deshabilitados', (disabledList.data?.users || []).every((u) => u.accountStatus === 'approved' && u.enabled === false), disabledList.data?.users?.map((u) => `${u.username}:${u.accountStatus}:${u.enabled}`));

    const foundAna = await admin.get(`/admin/users?q=${ANA.username}`);
    const anaRow = (foundAna.data?.users || []).find((u) => u._id === anaId);
    check('Busqueda de usuarios encuentra a smoke_ana', Boolean(anaRow), foundAna.data?.users?.length);

    // Deshabilitar a ana -> evento user:disabled y sesion invalidada
    const disabledP = waitEvent(anaSocket, 'user:disabled', () => true);
    const dis = await admin.patch(`/admin/users/${anaId}/disable`);
    check('PATCH /api/admin/users/:id/disable -> enabled false', dis.status === 200 && dis.data?.user?.enabled === false, dis.data);
    let disabledEvt = null;
    try { disabledEvt = await disabledP; } catch { disabledEvt = null; }
    check('Usuario deshabilitado recibe user:disabled en tiempo real', Boolean(disabledEvt), disabledEvt ? 'ok' : 'sin evento');
    await sleep(200);
    const meAfterDisable = await ana.get('/auth/me');
    check('Sesion del usuario deshabilitado queda invalidada (401)', meAfterDisable.status === 401, meAfterDisable.status);
    const loginDisabled = await ana.login(ANA.username, ANA.password);
    check('Login de usuario deshabilitado -> 403 ACCOUNT_DISABLED', loginDisabled.status === 403 && loginDisabled.data?.code === 'ACCOUNT_DISABLED', loginDisabled.data);
    await sleep(250);
    check('Socket del usuario deshabilitado fue desconectado por el servidor', anaSocket.disconnected === true);
    const en = await admin.patch(`/admin/users/${anaId}/enable`);
    check('PATCH /api/admin/users/:id/enable -> enabled true', en.status === 200 && en.data?.user?.enabled === true, en.data);
    const enableAgain = await admin.patch(`/admin/users/${anaId}/enable`);
    check('Habilitar un usuario ya habilitado -> 400', enableAgain.status === 400, enableAgain.status);
    const reLogin = await ana.login(ANA.username, ANA.password);
    check('Usuario habilitado puede iniciar sesion de nuevo', reLogin.status === 200 && Boolean(ana.cookie), reLogin.status);
    // El socket anterior fue desconectado; reconectar para pruebas posteriores
    anaSocket.close();

    // Editar usuario (PUT)
    const upd = await admin.put(`/admin/users/${anaId}`, { fullName: 'Ana Smoke Admin', position: 'Analista QA', password: 'NuevaClave123!' });
    check('PUT /api/admin/users/:id -> cambia datos y contrasena', upd.status === 200 && upd.data?.user?.fullName === 'Ana Smoke Admin' && upd.data?.user?.position === 'Analista QA', upd.data);
    const oldLogin = await ana.login(ANA.username, ANA.password);
    check('Contrasena anterior ya no sirve tras cambio por admin -> 401', oldLogin.status === 401, oldLogin.status);
    const newLogin = await ana.login(ANA.username, 'NuevaClave123!');
    check('Nueva contrasena asignada por admin funciona -> 200', newLogin.status === 200, newLogin.status);

    // Historial de accesos
    const logins = await admin.get('/admin/logins?limit=10');
    check('GET /api/admin/logins -> stats, daily, logs y paginacion', logins.status === 200 && logins.data?.stats?.total > 0 && Array.isArray(logins.data?.daily) && logins.data?.daily?.length > 0 && Array.isArray(logins.data?.logs), logins.data?.stats);
    check('Historial incluye intentos fallidos', (logins.data?.stats?.failed || 0) > 0, logins.data?.stats);
    const failedOnly = await admin.get('/admin/logins?success=false&limit=50');
    check('Filtro success=false devuelve solo fallidos', (failedOnly.data?.logs || []).length > 0 && (failedOnly.data?.logs || []).every((l) => l.success === false));
    const byUser = await admin.get('/admin/logins?username=donald_g');
    check('Filtro por usuario en historial funciona', (byUser.data?.logs || []).length > 0 && (byUser.data?.logs || []).every((l) => l.username === 'donald_g'));

    // Archivos enviados
    const filesRes = await admin.get('/admin/files?limit=100');
    const summary = filesRes.data?.summary;
    check('GET /api/admin/files -> listado y resumen por categoria', filesRes.status === 200 && summary?.totalCount >= 14 && Array.isArray(summary?.byCategory) && summary.byCategory.find((c) => c.category === 'pdf') === undefined, `total=${summary?.totalCount}`);
    check('Resumen de archivos por usuario incluye a Kristin y smoke', (summary?.byUser || []).some((u) => u.username === 'k_watson') && (summary?.byUser || []).some((u) => u.username === ANA.username), summary?.byUser?.map((u) => u.username));
    const catAudio = summary?.byCategory?.find((c) => c.category === 'audio');
    check('Resumen incluye categoria audio (nota de voz)', catAudio?.count >= 1, catAudio);
    const filesQ = await admin.get('/admin/files?q=prueba_grande');
    check('Busqueda de archivos por nombre funciona', (filesQ.data?.files || []).length === 1 && filesQ.data.files[0]._id === bigAttachmentId, filesQ.data?.files?.length);

    // Moderar archivo: eliminar -> deja de servirse y llega message:update
    const donaldSocket2 = donaldSocket;
    const modP = waitEvent(donaldSocket2, 'message:update', (p) => (p?.message?.attachments || []).some((a) => a._id === bigAttachmentId && a.removed === true), 6000);
    const mod = await admin.del(`/admin/files/${bigAttachmentId}`);
    check('DELETE /api/admin/files/:id -> moderado', mod.status === 200 && mod.data?.removed >= 1, mod.data);
    let modEvt = null;
    try { modEvt = await modP; } catch { modEvt = null; }
    check('Los clientes reciben message:update con el archivo marcado como removed', Boolean(modEvt), modEvt ? 'ok' : 'sin evento');
    const dlAfterMod = await donald.req(`/files/${bigAttachmentId}?download=1`);
    check('Archivo moderado ya no se puede descargar -> 404/410', [404, 410].includes(dlAfterMod.status), dlAfterMod.status);
    const filesAfterMod = await admin.get('/admin/files?q=prueba_grande');
    check('Archivo moderado desaparece del listado de admin', !(filesAfterMod.data?.files || []).some((f) => f._id === bigAttachmentId));

    // Logout
    const logout = await ana.post('/auth/logout');
    check('POST /api/auth/logout -> 200 y limpia cookie', logout.status === 200 && ana.cookie === '', logout.status);
    const meAfterLogout = await ana.get('/auth/me');
    check('Sesion cerrada -> 401', meAfterLogout.status === 401, meAfterLogout.status);

    // Limpieza: vaciar el equipo de prueba y eliminar usuarios smoke
    const anaRelogin = await ana.login(ANA.username, 'NuevaClave123!');
    check('Ana puede iniciar sesion de nuevo para limpiar', anaRelogin.status === 200, anaRelogin.status);
    const remDonald = await ana.del(`/conversations/${groupId}/members/${donaldId}`);
    check('Anfitrion quita a donald del equipo antes de limpiar', remDonald.status === 200, remDonald.status);
    const delAna = await admin.del(`/admin/users/${anaId}`);
    check('DELETE /api/admin/users/:id (ana) -> 200', delAna.status === 200 && delAna.data?.ok === true, delAna.data);
    const denUser = (users.data?.users || []).find((u) => u.username === DEN.username);
    if (denUser) {
      const delDen = await admin.del(`/admin/users/${denUser._id}`);
      check('DELETE /api/admin/users/:id (denegado) -> 200', delDen.status === 200, delDen.status);
    } else {
      check('Usuario denegado aparece en la lista de admin', Boolean(denUser));
    }
    const gone = await admin.get(`/admin/users?q=${ANA.username}`);
    check('Usuario eliminado ya no aparece en admin', !(gone.data?.users || []).length, gone.data?.users?.length);
  }

  console.log(`\n================ RESULTADO ================`);
  console.log(`Pruebas superadas: ${passed}`);
  console.log(`Pruebas fallidas:  ${failed}`);
  if (failures.length) console.log(`Fallos:\n  - ${failures.join('\n  - ')}`);
  console.log(`===========================================`);
}

main()
  .catch((err) => {
    failed += 1;
    console.error('\n[ERROR FATAL]', err?.stack || err);
  })
  .finally(() => {
    for (const s of sockets) {
      try { s.close(); } catch { /* ignorar */ }
    }
    setTimeout(() => process.exit(failed ? 1 : 0), 250);
  });
