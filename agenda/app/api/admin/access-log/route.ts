import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { json, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Registro de accesos (administración) */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  try {
    const log = await db()`
      SELECT l.id, l.username, l.event, l.ip_hash, l.user_agent, l.created_at, u.display_name
      FROM staff_access_log l LEFT JOIN staff_users u ON u.id = l.user_id
      ORDER BY l.created_at DESC LIMIT 200`;
    return json({ log });
  } catch (e) {
    return serverError("admin/access-log", e);
  }
}
