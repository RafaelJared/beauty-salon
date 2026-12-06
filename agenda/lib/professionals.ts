// Validación de profesionales: datos, servicios autorizados y turnos.
import { email, isColor, isTime, isUuid, phone, text } from "./validate";

export type Shift = { weekday: number; start_time: string; end_time: string };
export type ProfessionalInput = Partial<{
  name: string; phone: string | null; email: string | null; color: string; active: boolean;
  service_ids: string[]; hours: Shift[];
}>;

export function parseProfessional(b: Record<string, unknown> | null, creating: boolean): { value: ProfessionalInput } | { error: string } {
  if (!b) return { error: "Datos inválidos." };
  const v: ProfessionalInput = {};
  const has = (k: string) => b[k] !== undefined;
  if (creating || has("name")) {
    const n = text(b.name, 80);
    if (!n) return { error: "El nombre es obligatorio." };
    v.name = n;
  }
  if (has("phone")) {
    if (b.phone === null || b.phone === "") v.phone = null;
    else { const p = phone(b.phone); if (!p) return { error: "Teléfono inválido." }; v.phone = p; }
  }
  if (has("email")) {
    if (b.email === null || b.email === "") v.email = null;
    else { const e = email(b.email); if (!e) return { error: "Email inválido." }; v.email = e; }
  }
  if (has("color")) { if (!isColor(b.color)) return { error: "Color inválido." }; v.color = b.color; }
  if (has("active")) { if (typeof b.active !== "boolean") return { error: "Estado inválido." }; v.active = b.active; }
  if (has("service_ids")) {
    if (!Array.isArray(b.service_ids) || b.service_ids.length > 100 || !b.service_ids.every(isUuid)) return { error: "Servicios inválidos." };
    v.service_ids = [...new Set(b.service_ids as string[])];
  }
  if (has("hours")) {
    if (!Array.isArray(b.hours) || b.hours.length > 50) return { error: "Horario inválido." };
    const hours: Shift[] = [];
    for (const h of b.hours as Record<string, unknown>[]) {
      const wd = Number(h?.weekday);
      if (!Number.isInteger(wd) || wd < 0 || wd > 6 || !isTime(h?.start_time) || !isTime(h?.end_time) || h.start_time >= h.end_time) {
        return { error: "Cada turno necesita día, hora de inicio y una hora de fin posterior." };
      }
      hours.push({ weekday: wd, start_time: h.start_time as string, end_time: h.end_time as string });
    }
    // Turnos del mismo día que se cruzan
    for (const a of hours) for (const c of hours) {
      if (a !== c && a.weekday === c.weekday && a.start_time < c.end_time && c.start_time < a.end_time) {
        return { error: "Hay turnos que se cruzan en el mismo día." };
      }
    }
    v.hours = hours;
  }
  return { value: v };
}
