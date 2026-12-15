"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from "lucide-react";
import { api } from "@/components/api";
import { useMe } from "@/components/me";
import { AppointmentModal } from "@/components/AppointmentModal";
import { NewAppointmentModal } from "@/components/NewAppointmentModal";
import { PendingRequests } from "@/components/RequestActions";
import { StatusChip, toast } from "@/components/ui";
import {
  addDays, daysInMonth, fmtDay, fmtMonth, fmtTime, label12, localDate, localMinutes, startOfMonth, startOfWeek, todayLocal, weekday,
} from "@/components/time";
import type { Appointment, Block, Professional, Service } from "@/components/types";

type View = "day" | "week" | "month";
type Cal = { appointments: Appointment[]; blocks: Block[]; professionals: Professional[];
  business_hours: { weekday: number; is_open: boolean; open_time: string | null; close_time: string | null }[] };

const PPM = 1.15; // píxeles por minuto
const KIND = { block: "Bloqueo", break: "Descanso", vacation: "Vacaciones", holiday: "Feriado" } as Record<string, string>;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export default function AgendaPage() {
  const me = useMe()!;
  const isAdmin = me.role === "admin";
  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(todayLocal());
  const [pro, setPro] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  const [data, setData] = useState<Cal | null>(null);
  const [pending, setPending] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const range = useMemo(() => {
    if (view === "day") return { from: date, to: date };
    if (view === "week") { const s = startOfWeek(date); return { from: s, to: addDays(s, 6) }; }
    const s = startOfMonth(date); return { from: s, to: addDays(s, daysInMonth(date) - 1) };
  }, [view, date]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams(range); if (pro) q.set("professional", pro);
      const [cal, req] = await Promise.all([
        api<Cal>(`/api/admin/calendar?${q}`),
        api<{ appointments: Appointment[] }>(`/api/admin/appointments?status=pending&from=${todayLocal()}`),
      ]);
      setData(cal); setPending(req.appointments);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }, [range, pro]);
  useEffect(() => { load(); }, [load]);
  // Se actualiza sola cada minuto (cambios hechos por otra persona o por reservas en línea)
  useEffect(() => { const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]);

  const step = (n: number) => setDate(view === "day" ? addDays(date, n) : view === "week" ? addDays(date, 7 * n)
    : addDays(startOfMonth(date), n > 0 ? daysInMonth(date) : -1));

  const appts = (data?.appointments ?? []).filter((a) => a.starts_at && (showCancelled || a.status !== "cancelled"));
  const title = view === "day" ? fmtDay(date) : view === "week" ? `Semana del ${fmtDay(range.from)}` : fmtMonth(date);

  // Rango horario a dibujar: horario del negocio en esos días (con margen)
  const hours = useMemo(() => {
    const open = (data?.business_hours ?? []).filter((h) => h.is_open && h.open_time && h.close_time);
    const start = Math.min(...open.map((h) => toMin(h.open_time!)), 9 * 60);
    const end = Math.max(...open.map((h) => toMin(h.close_time!)), 18 * 60);
    const aStart = Math.min(...appts.map((a) => localMinutes(new Date(a.starts_at!))), start);
    const aEnd = Math.max(...appts.map((a) => localMinutes(new Date(a.ends_at!))), end);
    return { start: Math.floor(aStart / 60) * 60, end: Math.ceil(aEnd / 60) * 60 };
  }, [data, appts]);

  return (
    <div className="space-y-4">
      <PendingRequests items={pending} onOpen={setOpenId} onChanged={load} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="h1 mr-auto first-letter:uppercase">{title}</h1>
        <div className="flex rounded-full border border-line bg-white p-0.5 text-sm">
          {(["day", "week", "month"] as View[]).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`rounded-full px-3 py-1 ${view === v ? "bg-ink text-white" : "text-ink-soft"}`}>
              {v === "day" ? "Día" : v === "week" ? "Semana" : "Mes"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button className="btn-ghost px-2.5" onClick={() => step(-1)} aria-label="Anterior"><ChevronLeft size={16} /></button>
          <button className="btn-ghost" onClick={() => setDate(todayLocal())}>Hoy</button>
          <button className="btn-ghost px-2.5" onClick={() => step(1)} aria-label="Siguiente"><ChevronRight size={16} /></button>
          <input type="date" className="input w-auto py-1.5" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Ir a fecha" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {isAdmin && (
          <select className="input w-auto py-1.5" value={pro} onChange={(e) => setPro(e.target.value)} aria-label="Profesional">
            <option value="">Todas las profesionales</option>
            {(data?.professionals ?? []).filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <label className="flex items-center gap-1.5 text-ink-soft"><input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} /> Mostrar canceladas</label>
        <button className="btn-ghost px-2.5" onClick={load} aria-label="Actualizar"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /></button>
        {isAdmin && <button className="btn-primary ml-auto" onClick={() => setCreating(true)}><Plus size={16} /> Nueva cita</button>}
      </div>

      {data && view === "day" && (
        <div className="grid gap-4 xl:grid-cols-[1fr_260px]">
          <DayGrid date={date} appts={appts} blocks={data.blocks} hours={hours}
            professionals={[...data.professionals.filter((p) => (pro ? p.id === pro : p.active) || appts.some((a) => a.professional_id === p.id)),
              ...(!pro && appts.some((a) => !a.professional_id && localDate(new Date(a.starts_at!)) === date) ? [{ id: "", name: "Sin asignar", color: "#B99B7D", active: true }] : [])]}
            onOpen={setOpenId} />
          {isAdmin && <FreeSlots date={date} professional={pro} />}
        </div>
      )}
      {data && view === "week" && <WeekGrid from={range.from} appts={appts} blocks={data.blocks} hours={hours} onOpen={setOpenId} onDay={(d) => { setDate(d); setView("day"); }} />}
      {data && view === "month" && <MonthGrid date={date} appts={appts} onDay={(d) => { setDate(d); setView("day"); }} />}

      {data && (
        <div className="flex flex-wrap gap-3 text-xs text-ink-soft">
          {data.professionals.filter((p) => p.active).map((p) => (
            <span key={p.id} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: p.color }} /> {p.name}</span>
          ))}
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[repeating-linear-gradient(45deg,#E2D3BF_0_4px,#fff_4px_8px)]" /> Bloqueo / descanso</span>
        </div>
      )}

      {openId && data && <AppointmentModal id={openId} isAdmin={isAdmin} professionals={data.professionals} onClose={() => setOpenId(null)} onChanged={load} />}
      {creating && data && <NewAppointmentModal professionals={data.professionals} initialDate={date} onClose={() => setCreating(false)} onCreated={load} />}
    </div>
  );
}

