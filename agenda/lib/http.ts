// Utilidades HTTP comunes: errores, lectura segura de JSON, origen, IP y registros.
import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { engineError } from "./db";

export const json = (data: unknown, status = 200, headers?: HeadersInit) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

export const jsonError = (message: string, status: number, headers?: HeadersInit) => json({ error: message }, status, headers);

/** Respuesta para un error inesperado: mensaje genérico, detalle solo en los logs */
export function serverError(where: string, e: unknown) {
  const known = engineError(e);
  if (known) return jsonError(known.message, known.status);
  const err = e as { code?: string; name?: string };
  console.error(JSON.stringify({ type: "error", where, code: err?.code ?? null, name: err?.name ?? "unknown" }));
  return jsonError("Ocurrió un error. Intenta de nuevo.", 500);
}

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] || req.headers.get("x-real-ip") || "unknown").trim();
}

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const ipHash = (req: NextRequest) => sha256(clientIp(req)).slice(0, 16);

/** CSRF: en métodos que modifican datos, el Origin debe ser este mismo sitio */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function readJson(req: NextRequest, maxBytes = 10_000): Promise<Record<string, unknown> | null> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) return null;
  try {
    const text = await req.text();
    if (text.length > maxBytes) return null;
    const data = JSON.parse(text);
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

/** Registro de seguridad/auditoría en los logs del hosting (sin datos sensibles) */
export function auditLog(event: string, req: NextRequest | null, details: Record<string, unknown> = {}) {
  console.info(JSON.stringify({
    type: "audit", event, at: new Date().toISOString(),
    ip: req ? ipHash(req) : null, path: req?.nextUrl.pathname ?? null, ...details,
  }));
}
