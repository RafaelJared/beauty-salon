// Validación de entradas del lado del servidor.

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function text(value: unknown, maxLen: number, minLen = 1): string | null {
  if (typeof value !== "string") return null;
  const v = value.replace(CONTROL_CHARS, "").trim();
  return v.length >= minLen && v.length <= maxLen ? v : null;
}

/** undefined = no vino; null = vino pero es inválido; "" se trata como vacío */
export function optText(value: unknown, maxLen: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return "";
  return text(value, maxLen);
}

export function phone(value: unknown): string | null {
  const v = text(value, 25);
  if (!v || !/^[+\d\s()-]+$/.test(v)) return null;
  const digits = v.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? v : null;
}

/** Igual que normalize_phone() en SQL: 8 dígitos locales → 503XXXXXXXX */
export function normalizePhone(value: string): string | null {
  const d = value.replace(/\D/g, "");
  if (d.length < 8 || d.length > 15) return null;
  return d.length === 8 ? `503${d}` : d;
}

export function email(value: unknown): string | null {
  const v = text(value, 120);
  return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.toLowerCase() : null;
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

export const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export const isSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,60}$/.test(v);

/** Fecha y hora ISO 8601 con zona → Date */
export function instant(v: unknown): Date | null {
  if (typeof v !== "string" || v.length > 40 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function int(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export const isColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v);

export const isUsername = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9._-]{3,40}$/.test(v);

/** Contraseña: 12+ caracteres, no puede ser solo dígitos */
export const strongPassword = (v: unknown): v is string =>
  typeof v === "string" && v.length >= 12 && v.length <= 200 && !/^\d+$/.test(v);