function ApptBlock({ a, top, height, onOpen, compact }: { a: Appointment; top: number; height: number; onOpen: (id: string) => void; compact?: boolean }) {
  return (
    <button onClick={() => onOpen(a.id)} title={`${a.customer_name} · ${a.service}`}
      className={`absolute left-0.5 right-0.5 overflow-hidden rounded-lg border-l-4 px-1.5 py-1 text-left text-[0.7rem] leading-tight shadow-sm transition hover:z-10 hover:shadow-card ${a.status === "cancelled" ? "opacity-50" : a.status === "pending" ? "outline-dashed outline-2 -outline-offset-2 outline-amber-500" : ""}`}
      style={{ top, height: Math.max(height, 22), borderLeftColor: a.professional_color ?? "#B99B7D", background: `${a.professional_color ?? "#B99B7D"}22` }}>
      <span className="block truncate font-semibold text-ink">{a.customer_name}</span>
      {!compact && <span className="block truncate text-ink-soft">{a.service}</span>}
      <span className="block truncate text-ink-soft">{fmtTime(a.starts_at!)} – {fmtTime(a.ends_at!)}</span>
      {!compact && height > 70 && <span className="mt-0.5 inline-block"><StatusChip status={a.status} /></span>}
    </button>
  );
}

function HourRail({ hours }: { hours: { start: number; end: number } }) {
  const marks = [];
  for (let m = hours.start; m <= hours.end; m += 60) marks.push(m);
  return (
    <div className="relative w-14 shrink-0 text-right text-[0.65rem] text-ink-soft" style={{ height: (hours.end - hours.start) * PPM }}>
      {marks.map((m) => <span key={m} className="absolute right-1.5 -translate-y-1/2" style={{ top: (m - hours.start) * PPM }}>{label12(m)}</span>)}
    </div>
  );
}

function Lines({ hours }: { hours: { start: number; end: number } }) {
  const marks = [];
  for (let m = hours.start; m <= hours.end; m += 30) marks.push(m);
  return <>{marks.map((m) => <div key={m} className={`absolute inset-x-0 border-t ${m % 60 ? "border-line/30" : "border-line/70"}`} style={{ top: (m - hours.start) * PPM }} />)}</>;
}

