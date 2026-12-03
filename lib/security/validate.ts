// Validación de entradas del lado del servidor.

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Texto limpio: recorta espacios, quita caracteres de control y limita longitud */
export function cleanText(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.replace(CONTROL_CHARS, "").trim();
  if (v.length === 0 || v.length > maxLen) return null;
  return v;
}

export function optionalText(value: unknown, maxLen: number): string | null | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return cleanText(value, maxLen);
}

/** Teléfono: solo dígitos, espacios, +, -, paréntesis; 8–15 dígitos */
export function cleanPhone(value: unknown): string | null {
  const v = cleanText(value, 25);
  if (!v || !/^[+\d\s()-]+$/.test(v)) return null;
  const digits = v.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? v : null;
}

/** Fecha AAAA-MM-DD válida y no en el pasado */
export function cleanFutureDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return null;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return d >= today ? value : null;
}

/** Hora con el formato que usa el formulario: "9:00 AM" */
export function cleanTime(value: unknown): string | null {
  return typeof value === "string" && /^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/.test(value) ? value : null;
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

export const APPOINTMENT_STATUSES = ["pending", "confirmed", "cancelled"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const isStatus = (v: unknown): v is AppointmentStatus =>
  typeof v === "string" && (APPOINTMENT_STATUSES as readonly string[]).includes(v);

/** Solo enlaces https hacia los dominios indicados (evita javascript: y redirecciones abiertas) */
export function safeHttpsUrl(value: unknown, allowedHosts: string[]): string | null {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:") return null;
    const ok = allowedHosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
    return ok ? u.toString() : null;
  } catch {
    return null;
  }
}
