// Fechas en la zona horaria del negocio (America/El_Salvador, UTC−6 sin horario de verano).
// En la base todo se guarda como timestamptz (instante exacto); aquí solo se formatea.

export const TZ = "America/El_Salvador";

const parts = (d: Date) => {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
};

/** Fecha local AAAA-MM-DD de un instante */
export const localDate = (d: Date) => parts(d).date;
/** Hora local HH:MM (24 h) de un instante */
export const localTime = (d: Date) => parts(d).time;

/** "2026-12-07" + "09:30" en hora de El Salvador → instante */
export function fromLocal(date: string, time: string): Date {
  // El Salvador no usa horario de verano: desfase fijo −06:00
  return new Date(`${date}T${time}:00-06:00`);
}

export const todayLocal = () => localDate(new Date());

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 9:00 a. m. */
export const fmtTime = (d: Date) =>
  new Intl.DateTimeFormat("es-SV", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d);

/** lunes, 7 de diciembre de 2026 */
export const fmtDateLong = (d: Date) =>
  new Intl.DateTimeFormat("es-SV", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);

/** 2 h 30 min */
export function fmtDuration(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
