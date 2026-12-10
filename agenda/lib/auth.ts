// Autenticación del personal de la agenda.
//
// - Contraseñas con scrypt (parámetros OWASP) y comparación en tiempo constante.
// - Sesiones en la base: la cookie lleva un token aleatorio y la base guarda solo
//   su hash, así cerrar sesión o desactivar a alguien corta el acceso al instante.
// - Bloqueo por usuario tras 5 intentos fallidos (15 min) + límite por IP.
// - Verificación en dos pasos opcional (TOTP, RFC 6238) con el secreto cifrado.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import { db } from "./db";
import { isSameOrigin, json, jsonError, auditLog, ipHash } from "./http";

export type Role = "admin" | "professional";
export type Staff = {
  id: string; username: string; display_name: string; email: string | null; role: Role;
  professional_id: string | null; totp_enabled: boolean; session_id: string;
};

const SESSION_HOURS = 12;          // duración máxima de una sesión
export const IDLE_MINUTES = 30;    // se cierra sola tras 30 min sin actividad

/** Con ADMIN_MFA_REQUIRED=true la verificación en dos pasos es obligatoria para administración.
 *  Sin esa variable es opcional: cada quien puede activarla en «Mi cuenta». */
export const adminMfaRequired = () => process.env.ADMIN_MFA_REQUIRED === "true";
export const mfaSetupRequired = (s: Pick<Staff, "role" | "totp_enabled">) => adminMfaRequired() && s.role === "admin" && !s.totp_enabled;
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-agenda_session" : "agenda_session";
export const cookieOptions = {
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/",
};

// ─── Contraseñas ────────────────────────────────────────────────────
const N = 2 ** 15, R = 8, P = 3, KEYLEN = 64, MAXMEM = 128 * 1024 * 1024;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64"), hash.toString("base64")].join(":");
}

// Hash ficticio para que un usuario inexistente tarde lo mismo que uno real
const DUMMY_HASH = hashPassword(randomBytes(12).toString("hex"));

export function verifyPassword(password: string, stored: string | null): boolean {
  const parts = (stored ?? DUMMY_HASH).split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt" || typeof password !== "string" || password.length > 200) return false;
  const [, n, r, p, salt, hash] = parts;
  try {
    const expected = Buffer.from(hash, "base64");
    const actual = scryptSync(password, Buffer.from(salt, "base64"), expected.length,
      { N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM });
    return actual.length === expected.length && timingSafeEqual(actual, expected) && stored !== null;
  } catch {
    return false;
  }
}

// ─── TOTP (verificación en dos pasos) ───────────────────────────────
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(s: string): Buffer {
  let bits = 0, value = 0; const out: number[] = [];
  for (const c of s.replace(/=+$/, "").toUpperCase()) {
    const i = B32.indexOf(c); if (i < 0) continue;
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1_000_000).padStart(6, "0");
}
export function verifyTotp(secretB32: string, code: string, now = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const secret = base32Decode(secretB32);
  const step = Math.floor(now / 30_000);
  return [-1, 0, 1].some((w) => {
    const a = Buffer.from(hotp(secret, step + w)), b = Buffer.from(code);
    return timingSafeEqual(a, b);
  });
}
export const newTotpSecret = () => base32Encode(randomBytes(20));

export function totpKey(): Buffer | null {
  const k = process.env.TOTP_ENCRYPTION_KEY;
  if (!k) return null;
  const buf = Buffer.from(k, "base64");
  return buf.length === 32 ? buf : null;
}
export const totpAvailable = () => totpKey() !== null;

