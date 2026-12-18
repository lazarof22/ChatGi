export class ApiError extends Error {
  constructor(message, status, code, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/**
 * Cliente REST central. Las cookies httpOnly viajan automáticamente (same-origin / proxy de Vite).
 */
export async function api(path, { method = 'GET', body, formData, signal, headers = {}, silent401 = false } = {}) {
  const opts = { method, credentials: 'include', headers: { ...headers }, signal };
  if (formData) {
    opts.body = formData;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${path}`, opts);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('No se pudo conectar con el servidor. Verifica la red LAN.', 0, 'NETWORK');
  }
  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!res.ok) {
    const err = new ApiError(data?.message || `Error del servidor (${res.status}).`, res.status, data?.code, data);
    if (res.status === 401 && !silent401 && data?.code !== 'BAD_PASSWORD' && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
      window.dispatchEvent(new CustomEvent('chatgi:unauthorized', { detail: { code: data?.code, message: data?.message } }));
    }
    throw err;
  }
  return data;
}

export const get = (path, opts) => api(path, { ...opts, method: 'GET' });
export const post = (path, body, opts) => api(path, { ...opts, method: 'POST', body });
export const put = (path, body, opts) => api(path, { ...opts, method: 'PUT', body });
export const patch = (path, body, opts) => api(path, { ...opts, method: 'PATCH', body });
export const del = (path, opts) => api(path, { ...opts, method: 'DELETE' });
