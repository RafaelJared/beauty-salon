import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  SESSION_COOKIE, accessLog, consumeRecoveryCode, cookieOptions, createSession, decryptSecret, verifyPassword, verifyTotp,
} from "@/lib/auth";
import { ipHash, isSameOrigin, json, jsonError, readJson, serverError } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

type U = { id: string; password_hash: string; active: boolean; locked_until: Date | null; failed_attempts: number;
  totp_enabled: boolean; totp_secret_enc: string | null; username: string };

const GENERIC = "Usuario o contraseña incorrectos.";

/** Inicio de sesión con usuario o correo + contraseña (+ código si tiene verificación en dos pasos) */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError("Origen no permitido.", 403);
  const body = await readJson(req, 1_000);
  const identifier = typeof body?.username === "string" ? body.username.trim().toLowerCase().slice(0, 120) : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const code = typeof body?.code === "string" ? body.code.replace(/\s/g, "").slice(0, 20) : "";

  try {
    if (!(await allow(`login-ip:${ipHash(req)}`, 10, 900))) {
      await accessLog("login_rate_limited", req, { username: identifier || null });
      return jsonError("Demasiados intentos. Espera 15 minutos.", 429);
    }
    const sql = db();
    const byEmail = identifier.includes("@");
    const [u] = await sql<U[]>`
      SELECT id, username, password_hash, active, locked_until, failed_attempts, totp_enabled, totp_secret_enc
      FROM staff_users WHERE ${byEmail ? sql`email = ${identifier}` : sql`username = ${identifier}`}`;

    // Siempre se calcula el hash (aunque el usuario no exista) para no revelar cuáles existen
    const passOk = verifyPassword(password, u?.password_hash ?? null);

    if (!u || !u.active) {
      await accessLog("login_failed", req, { username: identifier || null });
      return jsonError(GENERIC, 401);
    }
    if (u.locked_until && u.locked_until > new Date()) {
      await accessLog("login_locked", req, u);
      return jsonError("Cuenta bloqueada temporalmente por intentos fallidos. Intenta en 15 minutos.", 423);
    }
    const fail = () => sql`UPDATE staff_users SET failed_attempts = failed_attempts + 1,
                           locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END
                           WHERE id = ${u.id}`;
    if (!passOk) {
      await fail();
      await accessLog("login_failed", req, u);
      return jsonError(GENERIC, 401);
    }

    if (u.totp_enabled) {
      if (!code) return json({ mfa_required: true }, 200);
      let ok = false;
      if (/^\d{6}$/.test(code)) {
        const secret = u.totp_secret_enc ? decryptSecret(u.totp_secret_enc) : null;
        ok = Boolean(secret && verifyTotp(secret, code));
      } else if (await consumeRecoveryCode(u.id, code)) {
        ok = true;
        await accessLog("recovery_code_used", req, u);
      }
      if (!ok) {
        await fail();
        await accessLog("mfa_failed", req, u);
        return jsonError("Código de verificación incorrecto.", 401);
      }
    }

    const { token, maxAge } = await createSession(u.id, ipHash(req), req.headers.get("user-agent") ?? "");
    await accessLog("login_success", req, u);
    const res = json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, { ...cookieOptions, maxAge });
    return res;
  } catch (e) {
    return serverError("auth/login", e);
  }
}
