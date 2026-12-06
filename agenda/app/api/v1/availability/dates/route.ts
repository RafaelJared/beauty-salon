import { NextRequest } from "next/server";
import { verifySigned } from "@/lib/integration";
import { availableDates, serviceBySlug } from "@/lib/catalog";
import { json, jsonError, serverError } from "@/lib/http";
import { int, isDate, isSlug } from "@/lib/validate";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Días con disponibilidad: ?service=slug&from=AAAA-MM-DD&days=1..62 */
export async function GET(req: NextRequest) {
  const v = await verifySigned(req);
  if ("error" in v) return v.error;
  const p = req.nextUrl.searchParams;
  const slug = p.get("service"), from = p.get("from"), days = int(p.get("days") ?? "31", 1, 62);
  if (!isSlug(slug) || !isDate(from) || days === null) return jsonError("Datos inválidos.", 400);
  try {
    if (!(await allow(`dates:${v.ok.client}`, 60, 600))) return jsonError("Demasiadas consultas. Espera un momento.", 429);
    const svc = await serviceBySlug(slug);
    if (!svc) return jsonError("Servicio no disponible.", 404);
    if (svc.duration_default_minutes === null) return json({ bookable: false, dates: [] });
    return json({ bookable: true, dates: await availableDates(svc.id, from, days) });
  } catch (e) {
    return serverError("v1/availability/dates", e);
  }
}
