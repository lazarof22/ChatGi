const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function dayDiff(a, b = new Date()) {
  const da = toDate(a);
  if (!da) return null;
  return Math.round((startOfDay(b) - startOfDay(da)) / 86400000);
}

export function formatTime(value) {
  const d = toDate(value);
  if (!d) return '';
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${suffix}`;
}

export function formatTime24(value) {
  const d = toDate(value);
  if (!d) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateShort(value) {
  const d = toDate(value);
  if (!d) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function formatDateLong(value) {
  const d = toDate(value);
  if (!d) return '';
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatListTime(value) {
  const d = toDate(value);
  if (!d) return '';
  const diff = dayDiff(d);
  if (diff === 0) return formatTime(d);
  if (diff === 1) return 'Ayer';
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()].charAt(0).toUpperCase() + WEEKDAYS[d.getDay()].slice(1);
  return formatDateShort(d);
}

export function formatDivider(value) {
  const d = toDate(value);
  if (!d) return '';
  const diff = dayDiff(d);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
}

export function formatLastSeen(value, status) {
  if (status === 'online') return 'En línea';
  const d = toDate(value);
  if (!d) return 'Desconectado';
  const diff = dayDiff(d);
  if (diff === 0) return `Última vez hoy a las ${formatTime(d)}`;
  if (diff === 1) return `Última vez ayer a las ${formatTime(d)}`;
  return `Última vez el ${formatDateShort(d)} a las ${formatTime(d)}`;
}

export function formatDateTime(value) {
  const d = toDate(value);
  if (!d) return '';
  return `${formatDateShort(d)} ${formatTime(d)}`;
}

export function formatBirthDate(value) {
  const d = toDate(value);
  if (!d) return '';
  if (d.getFullYear() < 1900) return '';
  return `${String(d.getDate()).padStart(2, '0')} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
}

export function toDateInput(value) {
  const d = toDate(value);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatBytes(bytes = 0) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = n / 1024;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[i]}`;
}

export function formatDuration(seconds = 0) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatDurationLong(seconds = 0) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${s % 60} s`;
}

export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function describeUserAgent(ua = '') {
  const s = String(ua || '');
  if (!s) return 'Desconocido';
  let browser = 'Navegador';
  if (/Edg\//.test(s)) browser = 'Microsoft Edge';
  else if (/OPR\//.test(s)) browser = 'Opera';
  else if (/Chrome\//.test(s) && !/Chromium/.test(s)) browser = 'Google Chrome';
  else if (/Firefox\//.test(s)) browser = 'Mozilla Firefox';
  else if (/Safari\//.test(s) && !/Chrome/.test(s)) browser = 'Safari';
  let os = '';
  if (/Windows NT 10/.test(s)) os = 'Windows 10/11';
  else if (/Windows/.test(s)) os = 'Windows';
  else if (/Android/.test(s)) os = 'Android';
  else if (/iPhone|iPad|iOS/.test(s)) os = 'iOS';
  else if (/Mac OS X/.test(s)) os = 'macOS';
  else if (/Linux/.test(s)) os = 'Linux';
  return os ? `${browser} · ${os}` : browser;
}

export function normalizeSearch(value = '') {
  return String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function getConversationMeta(conv, currentUserId) {
  if (!conv) return { title: '', subtitle: '', avatarUrl: '', isGroup: false, handle: '', online: false };
  if (conv.type === 'group') {
    const count = conv.members?.length || 0;
    return { title: conv.name || 'Equipo', subtitle: `${count} miembro${count === 1 ? '' : 's'}`, avatarUrl: conv.avatarUrl || '', isGroup: true, handle: `@${conv.name ? String(conv.name).toLowerCase().replace(/\s+/g, '') : 'equipo'}`, online: false };
  }
  const other = conv.otherUser;
  if (!other) {
    return { title: 'Usuario eliminado', subtitle: 'Cuenta no disponible', avatarUrl: '', isGroup: false, handle: '@desconocido', online: false };
  }
  const online = other.status === 'online';
  return {
    title: other.fullName,
    subtitle: online ? 'En línea' : formatLastSeen(other.lastSeen, 'offline'),
    avatarUrl: other.avatarUrl || '',
    isGroup: false,
    handle: `@${other.username}`,
    online,
  };
}

export function previewText(message, currentUserId, conversation) {
  if (!conversation) return '';
  if (!message) return 'Sin mensajes aún';
  const mine = message.sender?._id === currentUserId;
  let body = '';
  if (message.deletedForAll || message.type === 'deleted') body = '🚫 Mensaje eliminado';
  else if (message.type === 'audio') {
    const at = message.attachments?.[0];
    body = `🎵 Mensaje de voz${at?.duration ? ` (${formatDuration(at.duration)})` : ''}${message.text ? ` · ${message.text}` : ''}`;
  } else if (message.type === 'image') {
    const n = (message.attachments || []).filter((a) => a.category === 'imagen' && !a.removed).length;
    body = `🖼️ ${n > 1 ? `${n} imágenes` : 'Imagen'}${message.text ? ` · ${message.text}` : ''}`;
  } else if (message.type === 'file') {
    const first = (message.attachments || []).find((a) => a && a.category !== 'imagen');
    const n = (message.attachments || []).length;
    body = `📎 ${first?.originalName || (n > 1 ? `${n} archivos` : 'Archivo')}${message.text ? ` · ${message.text}` : ''}`;
  } else body = message.text || '';
  if (conversation.type === 'group' && !mine && message.sender?.fullName) {
    const first = message.sender.fullName.split(' ')[0];
    return `${first}: ${body}`;
  }
  if (mine) return `Tú: ${body}`;
  return body;
}
