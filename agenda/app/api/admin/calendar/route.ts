import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { listAppointments, serialize } from "@/lib/appointments";
import { json, jsonError, serverError } from "@/lib/http";
import { fromLocal } from "@/lib/time";
import { isDate, isUuid } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Agenda de un rango de días (vista diaria, semanal o mensual): ?from=&to= (AAAA-MM-DD, inclusive) */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  const p = req.nextUrl.searchParams;
  const from = p.get("from"), to = p.get("to"), pro = p.get("professional");
  if (!isDate(from) || !isDate(to) || to < from || (pro && !isUuid(pro))) return jsonError("Rango inválido.", 400);
  if ((Date.parse(to) - Date.parse(from)) / 86400_000 > 45) return jsonError("Rango demasiado grande.", 400);

  try {
    const start = fromLocal(from, "00:00");
    const end = new Date(fromLocal(to, "00:00").getTime() + 86400_000);
    const staff = auth.staff;
    const sql = db();
    const proFilter = staff.role === "professional" ? staff.professional_id : pro;

    const [appointments, blocks, professionals, hours] = await Promise.all([
      listAppointments(staff, { from: start, to: end, professionalId: pro ?? undefined }),
      sql<{ id: string; professional_id: string | null; professional_name: string | null; kind: string; starts_at: Date; ends_at: Date; reason: string | null }[]>`
        SELECT b.id, b.professional_id, p.name AS professional_name, b.kind, b.starts_at, b.ends_at, b.reason
        FROM blocked_times b LEFT JOIN professionals p ON p.id = b.professional_id
        WHERE tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(${start}, ${end}, '[)')
          ${proFilter ? sql`AND (b.professional_id = ${proFilter} OR b.professional_id IS NULL)` : sql``}
        ORDER BY b.starts_at`,
      sql<{ id: string; name: string; color: string; active: boolean }[]>`
        SELECT id, name, color, active FROM professionals
        ${staff.role === "professional" ? sql`WHERE id = ${staff.professional_id}` : sql``}
        ORDER BY active DESC, name`,
      sql<{ weekday: number; is_open: boolean; open_time: string | null; close_time: string | null }[]>`
        SELECT weekday, is_open, to_char(open_time, 'HH24:MI') AS open_time, to_char(close_time, 'HH24:MI') AS close_time
        FROM business_hours ORDER BY weekday`,
    ]);

    return json({
      from, to,
      appointments: appointments.map(serialize),
      blocks: blocks.map((b) => ({ ...b, starts_at: b.starts_at.toISOString(), ends_at: b.ends_at.toISOString() })),
      professionals, business_hours: hours,
    });
  } catch (e) {
    return serverError("admin/calendar", e);
  }
}
