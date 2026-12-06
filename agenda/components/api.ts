"use client";
// Cliente HTTP del panel: JSON, errores legibles y redirección si la sesión expiró.

export class ApiError extends Error {
  constructor(message: string, public status: number, public data: Record<string, unknown> = {}) { super(message); }
}

export async function api<T = Record<string, unknown>>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    cache: "no-store",
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401 && !url.startsWith("/api/auth/login") && typeof window !== "undefined") {
    window.location.href = "/login";
  }
  if (!res.ok) throw new ApiError((data.error as string) ?? "Ocurrió un error.", res.status, data);
  return data as T;
}
