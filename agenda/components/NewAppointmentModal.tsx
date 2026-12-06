"use client";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "./api";
import { Field, Modal, toast } from "./ui";
import { fmtDuration, fromLocal, hhmm, localMinutes, todayLocal } from "./time";
import type { Professional, Service } from "./types";

/** Crear una cita manual: usa el mismo motor (disponibilidad, profesional, avisos) que la web */
export function NewAppointmentModal({ professionals, initialDate, onClose, onCreated }: {
  professionals: Professional[]; initialDate?: string; onClose: () => void; onCreated: () => void;
}) {
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(initialDate ?? todayLocal());
  const [pro, setPro] = useState("");
  const [duration, setDuration] = useState("");
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<{ starts_at: string; label: string; end_label: string }[] | null>(null);
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [email, setEmail] = useState(""); const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<{ services: Service[] }>("/api/admin/services").then((d) => setServices(d.services.filter((s) => s.active))).catch(() => {}); }, []);
  const svc = useMemo(() => services.find((s) => s.id === serviceId), [services, serviceId]);
  useEffect(() => { if (svc) setDuration(String(svc.duration_default_minutes ?? svc.duration_min_minutes ?? 60)); }, [svc]);

  useEffect(() => {
    if (!serviceId || !date || !duration) return;
    const q = new URLSearchParams({ service: serviceId, date, duration });
    if (pro) q.set("professional", pro);
    setSlots(null);
    api<{ slots: { starts_at: string; label: string; end_label: string }[] }>(`/api/admin/availability?${q}`).then((r) => setSlots(r.slots)).catch(() => setSlots([]));
  }, [serviceId, date, pro, duration]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api("/api/admin/appointments", { method: "POST", json: {
        service_id: serviceId, starts_at: fromLocal(date, time).toISOString(), duration_minutes: Number(duration),
        professional_id: pro || null, name, phone, email: email || null, notes: notes || null, whatsapp_consent: consent,
      } });
      toast.ok("Cita creada");
      onCreated(); onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo crear la cita.");
    } finally { setBusy(false); }
  };

  return (
    <Modal title="Nueva cita" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Servicio">
            <select className="input" value={serviceId} onChange={(e) => { setServiceId(e.target.value); setTime(""); }} required>
              <option value="">Elegir…</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}{s.duration_default_minutes ? "" : " (sin duración configurada)"}</option>)}
            </select>
          </Field>
          <Field label="Profesional" hint="Vacío = asignación automática equilibrada">
            <select className="input" value={pro} onChange={(e) => { setPro(e.target.value); setTime(""); }}>
              <option value="">Automático</option>
              {professionals.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Fecha"><input type="date" className="input" value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} required /></Field>
          <Field label="Duración (min)" hint={svc ? `Servicio: ${fmtDuration(svc.duration_min_minutes)} – ${fmtDuration(svc.duration_max_minutes)}` : undefined}>
            <input type="number" min={5} max={720} step={5} className="input" value={duration} onChange={(e) => setDuration(e.target.value)} required />
          </Field>
        </div>

        {serviceId && (
          <div>
            <p className="label">Hora</p>
            {slots === null ? <p className="text-xs text-ink-soft">Consultando disponibilidad…</p> : slots.length ? (
              <div className="flex flex-wrap gap-1.5">
                {slots.map((s) => {
                  const t = hhmm(localMinutes(new Date(s.starts_at)));
                  return <button type="button" key={s.starts_at} onClick={() => setTime(t)}
                    className={`chip border px-2.5 py-1 ${t === time ? "border-gold-deep bg-gold-deep text-white" : "border-line bg-white text-ink hover:border-gold"}`}>{s.label}</button>;
                })}
              </div>
            ) : <p className="text-xs text-ink-soft">No hay horarios libres ese día con esos datos.</p>}
            <div className="mt-2 w-40"><input type="time" step={300} className="input" value={time} onChange={(e) => setTime(e.target.value)} required aria-label="Hora manual" /></div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre de la clienta"><input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Teléfono / WhatsApp"><input className="input" inputMode="tel" maxLength={25} value={phone} onChange={(e) => setPhone(e.target.value)} required /></Field>
          <Field label="Email (opcional)"><input type="email" className="input" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Notas internas (opcional)"><input className="input" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          La clienta aceptó recibir confirmación y recordatorios de esta cita por WhatsApp.</label>
        <button className="btn-primary" disabled={busy || !time}>{busy ? "Guardando…" : "Crear cita"}</button>
      </form>
    </Modal>
  );
}
