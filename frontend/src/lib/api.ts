/**
 * SafeSphere API client.
 *
 * All data comes from the FastAPI backend (proxied at /api in development,
 * or VITE_API_BASE in production). No mock responses live in the frontend.
 * The sign-in token is kept in localStorage and sent as a Bearer token.
 */
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") || "";
const BASE = API_BASE ? `${API_BASE}/api` : "/api";
const TOKEN_KEY = "safesphere.token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage can be unavailable in private mode */
  }
}

/** Add the access token to a same-API media URL used by <img>, <video> or links. */
export function withToken(url?: string | null): string {
  if (!url) return "";
  const token = getToken();
  if (!url.startsWith("/api/") || !token) return url;
  return `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`;
}

async function parseError(res: Response): Promise<Error> {
  const text = await res.text().catch(() => "");
  let message = text || res.statusText || `Request failed (${res.status})`;
  try {
    const data = JSON.parse(text);
    if (data?.detail) message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    else if (data?.error) message = data.error;
  } catch {
    /* keep raw text */
  }
  return new Error(message);
}

export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...opts,
      headers: {
        ...(isForm ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {}),
      },
    });
  } catch {
    throw new Error("Cannot reach the SafeSphere API. Check that the backend is running.");
  }
  if (res.status === 401 && getToken() && !path.startsWith("/auth/login")) {
    window.dispatchEvent(new CustomEvent("safesphere:unauthorized"));
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const get = <T = any>(p: string) => api<T>(p);
export const post = <T = any>(p: string, body?: any) => api<T>(p, { method: "POST", body: body !== undefined ? JSON.stringify(body) : undefined });
export const put = <T = any>(p: string, body?: any) => api<T>(p, { method: "PUT", body: body !== undefined ? JSON.stringify(body) : undefined });
export const patch = <T = any>(p: string, body?: any) => api<T>(p, { method: "PATCH", body: body !== undefined ? JSON.stringify(body) : undefined });
export const del = <T = any>(p: string) => api<T>(p, { method: "DELETE" });

export function upload<T = any>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", BASE + path);
    const token = getToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data: any = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        /* non-JSON error body */
      }
      if (xhr.status === 401) window.dispatchEvent(new CustomEvent("safesphere:unauthorized"));
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else reject(new Error(data?.detail || data?.error || xhr.responseText || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check the backend connection."));
    xhr.send(form);
  });
}

/** Download a backend file (report, export) with the auth header and save it. */
export async function download(path: string, filename: string): Promise<void> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new Error("Cannot reach the SafeSphere API. Check that the backend is running.");
  }
  if (!res.ok) throw await parseError(res);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
