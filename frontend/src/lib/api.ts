const BASE = "/api";

export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const get = <T = any>(p: string) => api<T>(p);
export const post = <T = any>(p: string, body?: any) => api<T>(p, { method: "POST", body: body ? JSON.stringify(body) : undefined });
export const put = <T = any>(p: string, body?: any) => api<T>(p, { method: "PUT", body: body ? JSON.stringify(body) : undefined });
export const del = <T = any>(p: string) => api<T>(p, { method: "DELETE" });
