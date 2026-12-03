// Autenticación del panel de administración (solo servidor).
//
// - La contraseña NO está en el código: se guarda su hash scrypt en la
//   variable de entorno ADMIN_PASSWORD_HASH (genérala con
//   `node scripts/hash-admin-password.mjs`).
// - La sesión es una cookie firmada con HMAC-SHA256 (ADMIN_SESSION_SECRET),
//   HttpOnly + Secure + SameSite=Strict, que expira en 8 horas.
// - Cambiar ADMIN_SESSION_SECRET invalida de inmediato todas las sesiones.

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

export const SESSION_COOKIE = "aure_admin_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 horas

const SCRYPT_MAXMEM = 128 * 1024 * 1024;

function sessionSecret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

/** ¿Están configuradas las variables necesarias para el panel? */
export function adminAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD_HASH && sessionSecret());
}

/**
 * Formato del hash: scrypt:N:r:p:salBase64:hashBase64
 * (se usa ":" y no "$" porque Next.js interpreta "$" en los archivos .env)
 * (lo genera scripts/hash-admin-password.mjs)
 */
export function verifyAdminPassword(password: string): boolean {
  const stored = process.env.ADMIN_PASSWORD_HASH;
  if (!stored || typeof password !== "string" || password.length === 0 || password.length > 256) {
    return false;
  }
  const parts = stored.split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, nStr, rStr, pStr, saltB64, hashB64] = parts;
  const N = Number(nStr), r = Number(rStr), p = Number(pStr);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;

  try {
    const expected = Buffer.from(hashB64, "base64");
    const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, {
      N, r, p, maxmem: SCRYPT_MAXMEM,
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** Crea el valor de la cookie de sesión: exp.nonce.firma */
export function createSessionToken(): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const nonce = randomBytes(16).toString("base64url");
  const payload = `${exp}.${nonce}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function isValidSessionToken(token: string | undefined): boolean {
  const secret = sessionSecret();
  if (!secret || !token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const expected = Buffer.from(sign(`${expStr}.${nonce}`, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  const exp = Number(expStr);
  return Number.isFinite(exp) && exp > Math.floor(Date.now() / 1000);
}

export function isAdminRequest(req: NextRequest): boolean {
  return isValidSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};
