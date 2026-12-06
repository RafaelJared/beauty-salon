// Utilidades comunes de las rutas /api/reservas (proxy firmado hacia la agenda).
import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { agendaConfigured, agendaFetch } from "@/lib/agenda";
import { clientIp, jsonError } from "@/lib/security/request";
import { rateLimit } from "@/lib/security/rateLimit";

/** Huella del visitante: hash de IP + navegador (no se envían datos personales a la agenda) */
export const clientFingerprint = (req: NextRequest) =>
  createHash("sha256").update(`${clientIp(req)}|${req.headers.get("user-agent") ?? ""}`).digest("hex").slice(0, 32);

export const notConfigured = () =>
  NextResponse.json({ configured: false }, { status: 503, headers: { "Cache-Control": "no-store" } });

/** Reenvía a la agenda y devuelve su respuesta (sin exponer detalles internos si falla) */
export async function forward(req: NextRequest, method: "GET" | "POST", path: string, body?: unknown, limit = 60) {
  if (!agendaConfigured()) return notConfigured();
  const rl = rateLimit(`reservas:${clientIp(req)}`, limit, 60_000);
  if (!rl.ok) return jsonError("Demasiadas solicitudes. Espera un momento.", 429, { "Retry-After": String(rl.retryAfterSec) });
  try {
    const r = await agendaFetch(method, path, clientFingerprint(req), body);
    return NextResponse.json(r.data, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("agenda no disponible:", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ configured: true, error: "La agenda en línea no está disponible en este momento." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
