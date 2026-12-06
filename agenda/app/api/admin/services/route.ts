import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { parseServiceInput } from "@/lib/services";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  try {
    const services = await db()`
      SELECT s.id, s.slug, s.name, s.description, s.price, s.price_amount, s.duration AS duration_text,
             s.duration_min_minutes, s.duration_max_minutes, s.duration_default_minutes, s.buffer_minutes,
             s.popular, s.active, s.sort_order,
             (SELECT COUNT(*)::int FROM professional_services ps JOIN professionals p ON p.id = ps.professional_id
               WHERE ps.service_id = s.id AND p.active) AS professionals
      FROM services s ORDER BY s.active DESC, s.sort_order, s.name`;
    return json({ services });
  } catch (e) {
    return serverError("admin/services GET", e);
  }
}

/** Nuevo servicio (administrador) */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const parsed = parseServiceInput(await readJson(req, 4_000), true);
  if ("error" in parsed) return jsonError(parsed.error, 400);
  const v = parsed.value;
  try {
    const [s] = await db()<{ id: string }[]>`
      INSERT INTO services (name, slug, description, price, price_amount, duration, duration_min_minutes, duration_max_minutes,
                            duration_default_minutes, buffer_minutes, popular, active, sort_order)
      VALUES (${v.name!}, ${v.slug!}, ${v.description ?? null}, ${v.price ?? null}, ${v.price_amount ?? null}, ${v.duration_text ?? null},
              ${v.duration_min_minutes ?? null}, ${v.duration_max_minutes ?? null}, ${v.duration_default_minutes ?? null},
              ${v.buffer_minutes ?? 0}, ${v.popular ?? false}, ${v.active ?? true}, ${v.sort_order ?? 99})
      RETURNING id`;
    auditLog("service_created", req, { user: auth.staff.username, service: s.id });
    return json({ id: s.id }, 201);
  } catch (e) {
    return serverError("admin/services POST", e);
  }
}
