import { NextRequest } from "next/server";
import { verifySigned } from "@/lib/integration";
import { serviceBySlug, slotsFor } from "@/lib/catalog";
import { json, jsonError, serverError } from "@/lib/http";
import { isDate, isSlug } from "@/lib/validate";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Horarios disponibles de un día: ?service=slug&date=AAAA-MM-DD */
export async function GET(req: NextRequest) {
  const v = await verifySigned(req);
  if ("error" in v) return v.error;
  const slug = req.nextUrl.searchParams.get("service");
  const date = req.nextUrl.searchParams.get("date");
  if (!isSlug(slug) || !isDate(date)) return jsonError("Datos inválidos.", 400);
  try {
    if (!(await allow(`avail:${v.ok.client}`, 120, 600))) return jsonError("Demasiadas consultas. Espera un momento.", 429);
    const svc = await serviceBySlug(slug);
    if (!svc) return jsonError("Servicio no disponible.", 404);
    if (svc.duration_default_minutes === null) {
      return json({ date, bookable: false, reason: "SERVICE_DURATION_NOT_SET", slots: [] });
    }
    return json({
      date, bookable: true, service: svc.name, price: svc.price,
      duration_minutes: svc.duration_default_minutes, slots: await slotsFor(svc.id, date),
    });
  } catch (e) {
    return serverError("v1/availability", e);
  }
}
