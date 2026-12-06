// Consulta común de citas para el panel (con nombre del profesional y del cliente).
import { db } from "./db";
import type { Staff } from "./auth";

export type ApptRow = {
  id: string; booking_code: string | null; status: string; source: string;
  starts_at: Date | null; ends_at: Date | null; duration_minutes: number | null; buffer_minutes: number;
  service: string; service_id: string | null; price_snapshot: string | null; price_amount: number | null;
  professional_id: string | null; professional_name: string | null; professional_color: string | null;
  customer_id: string | null; customer_name: string; phone: string; notes: string | null;
  cancel_reason: string | null; created_at: Date; legacy_date: string | null; legacy_time: string | null;
};

export type ApptFilters = {
  id?: string; from?: Date; to?: Date; q?: string; serviceId?: string; professionalId?: string; status?: string; customerId?: string; limit?: number;
};

/** Lista de citas. Un profesional solo ve las suyas (se fuerza en el servidor). */
export async function listAppointments(staff: Staff, f: ApptFilters): Promise<ApptRow[]> {
  const sql = db();
  const pro = staff.role === "professional" ? staff.professional_id : f.professionalId ?? null;
  const like = f.q ? `%${f.q.replace(/[\\%_]/g, (m) => "\\" + m)}%` : null;
  const digits = f.q ? f.q.replace(/\D/g, "") : "";
  return sql<ApptRow[]>`
    SELECT a.id, a.booking_code, a.status, a.source, a.starts_at, a.ends_at, a.duration_minutes, a.buffer_minutes,
           a.service, a.service_id, a.price_snapshot, a.price_amount, a.professional_id,
           p.name AS professional_name, p.color AS professional_color,
           a.customer_id, a.name AS customer_name, COALESCE(c.phone, a.phone) AS phone, a.notes, a.cancel_reason, a.created_at,
           to_char(a.date, 'YYYY-MM-DD') AS legacy_date, a.time AS legacy_time
    FROM appointments a
    LEFT JOIN professionals p ON p.id = a.professional_id
    LEFT JOIN customers c ON c.id = a.customer_id
    WHERE TRUE
      ${f.id ? sql`AND a.id = ${f.id}` : sql``}
      ${f.from ? sql`AND a.starts_at >= ${f.from}` : sql``}
      ${f.to ? sql`AND a.starts_at < ${f.to}` : sql``}
      ${pro ? sql`AND a.professional_id = ${pro}` : sql``}
      ${f.serviceId ? sql`AND a.service_id = ${f.serviceId}` : sql``}
      ${f.status ? sql`AND a.status = ${f.status}` : sql``}
      ${f.customerId ? sql`AND a.customer_id = ${f.customerId}` : sql``}
      ${like ? sql`AND (a.name ILIKE ${like} OR c.name ILIKE ${like} OR a.booking_code ILIKE ${like}
                      ${digits.length >= 4 ? sql`OR c.phone_normalized LIKE ${"%" + digits + "%"}` : sql``})` : sql``}
    ORDER BY a.starts_at NULLS LAST, a.created_at
    LIMIT ${f.limit ?? 500}`;
}

/** ¿Puede este usuario ver/modificar la cita? */
export async function canAccessAppointment(staff: Staff, id: string): Promise<boolean> {
  if (staff.role === "admin") return true;
  const [r] = await db()`SELECT 1 FROM appointments WHERE id = ${id} AND professional_id = ${staff.professional_id}`;
  return Boolean(r);
}

export const serialize = (a: ApptRow) => ({
  ...a,
  starts_at: a.starts_at?.toISOString() ?? null,
  ends_at: a.ends_at?.toISOString() ?? null,
  created_at: a.created_at.toISOString(),
});
