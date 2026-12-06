// Utilidades de fecha para el navegador, siempre en hora de El Salvador.
export const TZ = "America/El_Salvador";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-SV", { timeZone: TZ, ...o });

export const localDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const localMinutes = (d: Date) => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d).split(":");
  return Number(p[0]) * 60 + Number(p[1]);
};
export const todayLocal = () => localDate(new Date());
export const fromLocal = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00-06:00`);
export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const startOfWeek = (date: string) => addDays(date, -((weekday(date) + 6) % 7)); // lunes
export const startOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
export const daysInMonth = (date: string) => {
  const [y, m] = date.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
export const fmtTime = (iso: string) => fmt({ hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
export const fmtDate = (iso: string) => fmt({ weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
export const fmtDateLong = (iso: string) => fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
export const fmtDay = (date: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00-06:00`));
export const fmtMonth = (date: string) => fmt({ month: "long", year: "numeric" }).format(new Date(`${date}T12:00:00-06:00`));
export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const label12 = (min: number) => { const h = Math.floor(min / 60), m = min % 60; return `${((h + 11) % 12) + 1}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "a. m." : "p. m."}`; };
export function fmtDuration(min: number | null | undefined) {
  if (min == null) return "—";
  const h = Math.floor(min / 60), m = min % 60;
  return !h ? `${m} min` : m ? `${h} h ${m} min` : `${h} h`;
}
export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
