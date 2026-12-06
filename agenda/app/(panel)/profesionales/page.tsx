"use client";
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/components/api";
import { Empty, Field, Modal, toast } from "@/components/ui";
import { WEEKDAYS } from "@/components/time";
import type { Service } from "@/components/types";

type Shift = { weekday: number; start_time: string; end_time: string };
type Pro = { id: string; name: string; phone: string | null; email: string | null; color: string; active: boolean; service_ids: string[]; hours: Shift[]; upcoming: number };

export default function ProfesionalesPage() {
  const [rows, setRows] = useState<Pro[] | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [edit, setEdit] = useState<Pro | "new" | null>(null);
  const load = () => api<{ professionals: Pro[] }>("/api/admin/professionals").then((d) => setRows(d.professionals)).catch((e) => toast.error(e.message));
  useEffect(() => { load(); api<{ services: Service[] }>("/api/admin/services").then((d) => setServices(d.services.filter((s) => s.active))).catch(() => {}); }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="h1 mr-auto">Profesionales</h1>
        <button className="btn-primary" onClick={() => setEdit("new")}><Plus size={16} /> Nueva profesional</button>
      </div>
      <p className="max-w-3xl text-sm text-ink-soft">Cada profesional tiene su propio horario y servicios. Las reservas se asignan solas a quien esté libre y
        autorizada, repartiendo la carga. Vacaciones y descansos puntuales se registran en «Horarios y bloqueos».</p>
      {rows === null ? <Empty>Cargando…</Empty> : rows.length === 0 ? <Empty>Aún no hay profesionales. Crea la primera para empezar a recibir reservas.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => (
            <button key={p.id} onClick={() => setEdit(p)} className={`card p-4 text-left hover:border-gold ${p.active ? "" : "opacity-60"}`}>
              <p className="flex items-center gap-2 font-display text-xl"><span className="h-3 w-3 rounded-full" style={{ background: p.color }} />{p.name}
                {!p.active && <span className="font-body text-xs text-ink-soft">(inactiva)</span>}</p>
              <p className="mt-1 text-xs text-ink-soft">{p.service_ids.length} servicios · {p.upcoming} citas próximas</p>
              <ul className="mt-2 space-y-0.5 text-xs text-ink-soft">
                {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
                  const s = p.hours.filter((h) => h.weekday === wd);
                  return <li key={wd}><b className="text-ink">{WEEKDAYS[wd].slice(0, 3)}</b> {s.length ? s.map((h) => `${h.start_time}–${h.end_time}`).join(", ") : "libre"}</li>;
                })}
              </ul>
            </button>
          ))}
        </div>
      )}
      {edit && <ProForm pro={edit === "new" ? null : edit} services={services} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function ProForm({ pro, services, onClose, onSaved }: { pro: Pro | null; services: Service[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(pro?.name ?? ""); const [phone, setPhone] = useState(pro?.phone ?? ""); const [email, setEmail] = useState(pro?.email ?? "");
  const [color, setColor] = useState(pro?.color ?? "#B99B7D"); const [active, setActive] = useState(pro?.active ?? true);
  const [svc, setSvc] = useState<string[]>(pro?.service_ids ?? services.map((s) => s.id));
  const [hours, setHours] = useState<Shift[]>(pro?.hours ?? [1, 2, 3, 4, 5, 6].map((wd) => ({ weekday: wd, start_time: "09:00", end_time: "18:00" })));
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api<{ upcoming_appointments?: number }>(pro ? `/api/admin/professionals/${pro.id}` : "/api/admin/professionals", {
        method: pro ? "PATCH" : "POST", json: { name, phone: phone || null, email: email || null, color, active, service_ids: svc, hours } });
      toast.ok(pro && !active && r.upcoming_appointments ? `Guardado. Tiene ${r.upcoming_appointments} citas próximas: reasígnalas.` : "Guardado");
      onSaved();
    } catch (err) { toast.error(err instanceof ApiError ? err.message : "No se pudo guardar."); } finally { setBusy(false); }
  };
  const setShift = (i: number, k: keyof Shift, v: string) => setHours(hours.map((h, j) => (j === i ? { ...h, [k]: k === "weekday" ? Number(v) : v } : h)));

  return (
    <Modal title={pro ? pro.name : "Nueva profesional"} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2"><Field label="Nombre"><input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} required /></Field></div>
          <Field label="Teléfono"><input className="input" maxLength={25} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Color en agenda"><input type="color" className="input h-[38px] p-1" value={color} onChange={(e) => setColor(e.target.value)} /></Field>
          <div className="sm:col-span-2"><Field label="Email"><input type="email" className="input" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} /></Field></div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Activa (recibe citas)</label>
        </div>
        <div>
          <p className="label">Servicios que realiza</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {services.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={svc.includes(s.id)}
                onChange={(e) => setSvc(e.target.checked ? [...svc, s.id] : svc.filter((x) => x !== s.id))} /> {s.name}</label>
            ))}
          </div>
        </div>
        <div>
          <p className="label">Horario semanal</p>
          <p className="mb-2 text-xs text-ink-soft">Para un descanso fijo (ej. almuerzo) agrega dos turnos el mismo día: 9:00–13:00 y 14:00–18:00.</p>
          <div className="space-y-1.5">
            {hours.map((h, i) => (
              <div key={i} className="flex items-center gap-2">
                <select className="input w-36" value={h.weekday} onChange={(e) => setShift(i, "weekday", e.target.value)} aria-label="Día">
                  {WEEKDAYS.map((d, wd) => <option key={wd} value={wd}>{d}</option>)}
                </select>
                <input type="time" className="input w-32" value={h.start_time} onChange={(e) => setShift(i, "start_time", e.target.value)} aria-label="Entrada" required />
                <span className="text-ink-soft">a</span>
                <input type="time" className="input w-32" value={h.end_time} onChange={(e) => setShift(i, "end_time", e.target.value)} aria-label="Salida" required />
                <button type="button" className="rounded-full p-2 text-ink-soft hover:text-red-700" onClick={() => setHours(hours.filter((_, j) => j !== i))} aria-label="Quitar turno"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
          <button type="button" className="btn-ghost mt-2" onClick={() => setHours([...hours, { weekday: 1, start_time: "09:00", end_time: "13:00" }])}><Plus size={14} /> Agregar turno</button>
        </div>
        <button className="btn-primary" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      </form>
    </Modal>
  );
}
