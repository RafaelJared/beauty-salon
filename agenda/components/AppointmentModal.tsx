"use client";
import { useEffect, useState } from "react";
import { CalendarClock, Check, UserX, Ban, History, Bell } from "lucide-react";
import { api, ApiError } from "./api";
import { Field, Modal, STATUS_LABEL, StatusChip, toast } from "./ui";
import { RequestActions } from "./RequestActions";
import { fmtDateLong, fmtDuration, fmtTime, localDate, localMinutes, hhmm, fromLocal } from "./time";
import type { Appointment, Professional } from "./types";

type Detail = {
  appointment: Appointment;
  history: { actor: string; action: string; details: Record<string, unknown>; created_at: string }[];
  notifications: { kind: string; status: string; scheduled_for: string; sent_at: string | null; last_error: string | null }[];
};

const ACTION_LABEL: Record<string, string> = { created: "Creada", rescheduled: "Reprogramada", cancelled: "Cancelada", status_changed: "Cambio de estado" };
const KIND_LABEL: Record<string, string> = { confirmation: "Confirmación", reminder_24h: "Recordatorio 24 h", reminder_2h: "Recordatorio 2 h", cancellation: "Cancelación", reschedule: "Reprogramación" };
const NOTIF_STATUS: Record<string, string> = { pending: "Pendiente", sending: "Enviando", sent: "Enviado", failed: "Fallido", cancelled: "Cancelado" };

