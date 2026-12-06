// Validación de los datos de un servicio (crear / editar).
import { int, optText, text } from "./validate";

export type ServiceInput = Partial<{
  name: string; slug: string; description: string | null; price: string | null; price_amount: number | null;
  duration_text: string | null; duration_min_minutes: number | null; duration_max_minutes: number | null;
  duration_default_minutes: number | null; buffer_minutes: number; popular: boolean; active: boolean; sort_order: number;
}>;

const slugify = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export function parseServiceInput(b: Record<string, unknown> | null, creating: boolean): { value: ServiceInput } | { error: string } {
  if (!b) return { error: "Datos inválidos." };
  const v: ServiceInput = {};
  const has = (k: string) => b[k] !== undefined;

  if (creating || has("name")) {
    const name = text(b.name, 80);
    if (!name) return { error: "El nombre es obligatorio (máx. 80 caracteres)." };
    v.name = name;
    if (creating) v.slug = slugify(name);
  }
  for (const [k, max] of [["description", 500], ["price", 40], ["duration_text", 40]] as const) {
    if (has(k)) {
      const t = optText(b[k], max);
      if (t === null) return { error: `Campo inválido: ${k}.` };
      v[k] = t === "" ? null : t;
    }
  }
  if (has("price_amount")) {
    const n = b.price_amount === null || b.price_amount === "" ? null : Number(b.price_amount);
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > 100000)) return { error: "Precio inválido." };
    v.price_amount = n === null ? null : Math.round(n * 100) / 100;
  }
  for (const k of ["duration_min_minutes", "duration_max_minutes", "duration_default_minutes"] as const) {
    if (has(k)) {
      if (b[k] === null || b[k] === "") { v[k] = null; continue; }
      const n = int(b[k], 5, 720);
      if (n === null) return { error: "Las duraciones deben estar entre 5 y 720 minutos." };
      v[k] = n;
    }
  }
  if (has("buffer_minutes")) {
    const n = int(b.buffer_minutes, 0, 120);
    if (n === null) return { error: "El tiempo de preparación debe estar entre 0 y 120 minutos." };
    v.buffer_minutes = n;
  }
  if (has("sort_order")) {
    const n = int(b.sort_order, 0, 9999);
    if (n === null) return { error: "Orden inválido." };
    v.sort_order = n;
  }
  for (const k of ["popular", "active"] as const) {
    if (has(k)) {
      if (typeof b[k] !== "boolean") return { error: `Campo inválido: ${k}.` };
      v[k] = b[k] as boolean;
    }
  }
  const { duration_min_minutes: mn, duration_max_minutes: mx, duration_default_minutes: df } = v;
  if (mn != null && mx != null && mn > mx) return { error: "La duración mínima no puede ser mayor que la máxima." };
  if (df != null && ((mn != null && df < mn) || (mx != null && df > mx))) {
    return { error: "La duración predeterminada debe estar entre la mínima y la máxima." };
  }
  return { value: v };
}
