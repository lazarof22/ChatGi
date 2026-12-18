/**
 * Semilla de demostración de ChatGi.
 *
 * Crea usuarios, equipos, conversaciones con historial, fotos, archivos PDF/DOCX/ZIP,
 * una nota de voz WAV, reacciones, ticks de entrega/lectura, historial de accesos y
 * solicitudes resueltas para que el panel de administración tenga datos.
 *
 * Uso:  npm run seed:demo     (desde la raíz)   ·   node src/seedDemo.js   (desde server/)
 *
 * Todos los usuarios demo usan la contraseña: Demo1234!
 * La cuenta de administrador NO se modifica (ejecuta antes "npm run seed" si no existe).
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config, ensureDirs, PROJECT_ROOT } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { User } from './models/User.js';
import { Conversation } from './models/Conversation.js';
import { Message } from './models/Message.js';
import { Attachment } from './models/Attachment.js';
import { RegistrationRequest } from './models/RegistrationRequest.js';
import { LoginLog } from './models/LoginLog.js';

const DEMO_PASSWORD = 'Demo1234!';
const ASSETS_DIR = config.demoAssetsDir;
const ICON_512 = path.join(PROJECT_ROOT, 'client', 'public', 'icons', 'icon-512.png');
const { ObjectId } = mongoose.Types;

/* ============================================================
   Generadores de archivos de ejemplo (sin dependencias externas)
   ============================================================ */

function crc32(buf) {
  if (!crc32.table) {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    crc32.table = table;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) crc = crc32.table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** ZIP básico (método store) suficiente para DOCX y paquetes de recursos. */
function makeZip(entries) {
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);
  const parts = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, data);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(dosTime, 12);
    cd.writeUInt16LE(dosDate, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += local.length + name.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...parts, centralBuf, eocd]);
}

