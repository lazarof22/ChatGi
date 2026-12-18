import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { finished } from 'node:stream/promises';
import Busboy from 'busboy';
import { fileTypeFromFile } from 'file-type';
import { config } from '../config.js';
import { Attachment } from '../models/Attachment.js';
import { HttpError } from '../utils/asyncHandler.js';

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif', 'tiff', 'ico', 'heic']);
const VIDEO_EXTS = new Set(['mp4', 'mkv', 'mov', 'avi', 'wmv', 'webm', 'flv', 'm4v', 'mpeg', 'mpg', '3gp', 'ts']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'flac', 'wma', 'amr', 'weba']);
const DOC_EXTS = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'rtf', 'odt', 'ods', 'odp', 'md', 'json', 'xml', 'log', 'tex',
]);
const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso']);
export const DANGEROUS_EXTS = new Set([
  'exe', 'bat', 'cmd', 'com', 'msi', 'scr', 'ps1', 'vbs', 'vbe', 'js', 'mjs', 'cjs', 'jar', 'dll', 'sh', 'reg', 'lnk', 'hta', 'wsf', 'cpl', 'pif', 'apk', 'gadget', 'application', 'vb', 'jse',
]);
const EXECUTABLE_MIMES = new Set([
  'application/x-msdownload', 'application/x-dosexec', 'application/x-msdos-program', 'application/x-ms-installer',
  'application/vnd.microsoft.portable-executable', 'application/x-executable', 'application/x-sh', 'text/x-shellscript',
  'application/java-archive', 'application/x-ms-shortcut', 'application/x-bat', 'application/x-msi', 'application/vnd.android.package-archive',
]);

const MIME_BY_EXT = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml',
  mp4: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime', avi: 'video/x-msvideo',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/opus', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', weba: 'audio/webm',
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown', json: 'application/json', xml: 'application/xml',
  zip: 'application/zip', rar: 'application/vnd.rar', '7z': 'application/x-7z-compressed', tar: 'application/x-tar', gz: 'application/gzip',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  exe: 'application/x-msdownload', bat: 'application/x-bat', cmd: 'application/x-msdos-program', js: 'text/javascript', msi: 'application/x-msi', apk: 'application/vnd.android.package-archive',
};

export function sanitizeFilename(name = 'archivo') {
  let clean = String(name).replace(/\\/g, '/').split('/').pop() || 'archivo';
  clean = clean.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').trim();
  if (!clean || clean === '.' || clean === '..') clean = 'archivo';
  if (clean.length > 180) {
    const ext = path.extname(clean).slice(0, 20);
    clean = clean.slice(0, 180 - ext.length) + ext;
  }
  return clean;
}

export function getExt(filename = '') {
  const base = sanitizeFilename(filename);
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return '';
  return base.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
}

export function classifyFile(ext = '', mime = '', detectedMime = '', detectedExt = '') {
  const e = String(ext || '').toLowerCase();
  const de = String(detectedExt || '').toLowerCase();
  const m = String(mime || '').toLowerCase();
  const dm = String(detectedMime || '').toLowerCase();

  if (DANGEROUS_EXTS.has(e) || DANGEROUS_EXTS.has(de) || EXECUTABLE_MIMES.has(dm) || EXECUTABLE_MIMES.has(m)) return 'ejecutable';
  const effectiveMime = dm || m;
  const effectiveExt = de || e;
  // Las notas de voz de MediaRecorder (Chrome/Edge: audio/webm; Safari: audio/mp4) contienen un
  // contenedor WebM/MP4 que file-type identifica como video/*. Si el cliente declara audio/*,
  // se respeta esa categoría para que el mensaje se trate como nota de voz y no como archivo/video.
  const declaredAudio = m.startsWith('audio/') || AUDIO_EXTS.has(e);
  const ambiguousVideoContainer = ['video/webm', 'video/mp4', 'video/ogg', 'application/ogg', ''].includes(dm);
  if (declaredAudio && ambiguousVideoContainer) return 'audio';
  if (effectiveMime.startsWith('image/') && IMAGE_EXTS.has(effectiveExt || e) && e !== 'svg') return 'imagen';
  if (IMAGE_EXTS.has(e) && !m) return 'imagen';
  // Un .webm declarado como audio nunca debe tratarse como video.
  if (e === 'webm' && m.startsWith('audio/')) return 'audio';
  if (effectiveMime.startsWith('video/') || VIDEO_EXTS.has(effectiveExt)) return 'video';
  if (effectiveMime.startsWith('audio/') || AUDIO_EXTS.has(effectiveExt)) return 'audio';
  if (ARCHIVE_EXTS.has(e) || ARCHIVE_EXTS.has(de) || dm.includes('zip') || dm.includes('rar') || dm.includes('7z')) return 'comprimido';
  if (DOC_EXTS.has(e) || DOC_EXTS.has(de) || dm === 'application/pdf' || dm.startsWith('text/') || dm.includes('word') || dm.includes('excel') || dm.includes('sheet') || dm.includes('presentation') || dm.includes('opendocument')) return 'documento';
  return 'otro';
}

