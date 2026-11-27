const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'apc_sr_token';

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t) => {
    try {
      localStorage.setItem(TOKEN_KEY, t);
    } catch {
      /* storage unavailable */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

function qs(params) {
  if (!params) return '';
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries).toString()}` : '';
}

async function request(method, path, { body, params, raw, formData } = {}) {
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(`${API_URL}${path}${qs(params)}`, {
      method,
      headers: {
        ...(formData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData || (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the Situation Room server. Check your connection and try again.');
  }
  if (res.status === 401 && path !== '/auth/login') onUnauthorized();
  if (raw && res.ok) return res;
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error?.message || `Request failed (${res.status})`, data?.error?.details);
  return data;
}

export const api = {
  get: (path, params) => request('GET', path, { params }),
  post: (path, body) => request('POST', path, { body }),
  put: (path, body) => request('PUT', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  del: (path) => request('DELETE', path),
  upload: (path, file, params) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('POST', path, { formData: fd, params });
  },
  /** Downloads an authenticated file (CSV / PDF) and saves it via the browser. */
  download: async (path, params, fallbackName = 'download') => {
    const res = await request('GET', path, { params, raw: true });
    const blob = await res.blob();
    const cd = res.headers.get('content-disposition') || '';
    const name = /filename="?([^"]+)"?/.exec(cd)?.[1] || fallbackName;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
  /** Fetches an authenticated PDF and opens it in a new tab for viewing / printing. */
  openPdf: async (path, params) => {
    const win = window.open('', '_blank');
    const res = await request('GET', path, { params: { ...params, inline: 1 }, raw: true });
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url;
    else window.location.href = url;
  },
};

export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
