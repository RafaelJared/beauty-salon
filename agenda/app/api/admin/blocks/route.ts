import { NextRequest } from "next/server";
import { actorOf, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { fromLocal } from "@/lib/time";
import { instant, isDate, isUuid, text } from "@/lib/validate";

export const dynamic = "force-dynamic";
const KINDS = ["block", "break", "vacation", "holiday"];

export async function GET(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  const from = req.nextUrl.searchParams.get("from"), to = req.nextUrl.searchParams.get("to");
  if ((from && !isDate(from)) || (to && !isDate(to))) return jsonError("Fechas inválidas.", 400);
  try {
    const sql = db();
    const me = auth.staff.role === "professional" ? auth.staff.professional_id : null;
    const start = from ? fromLocal(from, "00:00") : new Date(Date.now() - 86400_000);
    const blocks = await sql`
      SELECT b.id, b.professional_id, p.name AS professional_name, b.kind, b.starts_at, b.ends_at, b.reason, b.created_by
      FROM blocked_times b LEFT JOIN professionals p ON p.id = b.professional_id
      WHERE b.ends_at > ${start}
        ${to ? sql`AND b.starts_at < ${new Date(fromLocal(to, "00:00").getTime() + 86400_000)}` : sql``}
        ${me ? sql`AND (b.professional_id = ${me} OR b.professional_id IS NULL)` : sql``}
      ORDER BY b.starts_at LIMIT 500`;
    return json({ blocks });
  } catch (e) {
    return serverError("admin/blocks GET", e);
  }
}

/**
 * Bloquear horario / registrar descanso o vacaciones. Si hay citas activas en ese
 * intervalo se avisa (409) y solo se crea con force: true (las citas no se cancelan solas).
 */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const b = await readJson(req, 2_000);
  const pro = b?.professional_id ?? null, kind = b?.kind ?? "block";
  const starts = instant(b?.starts_at), ends = instant(b?.ends_at);
  const reason = b?.reason ? text(b.reason, 200) : null;
  if ((pro !== null && !isUuid(pro)) || !KINDS.includes(kind as string) || !starts || !ends || ends <= starts
      || (b?.reason && !reason) || ends.getTime() - starts.getTime() > 366 * 86400_000) {
    return jsonError("Revisa el bloqueo: profesional, tipo y un fin posterior al inicio.", 400);
  }
  try {
    const sql = db();
    const conflicts = await sql`
      SELECT a.id, a.name, a.service, a.starts_at FROM appointments a
      WHERE a.status IN ('pending','confirmed') AND a.starts_at IS NOT NULL
        AND tstzrange(a.starts_at, a.blocked_until, '[)') && tstzrange(${starts}, ${ends}, '[)')
        ${pro ? sql`AND a.professional_id = ${pro}` : sql``}
      ORDER BY a.starts_at LIMIT 50`;
    if (conflicts.length && b?.force !== true) {
      return json({ error: "Hay citas activas en ese intervalo. Reprográmalas o confirma el bloqueo.", conflicts }, 409);
    }
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO blocked_times (professional_id, kind, starts_at, ends_at, reason, created_by)
      VALUES (${pro}, ${kind as string}, ${starts}, ${ends}, ${reason}, ${actorOf(auth.staff)}) RETURNING id`;
    auditLog("block_created", req, { user: auth.staff.username, block: row.id, kind });
    return json({ id: row.id, conflicts: conflicts.length }, 201);
  } catch (e) {
    return serverError("admin/blocks POST", e);
  }
}
