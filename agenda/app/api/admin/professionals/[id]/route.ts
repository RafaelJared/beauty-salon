import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { parseProfessional } from "@/lib/professionals";
import { isUuid } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Editar datos, servicios autorizados y/o turnos (se reemplazan completos si se envían) */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Profesional no encontrado.", 404);
  const parsed = parseProfessional(await readJson(req, 10_000), false);
  if ("error" in parsed) return jsonError(parsed.error, 400);
  const { service_ids, hours, ...fields } = parsed.value;
  try {
    const sql = db();
    const found = await sql.begin(async (tx) => {
      const [p] = await tx`SELECT id FROM professionals WHERE id = ${id} FOR UPDATE`;
      if (!p) return false;
      if (Object.keys(fields).length) {
        await tx`UPDATE professionals SET ${tx(fields as Record<string, string>)}, updated_at = NOW() WHERE id = ${id}`;
      }
      if (service_ids) {
        await tx`DELETE FROM professional_services WHERE professional_id = ${id}`;
        for (const s of service_ids) await tx`INSERT INTO professional_services VALUES (${id}, ${s})`;
      }
      if (hours) {
        await tx`DELETE FROM professional_hours WHERE professional_id = ${id}`;
        for (const h of hours) {
          await tx`INSERT INTO professional_hours (professional_id, weekday, start_time, end_time)
                   VALUES (${id}, ${h.weekday}, ${h.start_time}, ${h.end_time})`;
        }
      }
      return true;
    });
    if (!found) return jsonError("Profesional no encontrado.", 404);
    // Citas futuras que podrían quedar fuera del nuevo horario o con alguien inactivo
    const [{ n }] = await sql<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM appointments
      WHERE professional_id = ${id} AND status IN ('pending','confirmed') AND starts_at > NOW()`;
    auditLog("professional_updated", req, { user: auth.staff.username, professional: id });
    return json({ ok: true, upcoming_appointments: n });
  } catch (e) {
    return serverError("admin/professionals/[id]", e);
  }
}
