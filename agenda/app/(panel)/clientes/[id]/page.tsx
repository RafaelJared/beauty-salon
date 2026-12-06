"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api, ApiError } from "@/components/api";
import { AppointmentModal } from "@/components/AppointmentModal";
import { Empty, Field, StatusChip, toast } from "@/components/ui";
import { fmtDate, fmtDuration, fmtTime } from "@/components/time";
import type { Appointment, Professional } from "@/components/types";

type Customer = { id: string; name: string; phone: string; email: string | null; notify_whatsapp: boolean; whatsapp_consent_at: string | null;
  status: string; notes: string | null; created_at: string };

export default function ClientePage() {
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<Customer | null>(null);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [pros, setPros] = useState<Professional[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notes, setNotes] = useState(""); const [email, setEmail] = useState("");

  const load = () => api<{ customer: Customer; appointments: Appointment[] }>(`/api/admin/customers/${id}`).then((d) => {
    setC(d.customer); setAppts(d.appointments); setNotes(d.customer.notes ?? ""); setEmail(d.customer.email ?? "");
  }).catch((e) => toast.error(e.message));
  useEffect(() => { load(); api<{ professionals: Professional[] }>("/api/admin/professionals").then((d) => setPros(d.professionals)).catch(() => {}); /* eslint-disable-next-line */ }, [id]);

  const save = async (body: Record<string, unknown>, msg: string) => {
    try { await api(`/api/admin/customers/${id}`, { method: "PATCH", json: body }); toast.ok(msg); load(); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "No se pudo guardar."); }
  };

  if (!c) return <Empty>Cargando…</Empty>;
  const count = (s: string) => appts.filter((a) => a.status === s).length;
  return (
    <div className="space-y-4">
      <Link href="/clientes" className="inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={15} /> Clientes</Link>
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="h1 mr-auto">{c.name}</h1>
        <span className="text-sm text-ink-soft">Cliente desde {new Date(c.created_at).toLocaleDateString("es-SV")}</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="card space-y-3 p-4 text-sm">
          <p><span className="text-ink-soft">Teléfono:</span> {c.phone}</p>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            {[["Citas", appts.length], ["Completadas", count("completed")], ["Canceladas", count("cancelled")], ["No asistió", count("no_show")]].map(([l, n]) => (
              <div key={l as string} className="rounded-xl bg-bg p-2"><p className="text-lg font-semibold text-ink">{n}</p>{l}</div>
            ))}
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={c.notify_whatsapp}
            onChange={(e) => save({ notify_whatsapp: e.target.checked }, e.target.checked ? "Avisos activados" : "Avisos desactivados")} />
            Recibe avisos por WhatsApp</label>
          {c.whatsapp_consent_at && <p className="text-xs text-ink-soft">Consentimiento: {new Date(c.whatsapp_consent_at).toLocaleString("es-SV", { timeZone: "America/El_Salvador" })}</p>}
          <Field label="Email"><input className="input" type="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => email !== (c.email ?? "") && save({ email }, "Email actualizado")} /></Field>
          <Field label="Notas internas"><textarea className="input" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (c.notes ?? "") && save({ notes }, "Notas guardadas")} /></Field>
          <button className={c.status === "blocked" ? "btn-ghost" : "btn-danger"} onClick={() => save({ status: c.status === "blocked" ? "active" : "blocked" }, "Estado actualizado")}>
            {c.status === "blocked" ? "Permitir reservas en línea" : "Bloquear reservas en línea"}
          </button>
        </div>
        <div className="card overflow-x-auto">
          <p className="label px-4 pt-4">Historial de citas</p>
          {appts.length === 0 ? <Empty>Sin citas.</Empty> : (
            <table className="w-full min-w-[560px] text-sm">
              <tbody className="divide-y divide-line/40">
                {[...appts].reverse().map((a) => (
                  <tr key={a.id} className="cursor-pointer hover:bg-bg" onClick={() => setOpenId(a.id)}>
                    <td className="px-4 py-2 first-letter:uppercase">{a.starts_at ? fmtDate(a.starts_at) : a.legacy_date}</td>
                    <td className="px-4 py-2">{a.starts_at ? fmtTime(a.starts_at) : a.legacy_time}</td>
                    <td className="px-4 py-2">{a.service}</td>
                    <td className="px-4 py-2">{fmtDuration(a.duration_minutes)}</td>
                    <td className="px-4 py-2">{a.professional_name ?? "—"}</td>
                    <td className="px-4 py-2"><StatusChip status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {openId && <AppointmentModal id={openId} isAdmin professionals={pros} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  );
}
