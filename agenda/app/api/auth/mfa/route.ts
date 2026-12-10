import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  accessLog, adminMfaRequired, decryptSecret, encryptSecret, generateRecoveryCodes, newTotpSecret, requireStaff, totpAvailable, verifyPassword, verifyTotp,
} from "@/lib/auth";
import { json, jsonError, readJson, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Paso 1: genera un secreto nuevo (aún sin activar) para la app autenticadora */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, undefined, { allowMfaSetup: true });
  if ("error" in auth) return auth.error;
  if (!totpAvailable()) return jsonError("La verificación en dos pasos no está configurada en el servidor (TOTP_ENCRYPTION_KEY).", 503);
  if (auth.staff.totp_enabled) return jsonError("Ya está activada.", 409);
  try {
    const secret = newTotpSecret();
    await db()`UPDATE staff_users SET totp_secret_enc = ${encryptSecret(secret)} WHERE id = ${auth.staff.id}`;
    const label = encodeURIComponent(`AURÉ Agenda:${auth.staff.username}`);
    return json({ secret, otpauth: `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent("AURÉ Agenda")}&digits=6&period=30` });
  } catch (e) {
    return serverError("auth/mfa GET", e);
  }
}

/** Paso 2: confirmar con un código para activarla. Devuelve los códigos de recuperación (solo esta vez). */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, undefined, { allowMfaSetup: true });
  if ("error" in auth) return auth.error;
  if (auth.staff.totp_enabled) return jsonError("Ya está activada.", 409);
  const body = await readJson(req, 500);
  const code = typeof body?.code === "string" ? body.code.replace(/\s/g, "") : "";
  try {
    const sql = db();
    const [u] = await sql<{ totp_secret_enc: string | null }[]>`SELECT totp_secret_enc FROM staff_users WHERE id = ${auth.staff.id}`;
    const secret = u?.totp_secret_enc ? decryptSecret(u.totp_secret_enc) : null;
    if (!secret || !verifyTotp(secret, code)) return jsonError("Código incorrecto. Revisa la hora de tu teléfono e intenta de nuevo.", 400);
    await sql`UPDATE staff_users SET totp_enabled = TRUE, updated_at = NOW() WHERE id = ${auth.staff.id}`;
    const recovery_codes = await generateRecoveryCodes(auth.staff.id);
    await accessLog("mfa_enabled", req, auth.staff);
    return json({ ok: true, recovery_codes });
  } catch (e) {
    return serverError("auth/mfa POST", e);
  }
}

/** Desactivar (administración: no, si ADMIN_MFA_REQUIRED=true). Exige la contraseña. */
export async function DELETE(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  if (adminMfaRequired() && auth.staff.role === "admin") return jsonError("La verificación en dos pasos es obligatoria para administración.", 400);
  const body = await readJson(req, 500);
  try {
    const sql = db();
    const [u] = await sql<{ password_hash: string }[]>`SELECT password_hash FROM staff_users WHERE id = ${auth.staff.id}`;
    if (!verifyPassword(typeof body?.password === "string" ? body.password : "", u?.password_hash ?? null)) {
      return jsonError("Contraseña incorrecta.", 401);
    }
    await sql`UPDATE staff_users SET totp_enabled = FALSE, totp_secret_enc = NULL, updated_at = NOW() WHERE id = ${auth.staff.id}`;
    await sql`DELETE FROM staff_recovery_codes WHERE user_id = ${auth.staff.id}`;
    await accessLog("mfa_disabled", req, auth.staff);
    return json({ ok: true });
  } catch (e) {
    return serverError("auth/mfa DELETE", e);
  }
}