function BlockShade({ b, date, hours }: { b: Block; date: string; hours: { start: number; end: number } }) {
  const s = new Date(b.starts_at), e = new Date(b.ends_at);
  const from = localDate(s) < date ? hours.start : Math.max(localMinutes(s), hours.start);
  const to = localDate(e) > date ? hours.end : Math.min(localMinutes(e), hours.end);
  if (to <= from) return null;
  return (
    <div className="absolute inset-x-0 z-0 flex items-start justify-center rounded bg-[repeating-linear-gradient(45deg,#E2D3BF55_0_6px,#ffffff00_6px_12px)] pt-1 text-[0.65rem] text-ink-soft"
      style={{ top: (from - hours.start) * PPM, height: (to - from) * PPM }}>{KIND[b.kind] ?? b.kind}{b.reason ? `: ${b.reason}` : ""}</div>
  );
}

function DayGrid({ date, appts, blocks, hours, professionals, onOpen }: {
  date: string; appts: Appointment[]; blocks: Block[]; hours: { start: number; end: number }; professionals: Professional[]; onOpen: (id: string) => void;
}) {
  const nowMin = todayLocal() === date ? localMinutes(new Date()) : null;
  if (!professionals.length) return <div className="card p-6 text-sm text-ink-soft">Aún no hay profesionales activas. Créalas en «Profesionales».</div>;
  return (
    <div className="card overflow-x-auto p-3">
      <div className="flex min-w-fit">
        <div className="w-14 shrink-0" />
        {professionals.map((p) => (
          <div key={p.id} className="min-w-[150px] flex-1 px-1 pb-2 text-center text-xs font-semibold text-ink">
            <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: p.color }} />{p.name}
          </div>
        ))}
      </div>
      <div className="flex min-w-fit">
        <HourRail hours={hours} />
        {professionals.map((p) => (
          <div key={p.id} className="relative min-w-[150px] flex-1 border-l border-line/50" style={{ height: (hours.end - hours.start) * PPM }}>
            <Lines hours={hours} />
            {blocks.filter((b) => (p.id && b.professional_id === p.id) || b.professional_id === null).map((b) => <BlockShade key={b.id} b={b} date={date} hours={hours} />)}
            {appts.filter((a) => (a.professional_id ?? "") === p.id && localDate(new Date(a.starts_at!)) === date).map((a) => {
              const s = localMinutes(new Date(a.starts_at!));
              return <ApptBlock key={a.id} a={a} top={(s - hours.start) * PPM} height={(a.duration_minutes ?? 30) * PPM} onOpen={onOpen} />;
            })}
            {nowMin !== null && nowMin >= hours.start && nowMin <= hours.end && <div className="absolute inset-x-0 z-20 border-t-2 border-red-400" style={{ top: (nowMin - hours.start) * PPM }} />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Reparte citas que se cruzan en carriles (vista semanal) */
function lanes(items: Appointment[]) {
  const sorted = [...items].sort((a, b) => a.starts_at!.localeCompare(b.starts_at!));
  const ends: number[] = []; const out = new Map<string, { lane: number; of: number }>();
  const groups: Appointment[][] = []; let cur: Appointment[] = []; let curEnd = -1;
  for (const a of sorted) {
    const s = Date.parse(a.starts_at!), e = Date.parse(a.ends_at!);
    if (cur.length && s >= curEnd) { groups.push(cur); cur = []; ends.length = 0; }
    let lane = ends.findIndex((x) => x <= s); if (lane < 0) { lane = ends.length; ends.push(e); } else ends[lane] = e;
    out.set(a.id, { lane, of: 0 }); cur.push(a); curEnd = Math.max(curEnd, e);
  }
  if (cur.length) groups.push(cur);
  for (const g of groups) { const n = Math.max(...g.map((a) => out.get(a.id)!.lane)) + 1; g.forEach((a) => (out.get(a.id)!.of = n)); }
  return out;
}

function WeekGrid({ from, appts, blocks, hours, onOpen, onDay }: {
  from: string; appts: Appointment[]; blocks: Block[]; hours: { start: number; end: number }; onOpen: (id: string) => void; onDay: (d: string) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return (
    <div className="card overflow-x-auto p-3">
      <div className="flex min-w-[900px]">
        <div className="w-14 shrink-0" />
        {days.map((d) => (
          <button key={d} onClick={() => onDay(d)} className={`flex-1 pb-2 text-center text-xs first-letter:uppercase ${d === todayLocal() ? "font-bold text-gold-deep" : "text-ink"}`}>
            {new Intl.DateTimeFormat("es-SV", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`))}
          </button>
        ))}
      </div>
      <div className="flex min-w-[900px]">
        <HourRail hours={hours} />
        {days.map((d) => {
          const dayAppts = appts.filter((a) => localDate(new Date(a.starts_at!)) === d);
          const l = lanes(dayAppts);
          return (
            <div key={d} className="relative flex-1 border-l border-line/50" style={{ height: (hours.end - hours.start) * PPM }}>
              <Lines hours={hours} />
              {blocks.filter((b) => b.professional_id === null).map((b) => <BlockShade key={b.id} b={b} date={d} hours={hours} />)}
              {dayAppts.map((a) => {
                const s = localMinutes(new Date(a.starts_at!)), { lane, of } = l.get(a.id)!;
                return (
                  <div key={a.id} className="absolute" style={{ left: `${(lane / of) * 100}%`, width: `${100 / of}%`, top: 0, bottom: 0 }}>
                    <ApptBlock a={a} top={(s - hours.start) * PPM} height={(a.duration_minutes ?? 30) * PPM} onOpen={onOpen} compact />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MonthGrid({ date, appts, onDay }: { date: string; appts: Appointment[]; onDay: (d: string) => void }) {
  const first = startOfMonth(date), n = daysInMonth(date), lead = (weekday(first) + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => addDays(first, i))];
  return (
    <div className="card p-3">
      <div className="grid grid-cols-7 gap-1 text-center text-[0.7rem] font-semibold uppercase tracking-wider text-ink-soft">
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />;
          const items = appts.filter((a) => localDate(new Date(a.starts_at!)) === d && a.status !== "cancelled");
          return (
            <button key={d} onClick={() => onDay(d)} className={`min-h-[84px] rounded-xl border p-1.5 text-left align-top text-xs hover:border-gold ${d === todayLocal() ? "border-gold-deep" : "border-line/60"} bg-white`}>
              <span className="font-semibold text-ink">{Number(d.slice(8))}</span>
              {items.length > 0 && <span className="ml-1 rounded-full bg-bg-alt px-1.5 text-[0.65rem] text-ink-soft">{items.length}</span>}
              <div className="mt-1 space-y-0.5">
                {items.slice(0, 3).map((a) => (
                  <div key={a.id} className="truncate rounded px-1 text-[0.65rem]" style={{ background: `${a.professional_color ?? "#B99B7D"}26` }}>
                    {fmtTime(a.starts_at!)} {a.customer_name}
                  </div>
                ))}
                {items.length > 3 && <div className="text-[0.65rem] text-ink-soft">+{items.length - 3} más</div>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Horarios disponibles del día para un servicio (consulta el mismo motor que la web) */
function FreeSlots({ date, professional }: { date: string; professional: string }) {
  const [services, setServices] = useState<Service[]>([]);
  const [svc, setSvc] = useState("");
  const [slots, setSlots] = useState<{ starts_at: string; label: string; end_label: string; professionals: number }[] | null>(null);
  useEffect(() => { api<{ services: Service[] }>("/api/admin/services").then((d) => {
    const s = d.services.filter((x) => x.active && x.duration_default_minutes); setServices(s); if (s[0]) setSvc(s[0].id);
  }).catch(() => {}); }, []);
  useEffect(() => {
    if (!svc) return;
    const q = new URLSearchParams({ service: svc, date }); if (professional) q.set("professional", professional);
    setSlots(null);
    api<{ slots: typeof slots }>(`/api/admin/availability?${q}`).then((r) => setSlots(r.slots ?? [])).catch(() => setSlots([]));
  }, [svc, date, professional]);
  return (
    <aside className="card h-fit p-4">
      <p className="label">Horarios disponibles</p>
      <select className="input mb-3 py-1.5" value={svc} onChange={(e) => setSvc(e.target.value)} aria-label="Servicio">
        {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      {slots === null ? <p className="text-xs text-ink-soft">Consultando…</p> : slots.length ? (
        <ul className="grid grid-cols-2 gap-1.5">
          {slots.map((s) => (
            <li key={s.starts_at} className="rounded-lg bg-emerald-50 px-2 py-1 text-[0.7rem] text-emerald-900">
              {s.label}<span className="block text-emerald-800/70">{s.professionals} disponible{s.professionals > 1 ? "s" : ""}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-ink-soft">Sin horarios libres para este servicio.</p>}
    </aside>
  );
}