export async function analyzeFile(filePath, originalName, declaredMime = '') {
  const filename = sanitizeFilename(originalName);
  const ext = getExt(filename);
  let detected = null;
  try {
    detected = await fileTypeFromFile(filePath);
  } catch {
    detected = null;
  }
  const detectedMime = detected?.mime || '';
  const detectedExt = detected?.ext || '';
  const declared = String(declaredMime || '').split(';')[0].trim().toLowerCase();
  let mimeType = declared && declared !== 'application/octet-stream' ? declaredMime : MIME_BY_EXT[ext] || detectedMime || 'application/octet-stream';
  // WebM/MP4 con audio únicamente se detectan como video/*; si el cliente declaró audio/*, conservar su MIME.
  const audioInVideoContainer = declared.startsWith('audio/') && ['video/webm', 'video/mp4', 'video/ogg', 'application/ogg'].includes(detectedMime);
  if (audioInVideoContainer) mimeType = declared;
  else if (detectedMime) mimeType = detectedMime;
  // Un SVG se trata como archivo no visualizable para evitar ejecución de scripts.
  if (ext === 'svg' || detectedMime === 'image/svg+xml') {
    mimeType = 'image/svg+xml';
  }
  const category = classifyFile(ext, declaredMime || MIME_BY_EXT[ext] || '', detectedMime, detectedExt);
  const risky = category === 'ejecutable';
  const spoofedExtension = Boolean(detectedExt && ext && detectedExt !== ext && !(detectedExt === 'jpg' && ext === 'jpeg') && !(detectedExt === 'mp4' && ext === 'm4v'));
  return { filename, ext: ext || detectedExt, mimeType, detectedMime, category, risky, spoofedExtension };
}

export function isInlineSafe(att) {
  const mime = String(att.mimeType || '').toLowerCase();
  if (att.risky || att.category === 'ejecutable') return false;
  if (mime === 'image/svg+xml' || mime.includes('html') || mime.includes('xml') || mime.includes('javascript')) return false;
  if (mime.startsWith('image/')) return ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/bmp', 'image/x-icon'].includes(mime);
  if (mime.startsWith('audio/') || mime.startsWith('video/')) return true;
  if (mime === 'application/pdf') return true;
  return false;
}

export function attachmentAbsolutePath(att) {
  if (!att?.storagePath) return '';
  return path.join(config.uploadsDir, att.storagePath);
}

const finalizeLocks = new Map();

/**
 * Une los fragmentos en streaming (sin cargar el archivo en memoria) y completa el Attachment.
 */
export async function finalizeChunkedUpload(attachmentId) {
  const key = String(attachmentId);
  if (finalizeLocks.has(key)) return finalizeLocks.get(key);
  const work = (async () => {
    const att = await Attachment.findById(attachmentId);
    if (!att) throw new HttpError(404, 'Archivo no encontrado.');
    if (att.uploadStatus === 'complete') return att;
    if (att.uploadStatus !== 'uploading') throw new HttpError(409, 'La subida fue cancelada.');
    const chunkDir = path.join(config.chunksDir, key);
    const finalRel = `files/${key}`;
    const finalAbs = path.join(config.uploadsDir, finalRel);
    await fsp.mkdir(config.filesDir, { recursive: true });

    const ws = fs.createWriteStream(finalAbs, { flags: 'w' });
    try {
      for (let i = 0; i < att.totalChunks; i += 1) {
        const partPath = path.join(chunkDir, `${i}.part`);
        const rs = fs.createReadStream(partPath);
        for await (const buf of rs) {
          if (!ws.write(buf)) await once(ws, 'drain');
        }
      }
      ws.end();
      await finished(ws);
    } catch (err) {
      ws.destroy();
      await fsp.rm(finalAbs, { force: true }).catch(() => {});
      throw err;
    }

    const stat = await fsp.stat(finalAbs);
    const meta = await analyzeFile(finalAbs, att.filename, att.mimeType);
    att.storedName = key;
    att.storagePath = finalRel;
    att.size = stat.size;
    att.filename = meta.filename;
    att.mimeType = meta.mimeType;
    att.detectedMime = meta.detectedMime;
    att.ext = meta.ext;
    att.category = meta.category;
    att.risky = meta.risky;
    att.spoofedExtension = meta.spoofedExtension;
    att.uploadStatus = 'complete';
    await att.save();
    await fsp.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
    return att;
  })();
  finalizeLocks.set(key, work);
  try {
    return await work;
  } finally {
    finalizeLocks.delete(key);
  }
}

