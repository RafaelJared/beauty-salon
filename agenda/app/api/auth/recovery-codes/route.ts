import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { accessLog, decryptSecret, generateRecoveryCodes, requireStaff, verifyTotp } from "@/lib/auth";
import { json, jsonError, readJson, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Cuántos códigos de recuperación quedan sin usar */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  const [r] = await db()<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM staff_recovery_codes WHERE user_id = ${auth.staff.id} AND used_at IS NULL`;
  return json({ remaining: r.n });
}

/** Generar códigos nuevos (invalida los anteriores). Exige un código actual de la app. */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  if (!auth.staff.totp_enabled) return jsonError("Primero activa la verificación en dos pasos.", 400);
  const body = await readJson(req, 500);
  const code = typeof body?.code === "string" ? body.code.replace(/\s/g, "") : "";
  try {
    const [u] = await db()<{ totp_secret_enc: string | null }[]>`SELECT totp_secret_enc FROM staff_users WHERE id = ${auth.staff.id}`;
    const secret = u?.totp_secret_enc ? decryptSecret(u.totp_secret_enc) : null;
    if (!secret || !verifyTotp(secret, code)) return jsonError("Código incorrecto.", 400);
    const recovery_codes = await generateRecoveryCodes(auth.staff.id);
    await accessLog("recovery_codes_generated", req, auth.staff);
    return json({ recovery_codes });
  } catch (e) {
    return serverError("auth/recovery-codes", e);
  }
}
