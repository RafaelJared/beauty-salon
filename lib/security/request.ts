// Utilidades de seguridad para las rutas de API (solo servidor).

import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "./auth";

/** IP del cliente (Vercel la entrega en x-forwarded-for / x-real-ip) */
export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] || req.headers.get("x-real-ip") || "unknown").trim();
}

/** IP resumida con hash para los registros (no se guarda la IP completa) */
export function ipFingerprint(req: NextRequest): string {
  return createHash("sha256").update(clientIp(req)).digest("hex").slice(0, 12);
}

/**
 * Protección CSRF para métodos que modifican datos: el Origin debe ser el
 * mismo sitio. Se suma a la cookie SameSite=Strict.
 */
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

/** Registro de eventos de seguridad en los logs del hosting (sin datos sensibles) */
export function securityLog(event: string, req: NextRequest, details: Record<string, unknown> = {}) {
  console.info(
    JSON.stringify({
      type: "security",
      event,
      at: new Date().toISOString(),
      ip: ipFingerprint(req),
      path: req.nextUrl.pathname,
      ...details,
    })
  );
}

export const jsonError = (message: string, status: number, headers?: HeadersInit) =>
  NextResponse.json({ error: message }, { status, headers });

/**
 * Exige sesión de administrador. Para métodos que modifican datos también
 * exige el mismo origen. Devuelve una respuesta de error o null si está permitido.
 */
export function requireAdmin(req: NextRequest): NextResponse | null {
  if (!isAdminRequest(req)) {
    securityLog("admin_access_denied", req, { method: req.method });
    return jsonError("No autorizado", 401);
  }
  if (req.method !== "GET" && req.method !== "HEAD" && !isSameOrigin(req)) {
    securityLog("csrf_origin_rejected", req, { method: req.method });
    return jsonError("Origen no permitido", 403);
  }
  return null;
}

/** Lee el cuerpo JSON con límite de tamaño; devuelve null si no es válido */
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
