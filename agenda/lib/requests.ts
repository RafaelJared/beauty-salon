// Solicitudes del sitio web: entran como pendientes (apartan la hora) y el
// personal las confirma o rechaza.
import type { Sql, TransactionSql } from "postgres";
import type { Staff } from "./auth";

type Q = Sql | TransactionSql;

export type Conflict = {
  type: "appointment" | "block"; same_professional: boolean; label: string; service: string | null;
  status: string | null; professional: string | null; starts_at: Date; ends_at: Date;
};

/** Citas y bloqueos que se cruzan con una cita. A una profesional no se le muestra la clienta de otra. */
export async function findConflicts(sql: Q, staff: Staff, id: string): Promise<Conflict[]> {
  const rows = await sql<Conflict[]>`
    WITH me AS (SELECT * FROM appointments WHERE id = ${id})
    SELECT 'appointment' AS type, COALESCE(a.professional_id = me.professional_id, FALSE) AS same_professional,
           a.name AS label, a.service, a.status, p.name AS professional, a.starts_at, a.ends_at
    FROM me JOIN appointments a ON a.id <> me.id AND a.status IN ('pending', 'confirmed') AND a.starts_at IS NOT NULL
      AND tstzrange(a.starts_at, a.blocked_until, '[)') && tstzrange(me.starts_at, me.blocked_until, '[)')
    LEFT JOIN professionals p ON p.id = a.professional_id
    UNION ALL
    SELECT 'block', TRUE, b.kind, b.reason, NULL, p.name, b.starts_at, b.ends_at
    FROM me JOIN blocked_times b ON (b.professional_id = me.professional_id OR b.professional_id IS NULL)
      AND tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(me.starts_at, me.blocked_until, '[)')
    LEFT JOIN professionals p ON p.id = b.professional_id
    ORDER BY starts_at`;
  return rows.map((r) => (staff.role === "admin" || r.same_professional ? { ...r } : { ...r, label: "Otra clienta" }));
}
