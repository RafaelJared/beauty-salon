"use client";
// Confirmar o rechazar una solicitud que llegó del sitio web.
// Si la hora choca con otra cita o bloqueo, avisa en una ventana antes de confirmar.
import { useState } from "react";
import { AlertTriangle, Check, MessageCircle, X } from "lucide-react";
import { api, ApiError } from "./api";
import { Field, Modal, toast } from "./ui";
import { fmtDateLong, fmtTime } from "./time";
import type { Appointment, Conflict } from "./types";

type Req = Pick<Appointment, "id" | "customer_name" | "phone" | "service" | "starts_at" | "professional_name">;
const BLOCK: Record<string, string> = { block: "Bloqueo", break: "Descanso", vacation: "Vacaciones", holiday: "Feriado" };

function waUrl(a: Req, confirmed: boolean) {
  const d = a.phone.replace(/\D/g, "");
  const when = a.starts_at ? `${fmtDateLong(a.starts_at)} a las ${fmtTime(a.starts_at)}` : "";
  const msg = confirmed
    ? `Hola ${a.customer_name}, tu cita de ${a.service} en AURÉ Beauty Lounge quedó confirmada para el ${when} 🌸 ¡Te esperamos!`
    : `Hola ${a.customer_name}, no podemos atender tu cita de ${a.service} del ${when} en AURÉ Beauty Lounge. ¿Te gustaría elegir otro horario?`;
  return `https://api.whatsapp.com/send?phone=${d.length === 8 ? "503" + d : d}&text=${encodeURIComponent(msg)}`;
}

export function RequestActions({ a, onChanged }: { a: Req; onChanged: () => void }) {
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [done, setDone] = useState<"confirmed" | "rejected" | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (body: Record<string, unknown>, result: "confirmed" | "rejected") => {
    setBusy(true);
    try {
      await api(`/api/admin/appointments/${a.id}`, { method: "PATCH", json: body });
      setConflicts(null); setRejecting(false); setDone(result);
    } catch (e) {
      if (e instanceof ApiError && e.data.code === "CONFLICT") setConflicts(e.data.conflicts as Conflict[]);
      else toast.error(e instanceof ApiError ? e.message : "No se pudo guardar.");
    } finally { setBusy(false); }
  };
  const close = () => { setDone(null); onChanged(); };
  const clash = conflicts?.some((c) => c.same_professional);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => send({ action: "confirm" }, "confirmed")}><Check size={15} /> Confirmar</button>
        <button type="button" className="btn-danger" disabled={busy} onClick={() => setRejecting(true)}><X size={15} /> Rechazar</button>
      </div>

      {conflicts && (
        <Modal title="Esta hora choca con otra cita" onClose={() => setConflicts(null)}>
          <div className="space-y-3 text-sm">
            <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-amber-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>{clash
                ? <>Cuidado: <b>{a.professional_name}</b> ya está ocupada a esa hora.</>
                : !a.professional_name ? <>Ya hay otra cita a esa hora. Revisa que alguien pueda atenderla antes de confirmar.</>
                : <>Ya hay otra cita a esa hora con otra profesional. <b>{a.professional_name}</b> está libre, así que pueden atenderse al mismo tiempo.</>}</span>
            </p>
            <p>Vas a confirmar: <b>{a.customer_name}</b> · {a.service}{a.starts_at && <> · {fmtDateLong(a.starts_at)}, {fmtTime(a.starts_at)}</>}</p>
            <ul className="space-y-1.5">
              {conflicts.map((c, i) => (
                <li key={i} className={`rounded-lg px-3 py-2 ${c.same_professional ? "bg-red-50 text-red-800" : "bg-bg"}`}>
                  <b>{c.type === "block" ? BLOCK[c.label] ?? "Bloqueo" : c.label}</b>
                  {c.service && <> · {c.service}</>}
                  <span className="block text-xs opacity-80">
                    {c.type === "block" && <>{fmtDateLong(c.starts_at)}, </>}{fmtTime(c.starts_at)} – {fmtTime(c.ends_at)} · {c.professional ?? "Todo el salón"}{c.status === "pending" ? " · sin confirmar" : ""}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className="btn-ghost" onClick={() => setConflicts(null)}>Volver</button>
              <button type="button" className="btn-primary" disabled={busy} onClick={() => send({ action: "confirm", force: true }, "confirmed")}>Confirmar de todos modos</button>
            </div>
          </div>
        </Modal>
      )}

      {rejecting && (
        <Modal title="Rechazar solicitud" onClose={() => setRejecting(false)}>
          <form className="space-y-3 text-sm" onSubmit={(e) => { e.preventDefault(); send({ action: "reject", reason: reason.trim() || null }, "rejected"); }}>
            <p>La solicitud de <b>{a.customer_name}</b> se rechazará y la hora quedará libre para otra clienta.</p>
            <Field label="Motivo (opcional)"><input className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <div className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => setRejecting(false)}>Volver</button><button className="btn-danger" disabled={busy}>Rechazar solicitud</button></div>
          </form>
        </Modal>
      )}

      {done && (
        <Modal title={done === "confirmed" ? "Cita confirmada" : "Solicitud rechazada"} onClose={close}>
          <div className="space-y-4 text-sm">
            <p>{done === "confirmed" ? "La cita quedó confirmada en la agenda." : "La hora quedó libre otra vez."} Avísale a {a.customer_name} con un mensaje.</p>
            <div className="flex flex-wrap gap-2">
              <a className="btn-primary" href={waUrl(a, done === "confirmed")} target="_blank" rel="noopener noreferrer" onClick={close}><MessageCircle size={15} /> Avisar por WhatsApp</a>
              <button type="button" className="btn-ghost" onClick={close}>Cerrar</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Solicitudes del sitio web que esperan respuesta */
export function PendingRequests({ items, onOpen, onChanged }: { items: Appointment[]; onOpen: (id: string) => void; onChanged: () => void }) {
  if (!items.length) return null;
  return (
    <section className="card border-amber-200 bg-amber-50/60 p-4">
      <h2 className="mb-3 font-display text-xl text-ink">Solicitudes por confirmar ({items.length})</h2>
      <ul className="grid gap-3 lg:grid-cols-2">
        {items.map((a) => (
          <li key={a.id} className="rounded-xl border border-line/60 bg-white p-3 text-sm">
            <button type="button" className="mb-2 block w-full text-left" onClick={() => onOpen(a.id)}>
              <b className="text-ink">{a.customer_name}</b> · {a.service}
              {a.starts_at && a.ends_at && <span className="block text-ink-soft first-letter:uppercase">{fmtDateLong(a.starts_at)}, {fmtTime(a.starts_at)} – {fmtTime(a.ends_at)}</span>}
              <span className="block text-xs text-ink-soft">{a.professional_name ?? "—"} · {a.phone}</span>
            </button>
            <RequestActions a={a} onChanged={onChanged} />
          </li>
        ))}
      </ul>
    </section>
  );
}