export function encryptSecret(plain: string): string {
  const key = totpKey();
  if (!key) throw new Error("TOTP_ENCRYPTION_KEY no configurada");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(":");
}
export function decryptSecret(stored: string): string | null {
  const key = totpKey();
  const [v, iv, tag, data] = stored.split(":");
  if (!key || v !== "v1") return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// ─── Sesiones ───────────────────────────────────────────────────────
const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createSession(userId: string, ipHashValue: string, userAgent = ""): Promise<{ token: string; maxAge: number }> {
  const token = randomBytes(32).toString("base64url");
  const sql = db();
  await sql`INSERT INTO staff_sessions (user_id, token_hash, expires_at, ip_hash, user_agent)
            VALUES (${userId}, ${tokenHash(token)}, NOW() + make_interval(hours => ${SESSION_HOURS}), ${ipHashValue},
                    ${userAgent.slice(0, 200) || null})`;
  await sql`UPDATE staff_users SET last_login_at = NOW(), failed_attempts = 0, locked_until = NULL WHERE id = ${userId}`;
  // Limpieza de sesiones vencidas
  await sql`DELETE FROM staff_sessions WHERE expires_at < NOW() - INTERVAL '7 days'`;
  return { token, maxAge: SESSION_HOURS * 3600 };
}

export async function revokeSession(token: string | undefined) {
  if (!token) return;
  await db()`UPDATE staff_sessions SET revoked_at = NOW() WHERE token_hash = ${tokenHash(token)} AND revoked_at IS NULL`;
}

export async function revokeAllSessions(userId: string) {
  await db()`UPDATE staff_sessions SET revoked_at = NOW() WHERE user_id = ${userId} AND revoked_at IS NULL`;
}

export async function currentStaff(req: NextRequest): Promise<Staff | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const sql = db();
  const [row] = await sql<(Staff & { idle: boolean; touch: boolean })[]>`
    SELECT u.id, u.username, u.display_name, u.email, u.role, u.professional_id, u.totp_enabled, s.id AS session_id,
           s.last_seen_at < NOW() - make_interval(mins => ${IDLE_MINUTES}) AS idle,
           s.last_seen_at < NOW() - INTERVAL '1 minute' AS touch
    FROM staff_sessions s JOIN staff_users u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash(token)} AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.active`;
  if (!row) return null;
  if (row.idle) {
    // Sesión inactiva demasiado tiempo: se revoca en el servidor
    await sql`UPDATE staff_sessions SET revoked_at = NOW() WHERE id = ${row.session_id}`;
    await accessLog("session_expired", req, { id: row.id, username: row.username });
    return null;
  }
  if (row.touch) await sql`UPDATE staff_sessions SET last_seen_at = NOW() WHERE id = ${row.session_id}`;
  const { idle: _i, touch: _t, ...staff } = row;
  return staff;
}

/** Registro persistente de accesos (además del log del hosting) */
export async function accessLog(event: string, req: NextRequest, user?: { id?: string | null; username?: string | null }) {
  const ua = (req.headers.get("user-agent") ?? "").slice(0, 200) || null;
  await db()`INSERT INTO staff_access_log (user_id, username, event, ip_hash, user_agent)
             VALUES (${user?.id ?? null}, ${user?.username?.slice(0, 80) ?? null}, ${event}, ${ipHash(req)}, ${ua})`.catch(() => {});
  auditLog(event, req, { user: user?.username ?? null });
}

// ─── Códigos de recuperación (verificación en dos pasos) ────────────
const recoveryHash = (code: string) =>
  createHmac("sha256", totpKey() ?? Buffer.from("sin-clave")).update(code.toUpperCase().replace(/[^A-Z2-7]/g, "")).digest("hex");

/** Genera 10 códigos nuevos (invalida los anteriores). Solo se muestran una vez. */
export async function generateRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: 10 }, () => {
    const c = base32Encode(randomBytes(10)).slice(0, 10);
    return `${c.slice(0, 5)}-${c.slice(5)}`;
  });
  await db().begin(async (tx) => {
    await tx`DELETE FROM staff_recovery_codes WHERE user_id = ${userId}`;
    for (const c of codes) await tx`INSERT INTO staff_recovery_codes (user_id, code_hash) VALUES (${userId}, ${recoveryHash(c)})`;
  });
  return codes;
}

/** Usa un código de recuperación (una sola vez). Devuelve true si era válido. */
export async function consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
  if (!/^[A-Za-z2-7]{5}-?[A-Za-z2-7]{5}$/.test(code.trim())) return false;
  const r = await db()`UPDATE staff_recovery_codes SET used_at = NOW()
                       WHERE user_id = ${userId} AND code_hash = ${recoveryHash(code.trim())} AND used_at IS NULL RETURNING id`;
  return r.length === 1;
}

/**
 * Exige sesión del personal (y un rol, si se indica). En métodos que modifican
 * datos también exige el mismo origen (CSRF). La administración sin verificación
 * en dos pasos solo puede configurarla (allowMfaSetup). Devuelve el usuario o un error.
 */
export async function requireStaff(req: NextRequest, roles?: Role[], opts: { allowMfaSetup?: boolean } = {}) {
  const staff = await currentStaff(req);
  if (!staff) {
    auditLog("access_denied", req, { reason: "no_session", method: req.method });
    return { error: jsonError("Tu sesión expiró. Vuelve a ingresar.", 401) };
  }
  if (!["GET", "HEAD"].includes(req.method) && !isSameOrigin(req)) {
    auditLog("csrf_rejected", req, { user: staff.username });
    return { error: jsonError("Origen no permitido.", 403) };
  }
  if (mfaSetupRequired(staff) && !opts.allowMfaSetup) {
    auditLog("access_denied", req, { reason: "mfa_setup_required", user: staff.username });
    return { error: json({ error: "Activa la verificación en dos pasos para continuar.", code: "MFA_SETUP_REQUIRED" }, 403) };
  }
  if (roles && !roles.includes(staff.role)) {
    auditLog("access_denied", req, { reason: "role", user: staff.username, method: req.method });
    return { error: jsonError("No tienes permiso para esta acción.", 403) };
  }
  return { staff };
}

export const actorOf = (s: Staff) => `${s.role}:${s.username}`;