export function AppointmentModal({ id, isAdmin, professionals, onClose, onChanged }: {
  id: string; isAdmin: boolean; professionals: Professional[]; onClose: () => void; onChanged: () => void;
}) {
  const [d, setD] = useState<Detail | null>(null);
  const [mode, setMode] = useState<"view" | "reschedule" | "cancel">("view");
  const [busy, setBusy] = useState(false);
  // Reprogramar
  const [date, setDate] = useState(""); const [time, setTime] = useState(""); const [duration, setDuration] = useState(""); const [pro, setPro] = useState("");
  const [slots, setSlots] = useState<{ starts_at: string; label: string }[] | null>(null);
  // Cancelar
  const [reason, setReason] = useState(""); const [notify, setNotify] = useState(true);

  const load = () => api<Detail>(`/api/admin/appointments/${id}`).then((x) => {
    setD(x);
    const a = x.appointment;
    if (a.starts_at) { setDate(localDate(new Date(a.starts_at))); setTime(hhmm(localMinutes(new Date(a.starts_at)))); }
    setDuration(String(a.duration_minutes ?? "")); setPro(a.professional_id ?? "");
  }).catch((e) => toast.error(e.message));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  // Horarios libres sugeridos al reprogramar (excluye la propia cita)
  useEffect(() => {
    if (mode !== "reschedule" || !d?.appointment.service_id || !date) return;
    const q = new URLSearchParams({ service: d.appointment.service_id, date, ignore: id });
    if (pro) q.set("professional", pro);
    if (duration) q.set("duration", duration);
    api<{ slots: { starts_at: string; label: string }[] }>(`/api/admin/availability?${q}`).then((r) => setSlots(r.slots)).catch(() => setSlots([]));
  }, [mode, date, pro, duration, d, id]);

  const run = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      await api(`/api/admin/appointments/${id}`, { method: "PATCH", json: body });
      toast.ok(ok); setMode("view"); await load(); onChanged();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo guardar.");
    } finally { setBusy(false); }
  };

  if (!d) return <Modal title="Cita" onClose={onClose}><p className="text-sm text-ink-soft">Cargando…</p></Modal>;
  const a = d.appointment;
  const editable = a.status === "pending" || a.status === "confirmed";

  return (
    <Modal title={a.customer_name} onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 text-sm">
          <p className="flex items-center gap-2"><StatusChip status={a.status} />{a.booking_code && <span className="text-xs text-ink-soft">Código {a.booking_code}</span>}</p>
          <p><span className="text-ink-soft">Servicio:</span> <b>{a.service}</b>{a.price_snapshot && <> · {a.price_snapshot}</>}</p>
          {a.starts_at && <p><span className="text-ink-soft">Fecha:</span> {fmtDateLong(a.starts_at)}</p>}
          {a.starts_at && a.ends_at && <p><span className="text-ink-soft">Hora:</span> {fmtTime(a.starts_at)} – {fmtTime(a.ends_at)} ({fmtDuration(a.duration_minutes)}{a.buffer_minutes ? ` + ${a.buffer_minutes} min preparación` : ""})</p>}
          {!a.starts_at && <p className="text-ink-soft">Cita antigua: {a.legacy_date} {a.legacy_time}</p>}
          <p><span className="text-ink-soft">Profesional:</span> {a.professional_name ?? "—"}</p>
          <p><span className="text-ink-soft">Teléfono:</span> <a className="text-gold-deep underline" href={`tel:${a.phone}`}>{a.phone}</a></p>
          {a.notes && <p><span className="text-ink-soft">Notas:</span> {a.notes}</p>}
          {a.cancel_reason && <p><span className="text-ink-soft">Motivo de cancelación:</span> {a.cancel_reason}</p>}
          <p className="text-xs text-ink-soft/70">Origen: {a.source === "web" ? "reserva en línea" : a.source === "admin" ? "creada en el panel" : "antigua"}</p>
        </div>

        <div className="space-y-2">
          {mode === "view" && a.status === "pending" && (
            <div className="space-y-2 rounded-xl bg-amber-50 p-3">
              <p className="text-sm text-amber-900">Solicitud del sitio web: confírmala o recházala.</p>
              <RequestActions a={a} onChanged={() => { load(); onChanged(); }} />
            </div>
          )}
          {mode === "view" && (
            <div className="flex flex-wrap gap-2">
              {isAdmin && editable && <button className="btn-ghost" onClick={() => setMode("reschedule")}><CalendarClock size={15} /> Reprogramar / editar</button>}
              {a.status !== "pending" && a.status !== "cancelled" && a.status !== "completed" && <button className="btn-ghost" disabled={busy} onClick={() => run({ action: "status", status: "completed" }, "Marcada como completada")}><Check size={15} /> Completada</button>}
              {a.status !== "pending" && a.status !== "cancelled" && a.status !== "no_show" && <button className="btn-ghost" disabled={busy} onClick={() => run({ action: "status", status: "no_show" }, "Marcada como no asistió")}><UserX size={15} /> No asistió</button>}
              {isAdmin && a.status === "confirmed" && <button className="btn-danger" onClick={() => setMode("cancel")}><Ban size={15} /> Cancelar cita</button>}
            </div>
          )}

          {mode === "reschedule" && (
            <form className="space-y-3 rounded-xl border border-line p-3" onSubmit={(e) => { e.preventDefault();
              run({ action: "reschedule", starts_at: fromLocal(date, time).toISOString(), duration_minutes: Number(duration), professional_id: pro || null }, "Cita actualizada"); }}>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Fecha"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
                <Field label="Hora"><input type="time" className="input" step={300} value={time} onChange={(e) => setTime(e.target.value)} required /></Field>
                <Field label="Duración (min)"><input type="number" min={5} max={720} step={5} className="input" value={duration} onChange={(e) => setDuration(e.target.value)} required /></Field>
                <Field label="Profesional">
                  <select className="input" value={pro} onChange={(e) => setPro(e.target.value)}>
                    {professionals.filter((p) => p.active || p.id === a.professional_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
              </div>
              {slots && (
                <div>
                  <p className="label">Horarios libres ese día</p>
                  {slots.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {slots.map((s) => {
                        const t = hhmm(localMinutes(new Date(s.starts_at)));
                        return <button type="button" key={s.starts_at} onClick={() => setTime(t)}
                          className={`chip border ${t === time ? "border-gold-deep bg-gold-deep text-white" : "border-line bg-white text-ink"}`}>{s.label}</button>;
                      })}
                    </div>
                  ) : <p className="text-xs text-ink-soft">Sin horarios libres con esos datos. Puedes escribir otra hora: el sistema la valida al guardar.</p>}
                </div>
              )}
              <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Guardar</button><button type="button" className="btn-ghost" onClick={() => setMode("view")}>Volver</button></div>
            </form>
          )}

          {mode === "cancel" && (
            <form className="space-y-3 rounded-xl border border-red-200 p-3" onSubmit={(e) => { e.preventDefault(); run({ action: "cancel", reason: reason || null, notify }, "Cita cancelada: el horario quedó libre"); }}>
              <Field label="Motivo (opcional)"><input className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Avisar a la clienta por WhatsApp</label>
              <div className="flex gap-2"><button className="btn-danger" disabled={busy}>Confirmar cancelación</button><button type="button" className="btn-ghost" onClick={() => setMode("view")}>Volver</button></div>
            </form>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-4 border-t border-line/60 pt-4 sm:grid-cols-2">
        <div>
          <p className="label flex items-center gap-1.5"><History size={13} /> Historial</p>
          <ul className="space-y-1.5 text-xs">
            {d.history.map((h, i) => (
              <li key={i} className="rounded-lg bg-bg px-2.5 py-1.5">
                <b>{ACTION_LABEL[h.action] ?? h.action}</b>
                {h.action === "status_changed" && <> → {STATUS_LABEL[String(h.details.to)] ?? String(h.details.to)}</>}
                <span className="text-ink-soft"> · {new Date(h.created_at).toLocaleString("es-SV", { timeZone: "America/El_Salvador" })} · {h.actor}</span>
              </li>
            ))}
            {!d.history.length && <li className="text-ink-soft">Sin registros.</li>}
          </ul>
        </div>
        <div>
          <p className="label flex items-center gap-1.5"><Bell size={13} /> Avisos por WhatsApp</p>
          <ul className="space-y-1.5 text-xs">
            {d.notifications.map((n, i) => (
              <li key={i} className="rounded-lg bg-bg px-2.5 py-1.5">
                <b>{KIND_LABEL[n.kind] ?? n.kind}</b> · {NOTIF_STATUS[n.status] ?? n.status}
                <span className="text-ink-soft"> · {new Date(n.sent_at ?? n.scheduled_for).toLocaleString("es-SV", { timeZone: "America/El_Salvador" })}</span>
                {n.last_error && <span className="block text-ink-soft/80">{n.last_error}</span>}
              </li>
            ))}
            {!d.notifications.length && <li className="text-ink-soft">Sin avisos (la clienta no aceptó recibirlos o la cita es antigua).</li>}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
