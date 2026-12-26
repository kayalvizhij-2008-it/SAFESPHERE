const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") || "";
const BASE = API_BASE ? `${API_BASE}/api` : "/api";

async function parseError(res: Response): Promise<Error> {
  const text = await res.text().catch(() => "");
  let message = text || res.statusText || `Request failed (${res.status})`;
  try {
    const data = JSON.parse(text);
    if (data?.detail) {
      message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } else if (data?.error) {
      message = data.error;
    }
  } catch {
    /* keep raw text */
  }
  return new Error(message);
}

export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  const res = await fetch(BASE + path, {
    ...opts,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(opts.headers || {}),
    },
  });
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

/** Upload a multipart form. Optional progress callback gets 0-100. */
export function upload<T = any>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", BASE + path);
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data: any = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
      } else {
        const msg = data?.detail || data?.error || xhr.responseText || `Upload failed (${xhr.status})`;
        reject(new Error(typeof msg === "string" ? msg : JSON.stringify(msg)));
      }
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check that the backend is running."));
    xhr.send(form);
  });
}
