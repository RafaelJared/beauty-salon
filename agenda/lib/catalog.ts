// Consultas compartidas del catálogo y disponibilidad.
import { db } from "./db";
import { fmtTime, localDate } from "./time";

export type PublicService = {
  slug: string; name: string; description: string | null; price: string | null; price_amount: number | null;
  duration_text: string | null; duration_minutes: number | null; bookable: boolean;
};

export async function publicServices(): Promise<PublicService[]> {
  const rows = await db()<(PublicService & { has_pro: boolean })[]>`
    SELECT s.slug, s.name, s.description, s.price, s.price_amount, s.duration AS duration_text,
           s.duration_default_minutes AS duration_minutes,
           EXISTS (SELECT 1 FROM professional_services ps JOIN professionals p ON p.id = ps.professional_id
                   WHERE ps.service_id = s.id AND p.active) AS has_pro
    FROM services s WHERE s.active AND s.slug IS NOT NULL ORDER BY s.sort_order, s.name`;
  return rows.map(({ has_pro, ...s }) => ({ ...s, bookable: s.duration_minutes !== null && has_pro }));
}

export async function serviceBySlug(slug: string) {
  const [s] = await db()<{ id: string; name: string; price: string | null; price_amount: number | null;
    duration_default_minutes: number | null; buffer_minutes: number }[]>`
    SELECT id, name, price, price_amount, duration_default_minutes, buffer_minutes
    FROM services WHERE slug = ${slug} AND active`;
  return s ?? null;
}

export type Slot = { starts_at: string; ends_at: string; label: string; end_label: string; professionals: number };

export async function slotsFor(serviceId: string, date: string, opts: { professionalId?: string | null; duration?: number | null; ignore?: string | null; admin?: boolean } = {}): Promise<Slot[]> {
  const rows = await db()<{ starts_at: Date; ends_at: Date; professional_ids: string[] }[]>`
    SELECT starts_at, ends_at, professional_ids
    FROM available_slots(${serviceId}, ${date}::date, ${opts.professionalId ?? null}, ${opts.duration ?? null},
                         ${opts.ignore ?? null}, ${opts.admin ?? false})`;
  return rows.map((r) => ({
    starts_at: r.starts_at.toISOString(), ends_at: r.ends_at.toISOString(),
    label: fmtTime(r.starts_at), end_label: fmtTime(r.ends_at), professionals: r.professional_ids.length,
  }));
}

/** Días con al menos un horario libre (para marcar el calendario del cliente) */
export async function availableDates(serviceId: string, from: string, days: number) {
  const rows = await db()<{ d: string; n: number }[]>`
    SELECT to_char(d::date, 'YYYY-MM-DD') AS d,
           (SELECT COUNT(*)::int FROM available_slots(${serviceId}, d::date)) AS n
    FROM generate_series(${from}::date, ${from}::date + (${days} - 1), INTERVAL '1 day') AS d`;
  return rows.map((r) => ({ date: r.d, available: r.n > 0, slots: r.n }));
}

export const isToday = (d: Date) => localDate(d) === localDate(new Date());
