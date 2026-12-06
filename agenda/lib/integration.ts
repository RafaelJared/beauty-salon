// Autenticación entre servicios: el sitio público firma cada solicitud a la agenda.
//
// Firma = HMAC-SHA256(AGENDA_API_SECRET, `${ts}.${nonce}.${MÉTODO}.${rutaCanónica}.${sha256(cuerpo)}`)
// (rutaCanónica = ruta + parámetros ordenados con URLSearchParams; ver canonicalPath)
// Cabeceras: X-Aure-Timestamp, X-Aure-Nonce, X-Aure-Signature y X-Aure-Client (huella
// del visitante, para limitar abusos). Se rechazan firmas de más de 5 minutos y
// nonces repetidos (protección contra repetición).
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import { db } from "./db";
import { jsonError, auditLog } from "./http";

const MAX_SKEW_SECONDS = 300;

/** Forma canónica de ruta + consulta: parámetros ordenados y codificados igual en ambos lados */
export function canonicalPath(pathname: string, search: string): string {
  const p = new URLSearchParams(search);
  p.sort();
  const q = p.toString();
  return pathname + (q ? `?${q}` : "");
}

export function signRequest(secret: string, ts: string, nonce: string, method: string, pathWithQuery: string, body: string) {
  const bodyHash = createHash("sha256").update(body).digest("hex");
  return createHmac("sha256", secret).update(`${ts}.${nonce}.${method.toUpperCase()}.${pathWithQuery}.${bodyHash}`).digest("hex");
}

export type SignedRequest = { body: string; client: string };

/** Verifica la firma. Devuelve el cuerpo leído y la huella del cliente, o una respuesta de error. */
export async function verifySigned(req: NextRequest): Promise<{ ok: SignedRequest } | { error: Response }> {
  const secret = process.env.AGENDA_API_SECRET;
  if (!secret || secret.length < 32) return { error: jsonError("Integración no configurada.", 503) };

  const ts = req.headers.get("x-aure-timestamp") ?? "";
  const nonce = req.headers.get("x-aure-nonce") ?? "";
  const sig = req.headers.get("x-aure-signature") ?? "";
  const client = (req.headers.get("x-aure-client") ?? "anon").slice(0, 64);

  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!/^\d{10}$/.test(ts) || !(age <= MAX_SKEW_SECONDS) || !/^[a-f0-9]{32}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(sig)) {
    auditLog("integration_rejected", req, { reason: "malformed_or_expired" });
    return { error: jsonError("Solicitud no autorizada.", 401) };
  }

  const body = req.method === "GET" || req.method === "HEAD" ? "" : await req.text();
  if (body.length > 10_000) return { error: jsonError("Solicitud demasiado grande.", 413) };

  const expected = Buffer.from(signRequest(secret, ts, nonce, req.method, canonicalPath(req.nextUrl.pathname, req.nextUrl.search), body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    auditLog("integration_rejected", req, { reason: "bad_signature" });
    return { error: jsonError("Solicitud no autorizada.", 401) };
  }

  // Nonce de un solo uso
  const sql = db();
  const inserted = await sql`INSERT INTO integration_nonces (nonce) VALUES (${nonce}) ON CONFLICT DO NOTHING RETURNING nonce`;
  if (inserted.length === 0) {
    auditLog("integration_rejected", req, { reason: "replay" });
    return { error: jsonError("Solicitud repetida.", 409) };
  }
  if (Math.random() < 0.02) await sql`DELETE FROM integration_nonces WHERE received_at < NOW() - INTERVAL '1 day'`.catch(() => {});

  return { ok: { body, client: /^[a-f0-9]{8,64}$/.test(client) ? client : "anon" } };
}
