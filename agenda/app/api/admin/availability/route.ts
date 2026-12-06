import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { slotsFor } from "@/lib/catalog";
import { json, jsonError, serverError } from "@/lib/http";
import { int, isDate, isUuid } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Horarios libres para crear o reprogramar citas desde el panel */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const p = req.nextUrl.searchParams;
  const service = p.get("service"), date = p.get("date"), pro = p.get("professional"), ignore = p.get("ignore");
  const duration = p.get("duration") ? int(p.get("duration"), 5, 720) : null;
  if (!isUuid(service) || !isDate(date) || (pro && !isUuid(pro)) || (ignore && !isUuid(ignore)) || (p.get("duration") && duration === null)) {
    return jsonError("Datos inválidos.", 400);
  }
  try {
    return json({ slots: await slotsFor(service, date, { professionalId: pro, duration, ignore, admin: true }) });
  } catch (e) {
    return serverError("admin/availability", e);
  }
}