export async function abortUpload(att) {
  if (!att || att.uploadStatus !== 'uploading') return;
  att.uploadStatus = 'aborted';
  await att.save();
  await fsp.rm(path.join(config.chunksDir, String(att._id)), { recursive: true, force: true }).catch(() => {});
}

/**
 * Elimina el contenido físico de un archivo solo si ya no quedan referencias activas.
 */
export async function removePhysicalFileIfUnused(storagePath) {
  if (!storagePath) return;
  const remaining = await Attachment.countDocuments({ storagePath, removed: { $ne: true }, uploadStatus: 'complete' });
  if (remaining === 0) {
    await fsp.rm(path.join(config.uploadsDir, storagePath), { force: true }).catch(() => {});
  }
}

/**
 * Recibe una imagen (avatar de usuario o de grupo) vía multipart/form-data usando busboy.
 */
export function receiveImageUpload(req, { subdir, prefix, maxBytes = config.maxAvatarBytes }) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.startsWith('multipart/form-data')) {
      return reject(new HttpError(400, 'Debes enviar una imagen en formato multipart/form-data.'));
    }
    let busboy;
    try {
      busboy = Busboy({ headers: req.headers, limits: { files: 1, fileSize: maxBytes, fields: 5 } });
    } catch {
      return reject(new HttpError(400, 'Formato de subida inválido.'));
    }
    const destDir = path.join(config.uploadsDir, subdir);
    fs.mkdirSync(destDir, { recursive: true });
    let filePromise = null;
    let fileTooLarge = false;
    let fileCount = 0;

    busboy.on('file', (fieldname, stream, info) => {
      fileCount += 1;
      if (fileCount > 1) {
        stream.resume();
        return;
      }
      const tmpPath = path.join(config.tmpDir, `img-${crypto.randomUUID()}.tmp`);
      filePromise = (async () => {
        const ws = fs.createWriteStream(tmpPath);
        stream.on('limit', () => {
          fileTooLarge = true;
          ws.destroy();
        });
        try {
          await new Promise((res, rej) => {
            stream.on('error', rej);
            ws.on('error', rej);
            ws.on('finish', res);
            stream.pipe(ws);
          });
        } catch (err) {
          await fsp.rm(tmpPath, { force: true }).catch(() => {});
          throw err;
        }
        return { tmpPath, originalName: info.filename || 'avatar', declaredMime: info.mimeType || '' };
      })();
      filePromise.catch(() => {});
    });

    busboy.on('error', (err) => reject(new HttpError(400, `No se pudo leer la imagen: ${err.message}`)));
    busboy.on('close', async () => {
      try {
        if (!filePromise) return reject(new HttpError(400, 'No se recibió ninguna imagen.'));
        const file = await filePromise;
        if (fileTooLarge) {
          await fsp.rm(file.tmpPath, { force: true }).catch(() => {});
          return reject(new HttpError(413, `La imagen supera el límite de ${Math.round(maxBytes / (1024 * 1024))} MB.`));
        }
        let detected;
        try {
          detected = await fileTypeFromFile(file.tmpPath);
        } catch {
          detected = null;
        }
        const allowed = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
        if (!detected || !allowed[detected.mime] || !String(file.declaredMime).startsWith('image/')) {
          await fsp.rm(file.tmpPath, { force: true }).catch(() => {});
          return reject(new HttpError(400, 'El archivo debe ser una imagen válida (JPG, PNG, WEBP o GIF).'));
        }
        const finalName = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${allowed[detected.mime]}`;
        await fsp.rename(file.tmpPath, path.join(destDir, finalName));
        resolve({ url: `/uploads/${subdir}/${finalName}`, filename: finalName, mimeType: detected.mime });
      } catch (err) {
        reject(err instanceof HttpError ? err : new HttpError(500, 'No se pudo guardar la imagen.'));
      }
    });
    req.pipe(busboy);
  });
}

export function safeUnlinkUploadUrl(url) {
  if (!url || !url.startsWith('/uploads/')) return;
  const rel = url.replace(/^\/uploads\//, '');
  const abs = path.resolve(config.uploadsDir, rel);
  if (!abs.startsWith(path.resolve(config.uploadsDir))) return;
  fsp.rm(abs, { force: true }).catch(() => {});
}
