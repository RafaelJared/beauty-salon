"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { api } from "@/components/api";
import { Empty, toast } from "@/components/ui";

type N = { id: string; kind: string; status: string; recipient: string; scheduled_for: string; sent_at: string | null; attempts: number;
  last_error: string | null; customer_name: string; service: string; starts_at: string };
const KIND: Record<string, string> = { confirmation: "Confirmación", reminder_24h: "Recordatorio 24 h", reminder_2h: "Recordatorio 2 h", cancellation: "Cancelación", reschedule: "Reprogramación" };
const STATUS: Record<string, string> = { pending: "Pendiente", sending: "Enviando", sent: "Enviado", failed: "Fallido", cancelled: "Cancelado" };
const when = (iso: string) => new Date(iso).toLocaleString("es-SV", { timeZone: "America/El_Salvador", dateStyle: "medium", timeStyle: "short" });

export default function AvisosPage() {
  const [status, setStatus] = useState("");
  const [d, setD] = useState<{ whatsapp: { configured: boolean; missing: string[] }; counts: { status: string; n: number }[]; notifications: N[] } | null>(null);
  useEffect(() => { api<typeof d>(`/api/admin/notifications${status ? `?status=${status}` : ""}`).then(setD).catch((e) => toast.error(e.message)); }, [status]);
  return (
    <div className="space-y-4">
      <h1 className="h1">Avisos por WhatsApp</h1>
      {d && (d.whatsapp.configured ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900"><CheckCircle2 size={16} /> WhatsApp Business conectado: los avisos se envían automáticamente.</p>
      ) : (
        <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="flex items-center gap-2 font-medium"><AlertTriangle size={16} /> WhatsApp aún no está conectado: los avisos quedan en cola y no se envían.</p>
          <p className="mt-1 text-xs">Faltan en Vercel: {d.whatsapp.missing.join(", ")}. Ver docs/AGENDA.md.</p>
        </div>
      ))}
      <div className="flex flex-wrap gap-2 text-sm">
        <button onClick={() => setStatus("")} className={`chip border px-3 py-1 ${!status ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>Todos</button>
        {Object.entries(STATUS).map(([k, v]) => (
          <button key={k} onClick={() => setStatus(k)} className={`chip border px-3 py-1 ${status === k ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
            {v} {d?.counts.find((c) => c.status === k)?.n ?? 0}</button>
        ))}
      </div>
      <div className="card overflow-x-auto">
        {!d ? <Empty>Cargando…</Empty> : d.notifications.length === 0 ? <Empty>No hay avisos.</Empty> : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line/60 bg-bg-alt/50 text-left text-xs uppercase tracking-wider text-ink-soft">
              <tr><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Clienta</th><th className="px-3 py-2">Cita</th><th className="px-3 py-2">Programado</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2">Detalle</th></tr>
            </thead>
            <tbody className="divide-y divide-line/40">
              {d.notifications.map((n) => (
                <tr key={n.id}>
                  <td className="px-3 py-2">{KIND[n.kind] ?? n.kind}</td>
                  <td className="px-3 py-2">{n.customer_name}<span className="block text-xs text-ink-soft">+{n.recipient}</span></td>
                  <td className="px-3 py-2">{n.service}<span className="block text-xs text-ink-soft">{n.starts_at ? when(n.starts_at) : ""}</span></td>
                  <td className="px-3 py-2">{when(n.scheduled_for)}</td>
                  <td className="px-3 py-2">{STATUS[n.status] ?? n.status}{n.sent_at && <span className="block text-xs text-ink-soft">{when(n.sent_at)}</span>}</td>
                  <td className="px-3 py-2 text-xs text-ink-soft">{n.last_error ?? (n.attempts > 1 ? `${n.attempts} intentos` : "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
