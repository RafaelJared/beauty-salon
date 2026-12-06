import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { json, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Clientes (solo administrador): búsqueda por nombre o teléfono */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 60) ?? "";
  const like = `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const digits = q.replace(/\D/g, "");
  try {
    const sql = db();
    const customers = await sql`
      SELECT c.id, c.name, c.phone, c.email, c.notify_whatsapp, c.status, c.created_at,
        COUNT(a.id)::int AS total,
        COUNT(a.id) FILTER (WHERE a.status = 'completed')::int AS completed,
        COUNT(a.id) FILTER (WHERE a.status = 'cancelled')::int AS cancelled,
        COUNT(a.id) FILTER (WHERE a.status = 'no_show')::int AS no_show,
        MAX(a.starts_at) FILTER (WHERE a.starts_at <= NOW()) AS last_visit,
        MIN(a.starts_at) FILTER (WHERE a.starts_at > NOW() AND a.status IN ('pending','confirmed')) AS next_visit
      FROM customers c LEFT JOIN appointments a ON a.customer_id = c.id
      WHERE ${q ? sql`(c.name ILIKE ${like} ${digits.length >= 4 ? sql`OR c.phone_normalized LIKE ${"%" + digits + "%"}` : sql``})` : sql`TRUE`}
      GROUP BY c.id ORDER BY MAX(a.starts_at) DESC NULLS LAST, c.created_at DESC LIMIT 200`;
    return json({ customers });
  } catch (e) {
    return serverError("admin/customers GET", e);
  }
}
