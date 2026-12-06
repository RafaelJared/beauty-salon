import { NextRequest } from "next/server";
import { SESSION_COOKIE, accessLog, cookieOptions, currentStaff, revokeSession } from "@/lib/auth";
import { isSameOrigin, json, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Cierra la sesión en el servidor (el token deja de valer) y borra la cookie */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError("Origen no permitido.", 403);
  const staff = await currentStaff(req).catch(() => null);
  await revokeSession(req.cookies.get(SESSION_COOKIE)?.value).catch(() => {});
  if (staff) await accessLog("logout", req, staff);
  const res = json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
