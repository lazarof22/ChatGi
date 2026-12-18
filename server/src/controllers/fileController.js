import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import Busboy from 'busboy';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { Attachment } from '../models/Attachment.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import {
  analyzeFile, sanitizeFilename, finalizeChunkedUpload, abortUpload, attachmentAbsolutePath, isInlineSafe,
} from '../services/fileService.js';
import { serializeAttachment, idOf } from '../utils/serializers.js';
import { HttpError, asyncHandler } from '../utils/asyncHandler.js';

function validateConversationAccess(conversationId, userId) {
  if (!mongoose.isValidObjectId(conversationId)) throw new HttpError(400, 'Conversación inválida.');
}

export const initUpload = asyncHandler(async (req, res) => {
  const userId = req.userId;
  const filename = sanitizeFilename(req.body.filename || 'archivo');
  const mimeType = String(req.body.mimeType || 'application/octet-stream').slice(0, 160);
  const size = Number(req.body.size);
  const conversationId = String(req.body.conversationId || '');
  const duration = Math.max(0, Number(req.body.duration) || 0);
  if (!Number.isFinite(size) || size < 0 || !Number.isSafeInteger(Math.trunc(size))) {
    throw new HttpError(422, 'Tamaño de archivo inválido.');
  }
  if (size > 80 * 1024 * 1024 * 1024) throw new HttpError(422, 'El archivo supera el máximo soportado por el sistema (80 GB).');
  validateConversationAccess(conversationId, userId);
  const conv = await Conversation.findById(conversationId);
  if (!conv) throw new HttpError(404, 'Conversación no encontrada.');
  if (!conv.members.map(idOf).includes(String(userId))) throw new HttpError(403, 'No perteneces a esta conversación.');

  const chunkSize = config.chunkSize;
  const totalChunks = Math.max(1, Math.ceil(size / chunkSize));
  if (totalChunks > 50000) throw new HttpError(422, 'El archivo requiere demasiados fragmentos. Aumenta CHUNK_SIZE en el servidor.');
  const att = await Attachment.create({
    filename,
    mimeType,
    size: Math.trunc(size),
    duration,
    category: 'otro',
    uploadedBy: userId,
    conversation: conv._id,
    uploadStatus: 'uploading',
    uploadMode: 'chunks',
    totalChunks,
    chunkSize,
    receivedChunks: [],
    ext: '',
  });
  await fsp.mkdir(path.join(config.chunksDir, String(att._id)), { recursive: true });
  res.status(201).json({
    fileId: String(att._id),
    chunkSize,
    totalChunks,
    receivedChunks: [],
    uploaded: [],
    size: att.size,
  });
});

export const uploadChunk = asyncHandler(async (req, res) => {
  const userId = req.userId;
  const att = await Attachment.findById(req.params.id);
  if (!att) throw new HttpError(404, 'Subida no encontrada.');
  if (String(att.uploadedBy) !== String(userId)) throw new HttpError(403, 'Esta subida no te pertenece.');
  if (att.uploadMode !== 'chunks') throw new HttpError(400, 'Esta subida no usa fragmentos.');
  if (att.uploadStatus === 'complete') {
    return res.json({ fileId: String(att._id), complete: true, uploadedChunks: att.totalChunks, totalChunks: att.totalChunks, file: serializeAttachment(att) });
  }
  if (att.uploadStatus !== 'uploading') throw new HttpError(409, 'La subida fue cancelada.');
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index >= att.totalChunks) throw new HttpError(400, 'Índice de fragmento inválido.');
  const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const expected = index < att.totalChunks - 1 ? att.chunkSize : att.size - att.chunkSize * (att.totalChunks - 1);
  if (buf.length !== expected) {
    throw new HttpError(400, `Tamaño de fragmento inválido: se esperaban ${expected} bytes y se recibieron ${buf.length}.`);
  }
  const chunkDir = path.join(config.chunksDir, String(att._id));
  await fsp.mkdir(chunkDir, { recursive: true });
  await fsp.writeFile(path.join(chunkDir, `${index}.part`), buf);
  await Attachment.updateOne({ _id: att._id }, { $addToSet: { receivedChunks: index } });
  const fresh = await Attachment.findById(att._id);
  let complete = false;
  let finalAtt = fresh;
  if (fresh.receivedChunks.length >= fresh.totalChunks) {
    finalAtt = await finalizeChunkedUpload(fresh._id);
    complete = finalAtt.uploadStatus === 'complete';
  }
  res.json({
    fileId: String(att._id),
    chunkIndex: index,
    uploadedChunks: fresh.receivedChunks.length,
    totalChunks: fresh.totalChunks,
    receivedChunks: fresh.receivedChunks,
    complete,
    file: complete ? serializeAttachment(finalAtt) : null,
  });
});

