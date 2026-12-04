const SESSION_STORAGE_KEY = 'focusledger.sessionToken';
let memorySessionToken: string | null = null;
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://digital-system-feky.onrender.com'
).replace(/\/+$/, '');

function resolveApiUrl(path: string): string {
  if (!API_BASE_URL || /^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function setMemorySessionToken(token: string | null): void {
  memorySessionToken = token;
  try {
    if (token) window.sessionStorage.setItem(SESSION_STORAGE_KEY, token);
    else window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // The HttpOnly cookie still supports browsers that disable web storage.
  }
}

export function getMemorySessionToken(): string | null {
  if (memorySessionToken) return memorySessionToken;
  try {
    memorySessionToken = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    memorySessionToken = null;
  }
  return memorySessionToken;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('X-Requested-With', 'FocusLedger');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const sessionToken = getMemorySessionToken();
  if (sessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }

  const res = await fetch(resolveApiUrl(path), {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) message = errBody.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export async function apiDownloadBlob(path: string, filename: string): Promise<void> {
  const headers = new Headers();
  headers.set('X-Requested-With', 'FocusLedger');
  const sessionToken = getMemorySessionToken();
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }
  const res = await fetch(resolveApiUrl(path), {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to download report.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
