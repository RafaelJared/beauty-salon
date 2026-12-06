"use client";
import { useEffect, useState } from "react";
import { Plus, AlertTriangle } from "lucide-react";
import { api, ApiError } from "@/components/api";
import { Empty, Field, Modal, toast } from "@/components/ui";
import { fmtDuration } from "@/components/time";
import type { Service } from "@/components/types";

export default function ServiciosPage() {
  const [rows, setRows] = useState<Service[] | null>(null);
  const [edit, setEdit] = useState<Service | "new" | null>(null);
  const load = () => api<{ services: Service[] }>("/api/admin/services").then((d) => setRows(d.services)).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="h1 mr-auto">Servicios y duraciones</h1>
        <button className="btn-primary" onClick={() => setEdit("new")}><Plus size={16} /> Nuevo servicio</button>
      </div>
      <p className="max-w-3xl text-sm text-ink-soft">La <b>duración predeterminada</b> es la que se aparta en la agenda cuando una clienta reserva en línea.
        Cambiarla no modifica las citas ya creadas: cada cita guarda su propia duración y precio.</p>
      <div className="card overflow-x-auto">
        {rows === null ? <Empty>Cargando…</Empty> : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line/60 bg-bg-alt/50 text-left text-xs uppercase tracking-wider text-ink-soft">
              <tr><th className="px-3 py-2">Servicio</th><th className="px-3 py-2">Precio</th><th className="px-3 py-2">Mínima</th><th className="px-3 py-2">Predeterminada</th><th className="px-3 py-2">Máxima</th><th className="px-3 py-2">Preparación</th><th className="px-3 py-2">Profesionales</th><th className="px-3 py-2">Reservas en línea</th></tr>
            </thead>
            <tbody className="divide-y divide-line/40">
              {rows.map((s) => {
                const online = s.active && s.duration_default_minutes !== null && s.professionals > 0;
                return (
                  <tr key={s.id} className={`cursor-pointer hover:bg-bg ${s.active ? "" : "opacity-50"}`} onClick={() => setEdit(s)}>
                    <td className="px-3 py-2 font-medium">{s.name}{!s.active && <span className="ml-1 text-xs">(inactivo)</span>}</td>
                    <td className="px-3 py-2">{s.price ?? "—"}</td>
                    <td className="px-3 py-2">{fmtDuration(s.duration_min_minutes)}</td>
                    <td className="px-3 py-2 font-semibold">{s.duration_default_minutes ? fmtDuration(s.duration_default_minutes)
                      : <span className="inline-flex items-center gap-1 text-amber-700"><AlertTriangle size={13} /> Sin configurar</span>}</td>
                    <td className="px-3 py-2">{fmtDuration(s.duration_max_minutes)}</td>
                    <td className="px-3 py-2">{s.buffer_minutes ? `${s.buffer_minutes} min` : "—"}</td>
                    <td className="px-3 py-2">{s.professionals}</td>
                    <td className="px-3 py-2">{online ? <span className="text-emerald-700">Activas</span>
                      : <span className="text-ink-soft">{!s.active ? "Servicio inactivo" : s.duration_default_minutes === null ? "Falta duración" : "Sin profesionales"}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {edit && <ServiceForm service={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function ServiceForm({ service, onClose, onSaved }: { service: Service | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: service?.name ?? "", description: service?.description ?? "", price: service?.price ?? "",
    price_amount: service?.price_amount?.toString() ?? "", duration_text: service?.duration_text ?? "",
    duration_min_minutes: service?.duration_min_minutes?.toString() ?? "", duration_max_minutes: service?.duration_max_minutes?.toString() ?? "",
    duration_default_minutes: service?.duration_default_minutes?.toString() ?? "", buffer_minutes: String(service?.buffer_minutes ?? 0),
    active: service?.active ?? true, popular: service?.popular ?? false, sort_order: String(service?.sort_order ?? 99),
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const num = (v: string) => (v === "" ? null : Number(v));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { ...f, price_amount: num(f.price_amount), duration_min_minutes: num(f.duration_min_minutes), duration_max_minutes: num(f.duration_max_minutes),
      duration_default_minutes: num(f.duration_default_minutes), buffer_minutes: Number(f.buffer_minutes || 0), sort_order: Number(f.sort_order || 0) };
    try {
      await api(service ? `/api/admin/services/${service.id}` : "/api/admin/services", { method: service ? "PATCH" : "POST", json: body });
      toast.ok("Servicio guardado"); onSaved();
    } catch (err) { toast.error(err instanceof ApiError ? err.message : "No se pudo guardar."); } finally { setBusy(false); }
  };
  return (
    <Modal title={service ? service.name : "Nuevo servicio"} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre"><input className="input" maxLength={80} value={f.name} onChange={set("name")} required /></Field>
          <Field label="Precio (texto del sitio)" hint="Ej.: Desde $49.90"><input className="input" maxLength={40} value={f.price} onChange={set("price")} /></Field>
        </div>
        <Field label="Descripción"><textarea className="input" rows={2} maxLength={500} value={f.description} onChange={set("description")} /></Field>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Mínima (min)"><input type="number" min={5} max={720} step={5} className="input" value={f.duration_min_minutes} onChange={set("duration_min_minutes")} /></Field>
          <Field label="Predeterminada (min)"><input type="number" min={5} max={720} step={5} className="input font-semibold" value={f.duration_default_minutes} onChange={set("duration_default_minutes")} /></Field>
          <Field label="Máxima (min)"><input type="number" min={5} max={720} step={5} className="input" value={f.duration_max_minutes} onChange={set("duration_max_minutes")} /></Field>
          <Field label="Preparación (min)" hint="Limpieza entre citas"><input type="number" min={0} max={120} step={5} className="input" value={f.buffer_minutes} onChange={set("buffer_minutes")} /></Field>
        </div>
        {f.duration_default_minutes && <p className="text-xs text-ink-soft">Una reserva de este servicio ocupará {fmtDuration(Number(f.duration_default_minutes))}{Number(f.buffer_minutes) ? ` + ${f.buffer_minutes} min de preparación` : ""} en la agenda.</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Precio numérico" hint="Para reportes"><input type="number" min={0} step="0.01" className="input" value={f.price_amount} onChange={set("price_amount")} /></Field>
          <Field label="Duración (texto del sitio)"><input className="input" maxLength={40} value={f.duration_text} onChange={set("duration_text")} /></Field>
          <Field label="Orden"><input type="number" min={0} max={9999} className="input" value={f.sort_order} onChange={set("sort_order")} /></Field>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Activo</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.popular} onChange={(e) => setF({ ...f, popular: e.target.checked })} /> Popular</label>
        </div>
        <button className="btn-primary" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      </form>
    </Modal>
  );
}