export const getUploadStatus = asyncHandler(async (req, res) => {
  const att = await Attachment.findById(req.params.id);
  if (!att) throw new HttpError(404, 'Subida no encontrada.');
  if (String(att.uploadedBy) !== String(req.userId)) throw new HttpError(403, 'Esta subida no te pertenece.');
  res.json({
    fileId: String(att._id),
    uploadStatus: att.uploadStatus,
    uploadMode: att.uploadMode,
    chunkSize: att.chunkSize || config.chunkSize,
    totalChunks: att.totalChunks,
    size: att.size,
    receivedChunks: att.uploadStatus === 'uploading' ? att.receivedChunks || [] : [],
    complete: att.uploadStatus === 'complete',
    completeChunks: [...(att.receivedChunks || [])].sort((a, b) => a - b),
    file: att.uploadStatus === 'complete' ? serializeAttachment(att) : null,
  });
});

export const cancelUpload = asyncHandler(async (req, res) => {
  const att = await Attachment.findById(req.params.id);
  if (!att) throw new HttpError(404, 'Subida no encontrada.');
  if (String(att.uploadedBy) !== String(req.userId)) throw new HttpError(403, 'Esta subida no te pertenece.');
  if (att.uploadStatus === 'uploading') await abortUpload(att);
  res.json({ ok: true });
});

/**
 * POST /api/files/upload -> subida directa en streaming con busboy (sin cargar el archivo en memoria).
 */
export const streamUpload = asyncHandler(async (req, res) => {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.startsWith('multipart/form-data')) {
    throw new HttpError(400, 'Debes enviar el archivo como multipart/form-data.');
  }
  const result = await new Promise((resolve, reject) => {
    let busboy;
    try {
      busboy = Busboy({ headers: req.headers, limits: { files: 1, fields: 10 } });
    } catch {
      return reject(new HttpError(400, 'Formato de subida inválido.'));
    }
    const fields = {};
    let fileInfo = null;
    let fileTooLarge = false;
    let fileCount = 0;

    busboy.on('field', (name, val) => {
      if (['conversationId', 'duration'].includes(name)) fields[name] = val;
    });
    busboy.on('file', (name, stream, info) => {
      fileCount += 1;
      if (fileCount > 1) {
        stream.resume();
        return;
      }
      const tmpName = `stream-${crypto.randomUUID()}.part`;
      const tmpPath = path.join(config.tmpDir, tmpName);
      const ws = fs.createWriteStream(tmpPath);
      stream.on('limit', () => {
        fileTooLarge = true;
        ws.destroy();
      });
      const done = new Promise((res, rej) => {
        stream.on('error', rej);
        ws.on('error', rej);
        ws.on('finish', res);
        stream.pipe(ws);
      });
      fileInfo = { tmpPath, originalName: sanitizeFilename(info.filename || 'archivo'), declaredMime: String(info.mimeType || 'application/octet-stream'), done };
      done.catch(() => {});
    });
    busboy.on('error', (err) => reject(new HttpError(400, `No se pudo leer el archivo: ${err.message}`)));
    busboy.on('close', () => resolve({ fields, fileInfo, fileTooLarge, fileCount }));
    req.pipe(busboy);
  });

  const { fields, fileInfo, fileTooLarge, fileCount } = result;
  try {
    if (fileTooLarge) throw new HttpError(413, 'El archivo supera el límite permitido.');
    if (!fileCount || !fileInfo) throw new HttpError(400, 'No se recibió ningún archivo.');
    await fileInfo.done;
    const conversationId = String(fields.conversationId || '');
    if (!mongoose.isValidObjectId(conversationId)) throw new HttpError(422, 'conversationId es obligatorio.');
    const conv = await Conversation.findById(conversationId);
    if (!conv) throw new HttpError(404, 'Conversación no encontrada.');
    if (!conv.members.map(idOf).includes(String(req.userId))) throw new HttpError(403, 'No perteneces a esta conversación.');
    const att = new Attachment({ uploadedBy: req.userId, conversation: conv._id });
    const finalRel = `files/${att._id}`;
    const finalAbs = path.join(config.uploadsDir, finalRel);
    await fsp.mkdir(config.filesDir, { recursive: true });
    await fsp.rename(fileInfo.tmpPath, finalAbs);
    const stat = await fsp.stat(finalAbs);
    const meta = await analyzeFile(finalAbs, fileInfo.originalName, fileInfo.declaredMime);
    Object.assign(att, {
      ...meta,
      storedName: String(att._id),
      storagePath: finalRel,
      size: stat.size,
      duration: Math.max(0, Number(fields.duration) || 0),
      uploadStatus: 'complete',
      uploadMode: 'stream',
      totalChunks: 1,
      chunkSize: stat.size,
      receivedChunks: [0],
    });
    await att.save();
    res.status(201).json({ file: serializeAttachment(att) });
  } catch (err) {
    if (fileInfo?.tmpPath) await fsp.rm(fileInfo.tmpPath, { force: true }).catch(() => {});
    throw err;
  }
});

