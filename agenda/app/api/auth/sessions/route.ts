import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { accessLog, requireStaff } from "@/lib/auth";
import { json, readJson, serverError } from "@/lib/http";
import { isUuid } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Mis sesiones abiertas (dispositivos) */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, undefined, { allowMfaSetup: true });
  if ("error" in auth) return auth.error;
  try {
    const sessions = await db()`
      SELECT id, created_at, last_seen_at, expires_at, user_agent, id = ${auth.staff.session_id} AS current
      FROM staff_sessions WHERE user_id = ${auth.staff.id} AND revoked_at IS NULL AND expires_at > NOW()
      ORDER BY last_seen_at DESC`;
    return json({ sessions });
  } catch (e) {
    return serverError("auth/sessions GET", e);
  }
}

/** Cerrar sesiones: { id } una en particular, o { others: true } todas menos la actual */
export async function DELETE(req: NextRequest) {
  const auth = await requireStaff(req, undefined, { allowMfaSetup: true });
  if ("error" in auth) return auth.error;
  const b = await readJson(req, 500);
  try {
    const sql = db();
    const r = isUuid(b?.id)
      ? await sql`UPDATE staff_sessions SET revoked_at = NOW() WHERE id = ${b!.id as string} AND user_id = ${auth.staff.id} AND revoked_at IS NULL RETURNING id`
      : await sql`UPDATE staff_sessions SET revoked_at = NOW() WHERE user_id = ${auth.staff.id} AND id <> ${auth.staff.session_id} AND revoked_at IS NULL RETURNING id`;
    await accessLog("sessions_revoked", req, auth.staff);
    return json({ revoked: r.length });
  } catch (e) {
    return serverError("auth/sessions DELETE", e);
  }
}
