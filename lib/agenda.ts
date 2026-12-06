// Conexión del sitio público con la aplicación de agenda (solo servidor).
// Cada solicitud va firmada con HMAC (AGENDA_API_SECRET); el secreto nunca llega al navegador.
// El sitio no calcula disponibilidad: todo lo decide la agenda.
import { createHash, createHmac, randomBytes } from "crypto";

export const agendaConfigured = () =>
  Boolean(process.env.AGENDA_API_URL && (process.env.AGENDA_API_SECRET ?? "").length >= 32);

/** Ruta + consulta en forma canónica (igual que la agenda: parámetros ordenados) */
function canonical(u: URL) {
  const p = new URLSearchParams(u.search);
  p.sort();
  const q = p.toString();
  return u.pathname + (q ? `?${q}` : "");
}

export type AgendaResponse = { status: number; data: Record<string, unknown> };

/**
 * Llama a la API de la agenda. `client` es una huella del visitante (hash de IP y
 * navegador) para que la agenda limite abusos sin recibir datos personales.
 */
export async function agendaFetch(method: "GET" | "POST", path: string, client: string, body?: unknown): Promise<AgendaResponse> {
  const base = process.env.AGENDA_API_URL!;
  const url = new URL(path, base.endsWith("/") ? base : `${base}/`);
  const raw = body === undefined ? "" : JSON.stringify(body);
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString("hex");
  const bodyHash = createHash("sha256").update(raw).digest("hex");
  const sig = createHmac("sha256", process.env.AGENDA_API_SECRET!)
    .update(`${ts}.${nonce}.${method}.${canonical(url)}.${bodyHash}`).digest("hex");

  const res = await fetch(url, {
    method,
    body: raw || undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
    headers: {
      "Content-Type": "application/json",
      "X-Aure-Timestamp": ts, "X-Aure-Nonce": nonce, "X-Aure-Signature": sig, "X-Aure-Client": client,
    },
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}