export const downloadFile = asyncHandler(async (req, res) => {
  const att = await Attachment.findById(req.params.id);
  if (!att || att.removed || att.uploadStatus !== 'complete' || !att.storagePath) {
    throw new HttpError(404, 'Archivo no disponible o eliminado.');
  }
  const isAdmin = req.user.role === 'admin';
  if (!isAdmin) {
    let allowed = String(att.uploadedBy) === String(req.userId);
    const convId = att.conversation || null;
    if (convId) {
      const conv = await Conversation.findById(convId, 'members');
      if (conv && conv.members.map(idOf).includes(String(req.userId))) allowed = true;
    }
    if (att.message) {
      const msg = await Message.findById(att.message, 'conversation deletedForAll deletedFor sender');
      if (msg) {
        const hidden = msg.deletedForAll || (msg.deletedFor || []).map(idOf).includes(String(req.userId));
        if (hidden) allowed = false;
        else if (!allowed) {
          const conv = await Conversation.findById(msg.conversation, 'members');
          if (conv && conv.members.map(idOf).includes(String(req.userId))) allowed = true;
        }
      }
    }
    if (!allowed) throw new HttpError(403, 'No tienes permiso para acceder a este archivo.');
  }

  const abs = attachmentAbsolutePath(att);
  let stat;
  try {
    stat = await fsp.stat(abs);
  } catch {
    throw new HttpError(404, 'El archivo físico no existe en el servidor.');
  }

  const wantsInline = req.query.inline === '1' && req.query.download !== '1';
  const safeInline = wantsInline && isInlineSafe(att);
  const disposition = safeInline ? 'inline' : 'attachment';
  const asciiName = String(att.filename || 'archivo').replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const headers = {
    'Content-Type': safeInline ? att.mimeType : 'application/octet-stream',
    'Content-Disposition': `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(att.filename || 'archivo')}`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  if (safeInline) headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (!match) {
      res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
      return;
    }
    let start = match[1] === '' ? null : Number(match[1]);
    let end = match[2] === '' ? null : Number(match[2]);
    if (start === null && end === null) {
      res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
      return;
    }
    if (start === null) {
      const suffix = end;
      start = Math.max(0, stat.size - suffix);
      end = stat.size - 1;
    } else if (end === null || end >= stat.size) {
      end = stat.size - 1;
    }
    if (start > end || start >= stat.size) {
      res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
      return;
    }
    res.status(206);
    headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    headers['Content-Length'] = end - start + 1;
    res.set(headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(abs, { start, end });
    stream.on('error', () => res.destroy());
    return stream.pipe(res);
  }

  headers['Content-Length'] = stat.size;
  res.set(headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(abs);
  stream.on('error', () => res.destroy());
  return stream.pipe(res);
});
