export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const ADMIN_TOKEN_KEY = "fleetlog_admin_token";
const DRIVER_TOKEN_KEY = "fleetlog_driver_token";

export function getToken(role: "admin" | "driver"): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(role === "admin" ? ADMIN_TOKEN_KEY : DRIVER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(role: "admin" | "driver", token: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(role === "admin" ? ADMIN_TOKEN_KEY : DRIVER_TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearToken(role: "admin" | "driver") {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(role === "admin" ? ADMIN_TOKEN_KEY : DRIVER_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

const FRIENDLY_NETWORK_ERROR =
  "Network error — please check your internet connection and try again.";

function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === "TypeError" ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed") ||
    msg.includes("network request failed")
  );
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "DELETE" | "PATCH";
    body?: unknown;
    role?: "admin" | "driver";
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.role) {
    const tok = getToken(options.role);
    if (tok) headers.Authorization = `Bearer ${tok}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    throw new Error(isNetworkFailure(err) ? FRIENDLY_NETWORK_ERROR : "Could not reach server. Please try again.");
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || `Request failed (${res.status})`) as ApiError;
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data as T;
}

export async function apiUpload<T>(
  path: string,
  formData: FormData,
  role: "admin" | "driver"
): Promise<T> {
  const headers: Record<string, string> = {};
  const tok = getToken(role);
  if (tok) headers.Authorization = `Bearer ${tok}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers,
      body: formData,
    });
  } catch (err) {
    throw new Error(isNetworkFailure(err) ? FRIENDLY_NETWORK_ERROR : "Upload failed due to a connection issue.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || `Upload failed (${res.status})`) as ApiError;
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data as T;
}

export async function downloadPdf(queryString: string): Promise<void> {
  const tok = getToken("admin");
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/admin/logs/export-pdf/?${queryString}`, {
      headers: tok ? { Authorization: `Bearer ${tok}` } : {},
    });
  } catch (err) {
    throw new Error(isNetworkFailure(err) ? FRIENDLY_NETWORK_ERROR : "Could not download PDF report.");
  }
  if (!res.ok) {
    throw new Error("Could not generate PDF report.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fleetlog-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