function xmlEscape(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function makeDocx(title, paragraphs) {
  const para = (text, opts = {}) => {
    const { bold = false, size = 22, color = '223F46', spaceAfter = 170, align = 'left' } = opts;
    return (
      `<w:p><w:pPr><w:spacing w:after="${spaceAfter}" w:line="300" w:lineRule="auto"/><w:jc w:val="${align}"/></w:pPr>` +
      `<w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>` +
      `<w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`
    );
  };
  const body = [
    para('ChatGi · Documento de ejemplo', { bold: true, size: 18, color: '1F8A8A', spaceAfter: 80 }),
    para(title, { bold: true, size: 40, color: '12545C', spaceAfter: 280 }),
    ...paragraphs.map((p) => (typeof p === 'string' ? para(p) : para(p.text, p))),
  ].join('');
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    body +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/></w:sectPr>' +
    '</w:body></w:document>';
  return makeZip([
    {
      name: '[Content_Types].xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>',
    },
    { name: 'word/document.xml', data: documentXml },
  ]);
}

/** PDF de una página con texto en WinAnsi (acentos españoles incluidos). */
function makePdf(title, paragraphs) {
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const wrap = (text, max = 92) => {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      if ((line ? `${line} ${w}` : w).length > max) {
        if (line) lines.push(line);
        line = w;
      } else {
        line = line ? `${line} ${w}` : w;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  const content = [];
  content.push('q 0.122 0.510 0.541 rg 0 800 595 42 re f Q');
  content.push('BT /F2 12 Tf 1 1 1 rg 48 815 Td (ChatGi - Documento de ejemplo) Tj ET');
  content.push(`BT /F2 21 Tf 0.075 0.25 0.27 rg 48 744 Td (${esc(title)}) Tj ET`);
  content.push('q 0.176 0.604 0.58 RG 2 w 48 730 m 160 730 l S Q');
  let y = 700;
  for (const p of paragraphs) {
    for (const line of wrap(p)) {
      content.push(`BT /F1 11.5 Tf 0.18 0.3 0.33 rg 48 ${y} Td (${esc(line)}) Tj ET`);
      y -= 17.5;
    }
    y -= 11;
  }
  content.push(`BT /F1 9 Tf 0.45 0.55 0.58 rg 48 44 Td (${esc('Generado por la semilla de demostración de ChatGi')}) Tj ET`);
  const stream = content.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ];
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** Nota de voz WAV mono de 16 kHz con fraseo y sílabas sintéticas. */
function makeVoiceWav(seconds = 24, sampleRate = 16000) {
  const total = seconds * sampleRate;
  const data = Buffer.alloc(total * 2);
  const phrases = [
    [0.35, 2.4], [3.2, 1.9], [5.6, 2.8], [9.0, 2.1], [11.7, 1.6], [14.0, 2.6], [17.2, 2.2], [20.0, 3.1],
  ];
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    let env = 0;
    for (const [start, dur] of phrases) {
      if (t >= start && t <= start + dur) {
        const x = (t - start) / dur;
        env = Math.max(env, Math.min(1, x / 0.08) * Math.min(1, (1 - x) / 0.12));
      }
    }
    const syllable = 0.55 + 0.45 * Math.pow(Math.sin(2 * Math.PI * 4.3 * t), 2);
    const f0 = 168 + 26 * Math.sin(2 * Math.PI * 0.62 * t) + 10 * Math.sin(2 * Math.PI * 2.7 * t);
    const phase = 2 * Math.PI * f0 * t;
    const wave =
      Math.sin(phase) + 0.45 * Math.sin(2 * phase + 0.3) + 0.22 * Math.sin(3 * phase + 0.7) + 0.1 * Math.sin(4 * phase);
    const sample = wave * 0.3 * env * syllable;
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/* ============================================================
   Usuarios y conversaciones de ejemplo
   ============================================================ */

const DEMO_USERS = [
  {
    key: 'donald', username: 'donald_g', fullName: 'Donald García', email: 'donald.garcia@gmail.com',
    phone: '+53 5555 0101', birthDate: '1994-03-18', gender: 'masculino',
    position: 'Desarrollador Full Stack', department: 'Tecnología', avatar: 'donald.jpg',
  },
  {
    key: 'kristin', username: 'k_watson', fullName: 'Kristin Watson', email: 'kristin.watson@gmail.com',
    phone: '+53 5555 0102', birthDate: '1996-07-24', gender: 'femenino',
    position: 'Diseñadora UX/UI', department: 'Diseño', avatar: 'kristin.jpg',
  },
  {
    key: 'alex', username: 'alex_m', fullName: 'Alex Morgan', email: 'alex.morgan@correo.co.cu',
    phone: '+53 5555 0103', birthDate: '1988-11-02', gender: 'masculino',
    position: 'Jefe de Ventas', department: 'Ventas', avatar: 'alex.jpg',
  },
  {
    key: 'diana', username: 'diana_p', fullName: 'Diana Pérez', email: 'diana.perez@gmail.com',
    phone: '+53 5555 0104', birthDate: '1992-05-09', gender: 'femenino',
    position: 'Analista de Datos', department: 'Tecnología', avatar: 'diana.jpg',
  },
  {
    key: 'carlos', username: 'carlos_l', fullName: 'Carlos López', email: 'carlos.lopez@correo.co.cu',
    phone: '+53 5555 0105', birthDate: '1985-01-27', gender: 'masculino',
    position: 'Administrador de Proyectos', department: 'Operaciones', avatar: 'carlos.jpg',
  },
  {
    key: 'sofia', username: 'sofia_r', fullName: 'Sofía Ramírez', email: 'sofia.ramirez@gmail.com',
    phone: '+53 5555 0106', birthDate: '1997-09-14', gender: 'femenino',
    position: 'Especialista en Marketing', department: 'Marketing', avatar: 'sofia.jpg',
  },
  {
    key: 'miguel', username: 'miguel_s', fullName: 'Miguel Santos', email: 'miguel.santos@correo.co.cu',
    phone: '+53 5555 0107', birthDate: '1990-12-06', gender: 'masculino',
    position: 'Ingeniero de Soporte', department: 'Soporte', avatar: 'miguel.jpg',
  },
  // Usuarios solo para el historial de solicitudes / panel de administración
  {
    key: 'pedro', username: 'pedro_v', fullName: 'Pedro Valdés', email: 'pedro.valdes@correo.co.cu',
    phone: '+53 5555 0108', position: 'Contador', department: 'Finanzas', avatar: '',
    request: { status: 'accepted', daysAgo: 2 },
  },
  {
    key: 'roberto', username: 'roberto_c', fullName: 'Roberto Castro', email: 'roberto.castro@gmail.com',
    phone: '+53 5555 0109', position: 'Técnico de redes', department: 'TI', avatar: '',
    enabled: false, request: { status: 'accepted', daysAgo: 6 },
  },
  {
    key: 'laura', username: 'laura_m', fullName: 'Laura Méndez', email: 'laura.mendez@gmail.com',
    phone: '+53 5555 0110', position: 'Asistente administrativa', department: 'Recursos Humanos', avatar: '',
    accountStatus: 'rejected', enabled: false, request: { status: 'denied', daysAgo: 4 },
  },
];

const DEMO_CONVERSATIONS = [
  {
    key: 'main', type: 'direct', members: ['donald', 'kristin'], readBefore: { donald: 30 },
    messages: [
      { at: 306, from: 'kristin', text: '¡Hola Donald! 👋 ¿Cómo va todo con el nuevo panel de administración?' },
      { at: 302, from: 'donald', text: '¡Hola Kristin! Todo bien, ya casi terminamos la integración con el servidor. 🚀' },
      { at: 298, from: 'kristin', text: 'Excelente. Por mi parte ya tengo listo el diseño de la pantalla de inicio de sesión.' },
      { at: 294, from: 'donald', text: '¿Me lo compartes para revisarlo?' },
      { at: 290, from: 'kristin', text: 'Claro que sí, mira cómo quedó la portada con la ilustración de la oficina 💻🌿', assets: ['photo:laptop', 'photo:office'] },
      { at: 288, from: 'donald', text: '¡Quedó increíble! Me gusta mucho la paleta verde azulada. 😍', replyTo: 4, reactions: [{ by: 'kristin', emoji: '❤️' }] },
      { at: 272, from: 'kristin', text: 'También te dejo el informe de avances en PDF y la propuesta de contenidos en Word.', assets: ['pdfInforme', 'docxPropuesta'] },
      { at: 268, from: 'donald', text: 'Perfecto, los reviso en la tarde. ¿Me puedes enviar también el paquete de recursos gráficos?' },
      { at: 252, from: 'kristin', text: 'Aquí tienes el logo actualizado y el paquete de recursos gráficos en ZIP.', assets: ['pngLogo', 'zipRecursos'] },
      { at: 250, from: 'kristin', assets: ['voiceNote'] },
      { at: 246, from: 'donald', text: 'Escuchado. ¡Muy buena idea lo del mosaico de imágenes! 👍', replyTo: 9, reactions: [{ by: 'kristin', emoji: '😊' }] },
      { at: 120, from: 'kristin', text: 'Por cierto, estas son las fotos del viaje de trabajo que te comenté. 📸', assets: ['photo:beach', 'photo:city', 'photo:coffee', 'photo:laptop', 'photo:mountains', 'photo:office'] },
      { at: 118, from: 'donald', text: '¡Qué buenas fotos! La del café me encanta ☕😄', reactions: [{ by: 'kristin', emoji: '😂' }] },
      { at: 35, from: 'kristin', text: 'Donald, ya subí los cambios al repositorio. Cuando puedas, revísalos y me dices. 🙏', reactions: [{ by: 'donald', emoji: '👍' }] },
      { at: 29, from: 'kristin', text: 'Te comparto también el manual de usuario actualizado.', assets: ['pdfManual'] },
      { at: 14, from: 'kristin', text: 'Por cierto, mañana tenemos la demo con el cliente a las 10:00 AM. ¡No lo olvides! ⏰' },
      { at: 3, from: 'kristin', text: '¿Me confirmas cuando lo veas? Gracias 😊' },
    ],
  },
  {
    key: 'alex', type: 'direct', members: ['donald', 'alex'], readBefore: { donald: 40 },
    messages: [
      { at: 1480, from: 'alex', text: 'Hola Donald, ¿podrías agregar el módulo de reportes al panel de ventas?' },
      { at: 1470, from: 'donald', text: 'Hola Alex, claro. Lo tengo planificado para esta semana. 📊' },
      { at: 26, from: 'alex', text: 'Genial, avísame cuando esté listo para probarlo con el equipo.' },
    ],
  },
  {
    key: 'diana', type: 'direct', members: ['donald', 'diana'], readBefore: { diana: 1500 },
    messages: [
      { at: 4320, from: 'diana', text: 'Donald, te comparto el dataset limpio para las pruebas de carga.' },
      { at: 4300, from: 'donald', text: 'Gracias Diana, lo reviso mañana temprano. 🙌' },
      { at: 1560, from: 'diana', text: 'Listo, cualquier cosa me escribes. 👩‍💻' },
      { at: 20, from: 'donald', text: 'Perfecto, ya lo tengo cargado. ¡Gracias! 🙌' },
    ],
  },
  {
    key: 'carlos', type: 'direct', members: ['donald', 'carlos'], archivedBy: ['donald'],
    messages: [
      { at: 7200, from: 'carlos', text: 'Donald, ¿cómo va el cronograma del sprint?' },
      { at: 7190, from: 'donald', text: 'Todo en orden, Carlos. Entregamos el viernes. ✅' },
      { at: 7180, from: 'carlos', text: 'Excelente, gracias por la actualización.' },
    ],
  },
  {
    key: 'dev', type: 'group', name: 'Desarrollo', icon: 'code', color: '#1f8a8a', createdBy: 'carlos',
    members: ['donald', 'kristin', 'diana', 'carlos', 'miguel'], admins: ['donald', 'carlos'],
    readBefore: { donald: 20 },
    messages: [
      { at: 420, from: 'carlos', text: 'Buenos días equipo 👋 Recordatorio de la reunión diaria a las 9:30.' },
      { at: 415, from: 'diana', text: '¡Buenos días! Ya subí el informe de métricas de la semana.' },
      { at: 410, from: 'miguel', text: 'Hola a todos, el servidor de pruebas ya está disponible.' },
      { at: 400, from: 'donald', text: 'Perfecto, voy a desplegar la nueva versión esta tarde. 🚀' },
      { at: 50, from: 'kristin', text: 'Ya están listas las pantallas del panel de administración para que las revisen. 🎨' },
      { at: 12, from: 'diana', text: 'Donald, ¿me confirmas si el dashboard ya consume los datos reales? 📈' },
    ],
  },
  {
    key: 'ventas', type: 'group', name: 'Ventas', icon: 'bar_chart', color: '#e0703b', createdBy: 'alex',
    members: ['alex', 'sofia', 'carlos', 'donald'], admins: ['alex', 'carlos'],
    readBefore: { donald: 60 },
    messages: [
      { at: 230, from: 'alex', text: 'Equipo, ya casi cerramos el trimestre. 💪' },
      { at: 220, from: 'sofia', text: 'He preparado la campaña para el lanzamiento del nuevo servicio.' },
      { at: 215, from: 'donald', text: 'Si necesitan alguna integración en la web, me avisan.' },
      { at: 30, from: 'alex', text: 'Recuerden enviar sus reportes antes del viernes. 📅' },
    ],
  },
  {
    key: 'diseno', type: 'group', name: 'Diseño', icon: 'palette', color: '#8b5fbf', createdBy: 'kristin',
    members: ['kristin', 'sofia', 'donald', 'diana'], admins: ['kristin'],
    messages: [
      { at: 640, from: 'kristin', text: 'Comparto la nueva guía de estilo con la paleta verde azulado. 🎨' },
      { at: 630, from: 'sofia', text: 'Me encanta, es muy limpia y profesional. ✨' },
      { at: 620, from: 'donald', text: 'Ya la estoy aplicando en los componentes. 💻' },
      { at: 600, from: 'kristin', text: 'Genial, cualquier duda me escriben por aquí.' },
    ],
  },
  {
    key: 'admin', type: 'group', name: 'Administración', icon: 'groups', color: '#0f6b8a', createdBy: 'carlos',
    members: ['carlos', 'donald', 'alex', 'diana'], admins: ['carlos', 'donald'],
    messages: [
      { at: 1520, from: 'carlos', text: 'Recordatorio: revisar los permisos de acceso cada lunes. 🔐' },
      { at: 1500, from: 'diana', text: 'Anotado. 📝' },
    ],
  },
];

/* ============================================================
   Construcción de los archivos de ejemplo
   ============================================================ */

function buildAssets() {
  const readPhoto = (file) => fs.readFileSync(path.join(ASSETS_DIR, file));
  const pngLogo = fs.existsSync(ICON_512) ? fs.readFileSync(ICON_512) : null;
  const voice = makeVoiceWav(24, 16000);
  const paleta = JSON.stringify(
    {
      nombre: 'ChatGi',
      paleta: { teal: '#1f8a8a', tealOscuro: '#176b6b', menta: '#dcf7ea', tinta: '#12343b', naranja: '#f08a45' },
      tipografia: 'Plus Jakarta Sans',
    },
    null,
    2
  );
  const zipEntries = [
    { name: 'LEEME.txt', data: 'Paquete de recursos gráficos de ChatGi.\r\nIncluye la paleta de colores y el icono de la aplicación.\r\n' },
    { name: 'paleta_chatgi.json', data: paleta },
  ];
  if (pngLogo) zipEntries.push({ name: 'iconos/icon-512.png', data: pngLogo });

  const assets = {
    pdfInforme: {
      name: 'Informe_de_avances_semana_24.pdf', mime: 'application/pdf', ext: 'pdf', category: 'documento',
      data: makePdf('Informe de avances · Semana 24', [
        'Resumen ejecutivo: durante la semana 24 el equipo completó el módulo de autenticación con aprobación de administrador, la mensajería en tiempo real y la subida de archivos por fragmentos.',
        'Avances principales: 1) Inicio de sesión y registro con validación de dominios de correo. 2) Panel de administración con solicitudes, usuarios, historial de accesos y archivos enviados. 3) Notas de voz, reacciones y respuestas dentro del chat.',
        'Riesgos y observaciones: la red LAN utiliza HTTP en el segmento interno, por lo que las notificaciones del navegador y la cámara sólo estarán disponibles al publicar el servicio mediante HTTPS.',
        'Próximos pasos: pruebas de carga con 50 usuarios simultáneos, revisión de accesibilidad y capacitación a los equipos de Ventas y Soporte.',
        'Responsable: Kristin Watson · Departamento de Diseño y Experiencia de Usuario.',
      ]),
    },
    docxPropuesta: {
      name: 'Propuesta_de_contenidos.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ext: 'docx', category: 'documento',
      data: makeDocx('Propuesta de contenidos para la intranet', [
        { text: 'Objetivo', bold: true, size: 26, color: '1F8A8A', spaceAfter: 100 },
        'Organizar en un solo lugar los anuncios, manuales y recursos gráficos que comparten los equipos de trabajo de la empresa.',
        { text: 'Contenidos sugeridos', bold: true, size: 26, color: '1F8A8A', spaceAfter: 100 },
        '1. Guía de bienvenida y normas de uso del chat corporativo. 2. Calendario mensual de actividades y efemérides. 3. Plantillas de presentación con la identidad visual de ChatGi. 4. Preguntas frecuentes sobre soporte técnico.',
        'Cada equipo será responsable de mantener actualizados sus documentos y de archivar los materiales obsoletos.',
        'Elaborado por: Kristin Watson · Revisado por: Sofía Ramírez.',
      ]),
    },
    pdfManual: {
      name: 'Manual_de_usuario_ChatGi.pdf', mime: 'application/pdf', ext: 'pdf', category: 'documento',
      data: makePdf('Manual de usuario · ChatGi', [
        '1. Inicio de sesión: accede con tu usuario o correo y tu contraseña. Si tu cuenta está pendiente de aprobación, verás un aviso en tiempo real cuando el administrador responda.',
        '2. Conversaciones: en el panel izquierdo encontrarás tus chats, los equipos y las pestañas Todos, Nuevos y Archivados. Usa la búsqueda para filtrar por nombre o contenido.',
        '3. Envío de archivos: pulsa el clip para adjuntar documentos, fotos o videos. Los archivos grandes se suben por fragmentos y se reanudan automáticamente si se interrumpe la conexión.',
        '4. Mensajes de voz: mantén pulsado el micrófono para grabar. Suelta para enviar o desliza para cancelar.',
        '5. Panel de administración: el administrador aprueba solicitudes, habilita o deshabilita usuarios, consulta el historial de accesos y modera los archivos enviados.',
      ]),
    },
    voiceNote: {
      name: 'Nota_de_voz_24s.wav', mime: 'audio/wav', ext: 'wav', category: 'audio', duration: 24, data: voice,
    },
    zipRecursos: {
      name: 'Recursos_graficos_ChatGi.zip', mime: 'application/zip', ext: 'zip', category: 'comprimido',
      data: makeZip(zipEntries),
    },
    'photo:laptop': { name: 'Puesto_de_trabajo.jpg', mime: 'image/jpeg', ext: 'jpg', category: 'imagen', data: readPhoto('laptop.jpg') },
    'photo:office': { name: 'Oficina_ChatGi.jpg', mime: 'image/jpeg', ext: 'jpg', category: 'imagen', data: readPhoto('office.jpg') },
    'photo:beach': { name: 'Playa_al_atardecer.jpg', mime: 'image/jpeg', ext: 'jpg', category: 'imagen', data: readPhoto('beach.jpg') },
    'photo:city': { name: 'Ciudad_en_la_noche.jpg', mime: 'image/jpeg', ext: 'jpg', category: 'imagen', data: readPhoto('city.jpg') },
    'photo:coffee': { name: 'Cafe_de_la_oficina.jpg', mime: 'image/jpeg', ext: 'jpg', category: 'imagen', data: readPhoto('coffee.jpg') },
    'photo:mountains': { name: 'Montana_y_nubes.jpg', mime: 'image/jpeg', ext: 'jpg', category: 'imagen', data: readPhoto('mountain.jpg') },
  };
  if (pngLogo) {
    assets.pngLogo = { name: 'Logo_ChatGi.png', mime: 'image/png', ext: 'png', category: 'imagen', data: pngLogo };
  }
  return assets;
}

/* ============================================================
   Limpieza de ejecuciones anteriores
   ============================================================ */

async function cleanupDemo(usernames) {
  await LoginLog.deleteMany({ username: { $in: usernames } });
  const existing = await User.find({ username: { $in: usernames } }).select('_id avatarUrl username');
  const ids = existing.map((u) => u._id);
  if (ids.length) {
    await RegistrationRequest.deleteMany({ user: { $in: ids } });
    const convs = await Conversation.find({ members: { $in: ids } }).select('_id');
    const convIds = convs.map((c) => c._id);
    if (convIds.length) {
      const atts = await Attachment.find({ conversation: { $in: convIds } }).select('storagePath');
      for (const att of atts) {
        if (att.storagePath) await fsp.rm(path.join(config.uploadsDir, att.storagePath), { force: true }).catch(() => {});
      }
      await Attachment.deleteMany({ conversation: { $in: convIds } });
      await Message.deleteMany({ conversation: { $in: convIds } });
      await Conversation.deleteMany({ _id: { $in: convIds } });
    }
    await User.deleteMany({ _id: { $in: ids } });
  }
  // Avatares demo anteriores
  try {
    for (const file of await fsp.readdir(config.avatarsDir)) {
      if (file.startsWith('demo-')) await fsp.rm(path.join(config.avatarsDir, file), { force: true }).catch(() => {});
    }
  } catch {
    /* ignorar */
  }
}

/* ============================================================
   Inserción de conversaciones
   ============================================================ */

function messageTypeFor(assets) {
  if (!assets || assets.length === 0) return 'text';
  if (assets.every((a) => a.category === 'audio')) return 'audio';
  if (assets.every((a) => a.category === 'imagen')) return 'image';
  return 'file';
}

async function seedConversation(spec, ctx) {
  const { usersByKey, assetMap, now } = ctx;
  const convId = new ObjectId();
  const createdBase = new Date(now.getTime() - (Math.max(...spec.messages.map((m) => m.at)) + 10) * 60000);
  const readBefore = spec.readBefore || {};
  const deliveryBefore = spec.deliveryBefore || {};

  const messageDocs = [];
  const attachmentDocs = [];
  const messageIds = [];

  // Ordenar de más antiguo a más reciente
  const sorted = [...spec.messages].sort((a, b) => b.at - a.at);

  for (let i = 0; i < sorted.length; i += 1) {
    const m = sorted[i];
    const originalIndex = spec.messages.indexOf(m);
    const msgId = new ObjectId();
    messageIds[originalIndex] = msgId;
    const sender = usersByKey[m.from];
    const createdAt = new Date(now.getTime() - m.at * 60000);

    const readBy = [];
    const deliveredTo = [];
    for (const memberKey of spec.members) {
      if (memberKey === m.from) continue;
      const memberId = usersByKey[memberKey]._id;
      const readCut = readBefore[memberKey] ?? 0;
      const deliverCut = deliveryBefore[memberKey] ?? 0;
      const isRead = m.at >= readCut;
      const isDelivered = isRead || m.at >= deliverCut;
      if (isRead) readBy.push(memberId);
      if (isDelivered) deliveredTo.push(memberId);
    }
    const others = spec.members.filter((k) => k !== m.from);
    let status = 'sent';
    if (others.length > 0) {
      const allRead = others.every((k) => readBy.some((id) => String(id) === String(usersByKey[k]._id)));
      const allDelivered = others.every((k) => deliveredTo.some((id) => String(id) === String(usersByKey[k]._id)));
      status = allRead ? 'read' : allDelivered ? 'delivered' : 'sent';
    }

    const attachments = [];
    for (const assetKey of m.assets || []) {
      const asset = assetMap[assetKey];
      if (!asset) continue;
      const attId = new ObjectId();
      const size = asset.data.length;
      await fsp.writeFile(path.join(config.filesDir, String(attId)), asset.data);
      attachmentDocs.push({
        _id: attId,
        filename: asset.name,
        storedName: String(attId),
        mimeType: asset.mime,
        detectedMime: asset.mime,
        ext: asset.ext,
        size,
        category: asset.category,
        storagePath: `files/${attId}`,
        duration: asset.duration || 0,
        thumbnail: '',
        uploadedBy: sender._id,
        conversation: convId,
        message: msgId,
        uploadStatus: 'complete',
        uploadMode: 'chunks',
        totalChunks: 1,
        chunkSize: size,
        receivedChunks: [],
        risky: false,
        spoofedExtension: false,
        removed: false,
        removedBy: null,
        removedAt: null,
        forwardedFrom: null,
        createdAt,
        updatedAt: createdAt,
      });
      attachments.push(attId);
    }

    const assets = (m.assets || []).map((k) => assetMap[k]).filter(Boolean);
    const replyTo = m.replyTo !== undefined && m.replyTo !== null ? messageIds[m.replyTo] || null : null;

    messageDocs.push({
      _id: msgId,
      conversation: convId,
      sender: sender._id,
      type: messageTypeFor(assets),
      text: m.text || '',
      attachments,
      replyTo,
      reactions: (m.reactions || []).map((r) => ({ user: usersByKey[r.by]._id, emoji: r.emoji })),
      status,
      deliveredTo,
      readBy,
      editedAt: m.editedAt ? new Date(now.getTime() - m.editedAt * 60000) : null,
      deletedForAll: false,
      deletedFor: [],
      forwarded: Boolean(m.forwarded),
      createdAt,
      updatedAt: createdAt,
    });
  }

  const firstTime = messageDocs[0].createdAt;
  const lastDoc = messageDocs[messageDocs.length - 1];
  const lastReadAt = {};
  for (const memberKey of spec.members) {
    const cut = readBefore[memberKey] ?? 0;
    lastReadAt[String(usersByKey[memberKey]._id)] = new Date(now.getTime() - cut * 60000);
  }

  const convDoc = {
    _id: convId,
    type: spec.type,
    members: spec.members.map((k) => usersByKey[k]._id),
    name: spec.name || '',
    avatarUrl: '',
    icon: spec.icon || 'groups',
    color: spec.color || '#1f8a8a',
    admins: (spec.admins || (spec.type === 'group' ? [spec.members[0]] : spec.members)).map((k) => usersByKey[k]._id),
    createdBy: usersByKey[spec.createdBy || spec.members[0]]._id,
    lastMessage: lastDoc._id,
    lastActivityAt: lastDoc.createdAt,
    archivedBy: (spec.archivedBy || []).map((k) => usersByKey[k]._id),
    mutedBy: [],
    blockedBy: [],
    clearedAt: {},
    lastReadAt,
    createdAt: new Date(firstTime.getTime() - 60000),
    updatedAt: lastDoc.createdAt,
  };

  await Message.collection.insertMany(messageDocs);
  if (attachmentDocs.length) await Attachment.collection.insertMany(attachmentDocs);
  await Conversation.collection.insertOne(convDoc);

  return {
    id: String(convId),
    messages: messageDocs.length,
    attachments: attachmentDocs.length,
    unreadForDonald: lastDoc && String(lastDoc.sender) !== String(usersByKey.donald._id)
      ? messageDocs.filter((mm) => String(mm.sender) !== String(usersByKey.donald._id) && mm.createdAt > lastReadAt[String(usersByKey.donald._id)]).length
      : 0,
  };
}

/* ============================================================
   Historial de accesos de ejemplo
   ============================================================ */

function seedLoginLogs(usersByKey) {
  const now = Date.now();
  const DAY = 86400000;
  const ua = {
    chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    android: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  };
  const patterns = {
    // índice 0 = hace 6 días … índice 6 = hoy
    donald: [2, 3, 2, 4, 3, 2, 3],
    kristin: [1, 2, 3, 2, 2, 3, 2],
    alex: [2, 2, 1, 3, 2, 2, 2],
    diana: [1, 1, 2, 1, 2, 1, 2],
    carlos: [2, 1, 2, 2, 2, 3, 1],
    sofia: [1, 2, 1, 1, 2, 2, 1],
    miguel: [1, 1, 2, 1, 1, 2, 1],
    pedro: [0, 0, 1, 1, 1, 1, 1],
  };
  const devices = { donald: ['chrome', 'android', 'chrome'], kristin: ['chrome', 'edge', 'chrome'], alex: ['edge', 'chrome'], diana: ['firefox', 'chrome'], carlos: ['chrome', 'edge', 'edge'], sofia: ['chrome', 'android'], miguel: ['edge', 'firefox'], pedro: ['chrome'] };
  const ips = { donald: ['192.168.1.24', '192.168.1.24', '10.2.0.15'], kristin: ['192.168.1.31', '192.168.1.31', '192.168.1.77'], alex: ['192.168.1.42', '192.168.1.42'], diana: ['192.168.1.58', '192.168.1.58'], carlos: ['192.168.1.10', '192.168.1.10', '10.2.0.4'], sofia: ['192.168.1.63', '192.168.1.63'], miguel: ['192.168.1.71', '192.168.1.71'], pedro: ['192.168.1.85'] };

  const docs = [];
  let hourSeed = 8;
  for (const [key, counts] of Object.entries(patterns)) {
    const user = usersByKey[key];
    if (!user) continue;
    for (let d = 6; d >= 0; d -= 1) {
      const count = counts[6 - d];
      for (let k = 0; k < count; k += 1) {
        hourSeed = (hourSeed * 7 + 3) % 9; // 0..8
        let ts;
        if (d === 0) {
          ts = now - (count - k) * 52 * 60000 - 4 * 60000;
        } else {
          const dayStart = new Date();
          dayStart.setHours(0, 0, 0, 0);
          ts = dayStart.getTime() - d * DAY + (8 + hourSeed) * 3600000 + ((hourSeed * 13 + k * 17) % 55) * 60000;
        }
        const devKey = devices[key][(d + k) % devices[key].length];
        const ipList = ips[key];
        docs.push({
          user: user._id,
          username: user.username,
          fullName: user.fullName,
          timestamp: new Date(ts),
          ip: ipList[(d + k) % ipList.length],
          userAgent: ua[devKey],
          success: true,
          reason: '',
        });
      }
    }
  }
  // Algunos intentos fallidos
  const failed = [
    ['donald', 2, 14, 'bad_password', '192.168.1.24', 'chrome'],
    ['alex', 1, 9, 'bad_password', '192.168.1.42', 'edge'],
    ['sofia', 3, 22, 'user_not_found', '192.168.1.99', 'firefox'],
    ['miguel', 0, 11, 'bad_password', '192.168.1.71', 'edge'],
  ];
  for (const [key, daysAgo, minutesAgo, reason, ip, dev] of failed) {
    const user = usersByKey[key];
    if (!user) continue;
    const ts = daysAgo === 0 ? now - minutesAgo * 60000 : now - daysAgo * DAY - minutesAgo * 60000;
    docs.push({
      user: user._id,
      username: user.username,
      fullName: user.fullName,
      timestamp: new Date(ts),
      ip,
      userAgent: ua[dev],
      success: false,
      reason,
    });
  }
  return docs.sort((a, b) => a.timestamp - b.timestamp);
}

/* ============================================================
   Programa principal
   ============================================================ */

async function main() {
  ensureDirs();
  await connectDb();

  const admin = await User.findOne({ role: 'admin' }).lean();
  if (!admin) {
    throw new Error('No existe una cuenta de administrador. Ejecuta primero "npm run seed" y vuelve a intentarlo.');
  }
  if (!fs.existsSync(ASSETS_DIR)) throw new Error(`No se encontró la carpeta de recursos demo: ${ASSETS_DIR}`);

  const usernames = DEMO_USERS.map((u) => u.username);
  console.log('Limpiando datos demo anteriores…');
  await cleanupDemo(usernames);
  // Restos de adjuntos demo (por si quedó alguno sin conversación)
  await Attachment.deleteMany({ filename: { $in: ['Logo_ChatGi.png', 'Nota_de_voz_24s.wav', 'Recursos_graficos_ChatGi.zip'] }, uploadStatus: 'complete', message: null });

  const now = new Date();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const assetMap = buildAssets();
  const usersByKey = {};

  // 1) Usuarios
  for (let i = 0; i < DEMO_USERS.length; i += 1) {
    const u = DEMO_USERS[i];
    const _id = new ObjectId();
    const createdDaysAgo = u.request ? u.request.daysAgo + 1 : 20 + i;
    const createdAt = new Date(now.getTime() - createdDaysAgo * 86400000);
    const accountStatus = u.accountStatus || 'approved';
    const enabled = u.enabled === undefined ? true : u.enabled;
    let avatarUrl = '';
    if (u.avatar) {
      const src = path.join(ASSETS_DIR, u.avatar);
      if (fs.existsSync(src)) {
        const destName = `demo-${u.username}.jpg`;
        await fsp.copyFile(src, path.join(config.avatarsDir, destName));
        avatarUrl = `/uploads/avatars/${destName}`;
      }
    }
    const doc = {
      _id,
      username: u.username,
      email: u.email,
      passwordHash,
      fullName: u.fullName,
      avatarUrl,
      phone: u.phone || '',
      birthDate: u.birthDate ? new Date(`${u.birthDate}T00:00:00`) : null,
      gender: u.gender || '',
      position: u.position || '',
      department: u.department || '',
      role: 'user',
      accountStatus,
      enabled,
      approvedBy: accountStatus === 'approved' ? admin._id : null,
      approvedAt: accountStatus === 'approved' ? new Date(now.getTime() - (createdDaysAgo - 0.5) * 86400000) : null,
      status: 'offline',
      lastSeen: new Date(now.getTime() - (i + 1) * 37 * 60000),
      tokenVersion: 0,
      createdAt,
      updatedAt: createdAt,
    };
    await User.collection.insertOne(doc);
    usersByKey[u.key] = doc;

    if (u.request) {
      const resolvedAt = new Date(now.getTime() - u.request.daysAgo * 86400000 + 2 * 3600000);
      const reqCreatedAt = new Date(now.getTime() - (u.request.daysAgo * 86400000 + 3 * 3600000));
      await RegistrationRequest.collection.insertOne({
        _id: new ObjectId(),
        user: _id,
        status: u.request.status,
        username: u.username,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone || '',
        resolvedAt,
        resolvedBy: admin._id,
        createdAt: reqCreatedAt,
        updatedAt: resolvedAt,
      });
    }
  }
  console.log(`Usuarios demo creados: ${DEMO_USERS.length}`);

  // 2) Conversaciones
  const results = [];
  for (const spec of DEMO_CONVERSATIONS) {
    // eslint-disable-next-line no-await-in-loop
    results.push(await seedConversation(spec, { usersByKey, assetMap, now }));
  }
  const totalMessages = results.reduce((acc, r) => acc + r.messages, 0);
  const totalAttachments = results.reduce((acc, r) => acc + r.attachments, 0);
  console.log(`Conversaciones creadas: ${results.length} · Mensajes: ${totalMessages} · Archivos: ${totalAttachments}`);

  // 3) Historial de accesos
  const logs = seedLoginLogs(usersByKey);
  if (logs.length) await LoginLog.collection.insertMany(logs.map((l) => ({ _id: new ObjectId(), ...l })));
  console.log(`Registros de acceso creados: ${logs.length}`);

  // 4) Resumen
  console.log('\n──────────────────────────────────────────────────────────────');
  console.log(' ChatGi · Datos de demostración listos');
  console.log('──────────────────────────────────────────────────────────────');
  console.log(` Contraseña para todos los usuarios demo: ${DEMO_PASSWORD}`);
  console.log(' Cuenta de usuario principal:  donald_g   (Donald García)');
  for (const u of DEMO_USERS) {
    const flags = [];
    if (u.accountStatus && u.accountStatus !== 'approved') flags.push(u.accountStatus);
    if (u.enabled === false) flags.push('deshabilitado');
    console.log(`   · ${u.username.padEnd(12)} ${u.fullName}${flags.length ? `  [${flags.join(', ')}]` : ''}`);
  }
  console.log('\n Conversaciones de donald_g:');
  for (const spec of DEMO_CONVERSATIONS) {
    const r = results[DEMO_CONVERSATIONS.indexOf(spec)];
    const label = spec.type === 'group' ? `Equipo "${spec.name}"` : `Chat con ${spec.members.filter((m) => m !== 'donald').map((m) => usersByKey[m].fullName)[0] || ''}`;
    console.log(`   · ${label.padEnd(42)} ${r.messages} mensajes, ${r.attachments} archivos${r.unreadForDonald ? `, ${r.unreadForDonald} sin leer` : ''}${(spec.archivedBy || []).includes('donald') ? ' (archivado)' : ''}`);
  }
  console.log(`\n Administrador: ${admin.username} (sin cambios en su contraseña)`);
  console.log(' Inicia sesión en http://localhost:4080 (producción) o http://localhost:5173 (desarrollo).\n');
}

main()
  .then(async () => {
    await disconnectDb();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('\nError en la semilla demo:', err?.stack || err?.message || err);
    await disconnectDb().catch(() => {});
    process.exit(1);
  });
