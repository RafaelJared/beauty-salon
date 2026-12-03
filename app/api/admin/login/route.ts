import { NextRequest, NextResponse } from "next/server";
import {
  adminAuthConfigured, createSessionToken, verifyAdminPassword,
  SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieOptions,
} from "@/lib/security/auth";
import { clientIp, isSameOrigin, jsonError, readJson, securityLog } from "@/lib/security/request";
import { rateLimit } from "@/lib/security/rateLimit";

export const dynamic = "force-dynamic";

// Máximo 5 intentos por IP cada 15 minutos (fuerza bruta)
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    securityLog("csrf_origin_rejected", req, { method: "POST" });
    return jsonError("Origen no permitido", 403);
  }

  const limit = rateLimit(`login:${clientIp(req)}`, MAX_ATTEMPTS, WINDOW_MS);
  if (!limit.ok) {
    securityLog("admin_login_rate_limited", req);
    return jsonError("Demasiados intentos. Intenta más tarde.", 429, {
      "Retry-After": String(limit.retryAfterSec),
    });
  }

  if (!adminAuthConfigured()) {
    securityLog("admin_login_not_configured", req);
    return jsonError("El acceso de administración no está configurado.", 503);
  }

  const body = await readJson(req, 1_000);
  const password = typeof body?.password === "string" ? body.password : "";

  if (!verifyAdminPassword(password)) {
    securityLog("admin_login_failed", req);
    return jsonError("Contraseña incorrecta", 401);
  }

  const token = createSessionToken();
  if (!token) return jsonError("El acceso de administración no está configurado.", 503);

  securityLog("admin_login_success", req);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, { ...sessionCookieOptions, maxAge: SESSION_TTL_SECONDS });
  return res;
}
