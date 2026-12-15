import { NextRequest } from "next/server";
import { forward } from "@/lib/reservas";
import { isSameOrigin, jsonError, readJson, securityLog } from "@/lib/security/request";
import { cleanPhone, cleanText } from "@/lib/security/validate";

export const dynamic = "force-dynamic";

/** Copia en la agenda de una solicitud enviada por WhatsApp (queda pendiente de confirmar) */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    securityLog("csrf_origin_rejected", req, { method: "POST" });
    return jsonError("Origen no permitido", 403);
  }
  const b = await readJson(req, 2_000);
  const service = cleanText(b?.service, 80);
  const starts = typeof b?.starts_at === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(b.starts_at) && b.starts_at.length <= 40 ? b.starts_at : null;
  const name = cleanText(b?.name, 80), phone = cleanPhone(b?.phone);
  const key = typeof b?.idempotency_key === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(b.idempotency_key) ? b.idempotency_key : null;
  if (!service || !starts || !name || !phone || !key) return jsonError("Revisa los datos de tu solicitud.", 400);
  return forward(req, "POST", "/api/v1/requests", { service, starts_at: starts, name, phone, idempotency_key: key }, 10);
}
