import { api } from './api.js';

/** Inicia una sesión de subida por fragmentos reanudable. */
export async function createUpload(file, conversationId, duration = 0) {
  const data = await api('/files/init', {
    method: 'POST',
    body: {
      filename: file.name || 'archivo',
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      conversationId,
      duration,
    },
  });
  return {
    fileId: data.fileId,
    chunkSize: data.chunkSize,
    totalChunks: data.totalChunks,
    received: new Set(data.receivedChunks || []),
    uploadedBytes: 0,
  };
}

function chunkLength(upload, index, totalSize) {
  if (index < upload.totalChunks - 1) return upload.chunkSize;
  return Math.max(0, totalSize - upload.chunkSize * (upload.totalChunks - 1));
}

/**
 * Reanuda (o completa) la subida de un archivo. Consulta al servidor qué fragmentos ya llegaron,
 * por lo que es seguro reintentar tras una caída de red o recargar la página.
 */
export async function resumeUpload(upload, file, { signal, onProgress } = {}) {
  const notify = (p) => {
    if (onProgress) onProgress(Math.max(0, Math.min(1, p)));
  };
  let status;
  try {
    status = await api(`/files/${upload.fileId}/upload-status`, { signal });
  } catch (err) {
    if (err?.status === 404) {
      // La sesión expiró en el servidor: reiniciar desde cero.
      const fresh = await createUpload(file, upload.conversationId, upload.duration || 0);
      Object.assign(upload, { ...fresh, conversationId: upload.conversationId, duration: upload.duration || 0, received: new Set() });
      status = { uploadStatus: 'uploading', chunkSize: upload.chunkSize, totalChunks: upload.totalChunks, receivedChunks: [] };
    } else {
      throw err;
    }
  }
  if (status.complete && status.file) {
    notify(1);
    return status.file;
  }
  if (status.uploadStatus === 'aborted') throw new Error('La subida fue cancelada.');
  upload.chunkSize = status.chunkSize || upload.chunkSize || 5 * 1024 * 1024;
  upload.totalChunks = status.totalChunks || Math.max(1, Math.ceil(file.size / upload.chunkSize));
  const received = new Set(status.receivedChunks || []);
  upload.received = received;
  let uploadedBytes = 0;
  for (const i of received) uploadedBytes += chunkLength(upload, i, file.size);
  notify(file.size === 0 ? 0 : uploadedBytes / file.size);

  for (let i = 0; i < upload.totalChunks; i += 1) {
    if (received.has(i)) continue;
    if (signal?.aborted) {
      const err = new Error('Subida cancelada.');
      err.name = 'AbortError';
      throw err;
    }
    const start = i * upload.chunkSize;
    const end = Math.min(file.size, start + upload.chunkSize);
    const blob = file.slice(start, end);
    let res;
    try {
      res = await fetch(`/api/files/${upload.fileId}/chunks/${i}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: blob,
        signal,
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new Error('Se perdió la conexión durante la subida. Pulsa reintentar para reanudar.');
    }
    let data = null;
    const text = await res.text();
    if (text) {
      try { data = JSON.parse(text); } catch { data = { message: text }; }
    }
    if (!res.ok) {
      if (res.status === 401) window.dispatchEvent(new CustomEvent('chatgi:unauthorized', { detail: { code: data?.code, message: data?.message } }));
      throw new Error(data?.message || `Error al subir el fragmento ${i + 1}.`);
    }
    uploadedBytes += blob.size;
    notify(file.size === 0 ? 1 : uploadedBytes / file.size);
    if (data?.complete && data.file) {
      notify(1);
      return data.file;
    }
  }
  const final = await api(`/files/${upload.fileId}/upload-status`, { signal });
  if (final.complete && final.file) {
    notify(1);
    return final.file;
  }
  throw new Error('La subida no se completó. Pulsa reintentar para reanudar.');
}

export async function cancelServerUpload(fileId) {
  if (!fileId) return;
  try {
    await api(`/files/${fileId}/upload`, { method: 'DELETE', silent401: true });
  } catch {
    // ignorar
  }
}
