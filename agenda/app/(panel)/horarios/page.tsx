"use client";
import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { api, ApiError } from "@/components/api";
import { Empty, Field, toast } from "@/components/ui";
import { WEEKDAYS, fmtDateLong, fmtTime, fromLocal, todayLocal } from "@/components/time";
import type { Block, Professional } from "@/components/types";

type BH = { weekday: number; is_open: boolean; open_time: string | null; close_time: string | null };
type Settings = { timezone: string; slot_step_minutes: number; min_lead_minutes: number; max_days_ahead: number };
const KIND: Record<string, string> = { block: "Bloqueo", break: "Descanso", vacation: "Vacaciones", holiday: "Feriado / cierre" };

export default function HorariosPage() {
  const [bh, setBh] = useState<BH[]>([]); const [st, setSt] = useState<Settings | null>(null);
  const [blocks, setBlocks] = useState<Block[] | null>(null); const [pros, setPros] = useState<Professional[]>([]);
  const [form, setForm] = useState({ professional_id: "", kind: "vacation", from_date: todayLocal(), from_time: "00:00", to_date: todayLocal(), to_time: "23:59", reason: "" });
  const [conflicts, setConflicts] = useState<{ name: string; service: string; starts_at: string }[] | null>(null);

  const load = () => {
    api<{ settings: Settings; business_hours: BH[] }>("/api/admin/settings").then((d) => { setSt(d.settings); setBh(d.business_hours); }).catch((e) => toast.error(e.message));
    api<{ blocks: Block[] }>("/api/admin/blocks").then((d) => setBlocks(d.blocks)).catch(() => {});
  };
  useEffect(() => { load(); api<{ professionals: Professional[] }>("/api/admin/professionals").then((d) => setPros(d.professionals.filter((p) => p.active))).catch(() => {}); }, []);

  const saveSettings = async () => {
    try { await api("/api/admin/settings", { method: "PUT", json: { ...st, business_hours: bh } }); toast.ok("Horario guardado"); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "No se pudo guardar."); }
  };
  const addBlock = async (force = false) => {
    try {
      await api("/api/admin/blocks", { method: "POST", json: {
        professional_id: form.professional_id || null, kind: form.kind, reason: form.reason || null, force,
        starts_at: fromLocal(form.from_date, form.from_time).toISOString(), ends_at: fromLocal(form.to_date, form.to_time).toISOString() } });
      toast.ok("Bloqueo registrado"); setConflicts(null); setForm({ ...form, reason: "" }); load();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setConflicts((e.data.conflicts as typeof conflicts) ?? []);
      else toast.error(e instanceof ApiError ? e.message : "No se pudo guardar.");
    }
  };
  const del = async (id: string) => {
    if (!confirm("¿Eliminar este bloqueo? El horario volverá a estar disponible.")) return;
    try { await api(`/api/admin/blocks/${id}`, { method: "DELETE" }); toast.ok("Bloqueo eliminado"); load(); }
    catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div className="space-y-6">
      <h1 className="h1">Horarios y bloqueos</h1>
      <section className="card space-y-3 p-4">
        <p className="label">Días y horario de atención del salón</p>
        <div className="space-y-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
            const h = bh.find((x) => x.weekday === wd); if (!h) return null;
            const upd = (p: Partial<BH>) => setBh(bh.map((x) => (x.weekday === wd ? { ...x, ...p } : x)));
            return (
              <div key={wd} className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex w-32 items-center gap-2"><input type="checkbox" checked={h.is_open} onChange={(e) => upd({ is_open: e.target.checked, open_time: h.open_time ?? "09:00", close_time: h.close_time ?? "18:00" })} /> {WEEKDAYS[wd]}</label>
                {h.is_open ? <>
                  <input type="time" className="input w-32" value={h.open_time ?? ""} onChange={(e) => upd({ open_time: e.target.value })} aria-label="Apertura" />
                  <span className="text-ink-soft">a</span>
                  <input type="time" className="input w-32" value={h.close_time ?? ""} onChange={(e) => upd({ close_time: e.target.value })} aria-label="Cierre" />
                </> : <span className="text-ink-soft">Cerrado</span>}
              </div>
            );
          })}
        </div>
        {st && (
          <div className="grid gap-3 border-t border-line/60 pt-3 sm:grid-cols-3">
            <Field label="Intervalo entre horarios (min)" hint="Cada cuánto se ofrecen horas: 30 = 9:00, 9:30…"><input type="number" min={5} max={120} className="input" value={st.slot_step_minutes} onChange={(e) => setSt({ ...st, slot_step_minutes: Number(e.target.value) })} /></Field>
            <Field label="Anticipación mínima (min)" hint="Para reservas en línea"><input type="number" min={0} max={10080} className="input" value={st.min_lead_minutes} onChange={(e) => setSt({ ...st, min_lead_minutes: Number(e.target.value) })} /></Field>
            <Field label="Reservar hasta (días)"><input type="number" min={1} max={365} className="input" value={st.max_days_ahead} onChange={(e) => setSt({ ...st, max_days_ahead: Number(e.target.value) })} /></Field>
          </div>
        )}
        <p className="text-xs text-ink-soft">Zona horaria: {st?.timezone}</p>
        <button className="btn-primary" onClick={saveSettings}>Guardar horario</button>
      </section>

      <section className="card space-y-3 p-4">
        <p className="label">Nuevo bloqueo, descanso, vacaciones o cierre</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="¿Para quién?"><select className="input" value={form.professional_id} onChange={(e) => setForm({ ...form, professional_id: e.target.value })}>
            <option value="">Todo el salón</option>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Tipo"><select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Motivo (opcional)"><input className="input" maxLength={200} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          <Field label="Desde"><div className="flex gap-1"><input type="date" className="input" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} /><input type="time" className="input w-28" value={form.from_time} onChange={(e) => setForm({ ...form, from_time: e.target.value })} /></div></Field>
          <Field label="Hasta"><div className="flex gap-1"><input type="date" className="input" value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} /><input type="time" className="input w-28" value={form.to_time} onChange={(e) => setForm({ ...form, to_time: e.target.value })} /></div></Field>
        </div>
        {conflicts && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="font-medium text-amber-900">Hay {conflicts.length} cita(s) activas en ese intervalo:</p>
            <ul className="my-1 list-disc pl-5 text-amber-900">{conflicts.map((c, i) => <li key={i}>{c.name} · {c.service} · {fmtDateLong(c.starts_at)} {fmtTime(c.starts_at)}</li>)}</ul>
            <p className="text-amber-900">Reprográmalas o cancélalas desde la agenda. Si igual quieres bloquear, las citas no se moverán solas.</p>
            <button className="btn-gold mt-2" onClick={() => addBlock(true)}>Bloquear de todas formas</button>
          </div>
        )}
        <button className="btn-primary" onClick={() => addBlock(false)}>Registrar</button>
      </section>

      <section className="card p-4">
        <p className="label">Próximos bloqueos</p>
        {blocks === null ? <Empty>Cargando…</Empty> : blocks.length === 0 ? <Empty>No hay bloqueos registrados.</Empty> : (
          <ul className="divide-y divide-line/40 text-sm">
            {blocks.map((b) => (
              <li key={b.id} className="flex items-center gap-2 py-2">
                <span className="mr-auto"><b>{KIND[b.kind] ?? b.kind}</b> · {b.professional_name ?? "Todo el salón"}{b.reason ? ` · ${b.reason}` : ""}
                  <span className="block text-xs text-ink-soft first-letter:uppercase">{fmtDateLong(b.starts_at)} {fmtTime(b.starts_at)} → {fmtDateLong(b.ends_at)} {fmtTime(b.ends_at)}</span></span>
                <button className="rounded-full p-2 text-ink-soft hover:text-red-700" onClick={() => del(b.id)} aria-label="Eliminar"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
