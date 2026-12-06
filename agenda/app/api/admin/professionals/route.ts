import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { parseProfessional } from "@/lib/professionals";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  try {
    const sql = db();
    const me = auth.staff.role === "professional" ? auth.staff.professional_id : null;
    const professionals = await sql`
      SELECT p.id, p.name, p.phone, p.email, p.color, p.active,
        COALESCE((SELECT json_agg(ps.service_id) FROM professional_services ps WHERE ps.professional_id = p.id), '[]') AS service_ids,
        COALESCE((SELECT json_agg(json_build_object('weekday', h.weekday, 'start_time', to_char(h.start_time, 'HH24:MI'),
                    'end_time', to_char(h.end_time, 'HH24:MI')) ORDER BY h.weekday, h.start_time)
                  FROM professional_hours h WHERE h.professional_id = p.id), '[]') AS hours,
        (SELECT COUNT(*)::int FROM appointments a WHERE a.professional_id = p.id AND a.status IN ('pending','confirmed') AND a.starts_at > NOW()) AS upcoming
      FROM professionals p ${me ? sql`WHERE p.id = ${me}` : sql``}
      ORDER BY p.active DESC, p.name`;
    return json({ professionals });
  } catch (e) {
    return serverError("admin/professionals GET", e);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const parsed = parseProfessional(await readJson(req, 10_000), true);
  if ("error" in parsed) return jsonError(parsed.error, 400);
  const v = parsed.value;
  try {
    const id = await db().begin(async (tx) => {
      const [p] = await tx<{ id: string }[]>`
        INSERT INTO professionals (name, phone, email, color, active)
        VALUES (${v.name!}, ${v.phone ?? null}, ${v.email ?? null}, ${v.color ?? "#B99B7D"}, ${v.active ?? true}) RETURNING id`;
      for (const s of v.service_ids ?? []) await tx`INSERT INTO professional_services VALUES (${p.id}, ${s})`;
      for (const h of v.hours ?? []) {
        await tx`INSERT INTO professional_hours (professional_id, weekday, start_time, end_time)
                 VALUES (${p.id}, ${h.weekday}, ${h.start_time}, ${h.end_time})`;
      }
      return p.id;
    });
    auditLog("professional_created", req, { user: auth.staff.username, professional: id });
    return json({ id }, 201);
  } catch (e) {
    return serverError("admin/professionals POST", e);
  }
}
