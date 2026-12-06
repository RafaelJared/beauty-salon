import { NextRequest } from "next/server";
import { forward } from "@/lib/reservas";
import { isSameOrigin, jsonError, readJson, securityLog } from "@/lib/security/request";
import { cleanPhone, cleanText } from "@/lib/security/validate";

export const dynamic = "force-dynamic";

/** Confirmar una reserva (la agenda vuelve a comprobar todo antes de guardarla) */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    securityLog("csrf_origin_rejected", req, { method: "POST" });
    return jsonError("Origen no permitido", 403);
  }
  const b = await readJson(req, 2_000);
  const service = typeof b?.service === "string" && /^[a-z0-9-]{1,60}$/.test(b.service) ? b.service : null;
  const starts = typeof b?.starts_at === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(b.starts_at) && b.starts_at.length <= 40 ? b.starts_at : null;
  const name = cleanText(b?.name, 80), phone = cleanPhone(b?.phone);
  const key = typeof b?.idempotency_key === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(b.idempotency_key) ? b.idempotency_key : null;
  if (!service || !starts || !name || !phone || !key) return jsonError("Revisa los datos de tu reserva.", 400);
  return forward(req, "POST", "/api/v1/bookings",
    { service, starts_at: starts, name, phone, idempotency_key: key, whatsapp_consent: b?.whatsapp_consent === true }, 10);
}
