import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { SESSION_COOKIE, accessLog, cookieOptions, createSession, hashPassword, requireStaff, revokeAllSessions, verifyPassword } from "@/lib/auth";
import { ipHash, json, jsonError, readJson, serverError } from "@/lib/http";
import { strongPassword } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Cambiar la propia contraseña: cierra todas las demás sesiones */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  const body = await readJson(req, 1_000);
  const current = typeof body?.current === "string" ? body.current : "";
  const next = body?.new;
  if (!strongPassword(next)) return jsonError("La nueva contraseña debe tener al menos 12 caracteres y no solo números.", 400);
  try {
    const sql = db();
    const [u] = await sql<{ password_hash: string }[]>`SELECT password_hash FROM staff_users WHERE id = ${auth.staff.id}`;
    if (!verifyPassword(current, u?.password_hash ?? null)) return jsonError("La contraseña actual no es correcta.", 401);
    await sql`UPDATE staff_users SET password_hash = ${hashPassword(next)}, updated_at = NOW() WHERE id = ${auth.staff.id}`;
    await revokeAllSessions(auth.staff.id);
    const { token, maxAge } = await createSession(auth.staff.id, ipHash(req), req.headers.get("user-agent") ?? "");
    await accessLog("password_changed", req, auth.staff);
    const res = json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, { ...cookieOptions, maxAge });
    return res;
  } catch (e) {
    return serverError("auth/password", e);
  }
}
