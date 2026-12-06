"use client";
import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/components/api";
import { useMe } from "@/components/me";
import { AppointmentModal } from "@/components/AppointmentModal";
import { Empty, STATUS_LABEL, StatusChip, toast } from "@/components/ui";
import { fmtDate, fmtDuration, fmtTime, todayLocal, addDays } from "@/components/time";
import type { Appointment, Professional, Service } from "@/components/types";

export default function CitasPage() {
  const me = useMe()!;
  const isAdmin = me.role === "admin";
  const [q, setQ] = useState(""); const [service, setService] = useState(""); const [pro, setPro] = useState(""); const [status, setStatus] = useState("");
  const [from, setFrom] = useState(todayLocal()); const [to, setTo] = useState(addDays(todayLocal(), 30));
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [services, setServices] = useState<Service[]>([]); const [pros, setPros] = useState<Professional[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    api<{ services: Service[] }>("/api/admin/services").then((d) => setServices(d.services)).catch(() => {});
    api<{ professionals: Professional[] }>("/api/admin/professionals").then((d) => setPros(d.professionals)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim()); if (service) p.set("service", service); if (pro) p.set("professional", pro);
    if (status) p.set("status", status); if (from) p.set("from", from); if (to) p.set("to", to);
    try { setRows((await api<{ appointments: Appointment[] }>(`/api/admin/appointments?${p}`)).appointments); }
    catch (e) { toast.error((e as Error).message); }
  }, [q, service, pro, status, from, to]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <div className="space-y-4">
      <h1 className="h1">Citas</h1>
      <div className="card grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-6">
        <label className="relative lg:col-span-2">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input className="input pl-8" placeholder="Nombre, teléfono o código" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        </label>
        <select className="input" value={service} onChange={(e) => setService(e.target.value)} aria-label="Servicio">
          <option value="">Todos los servicios</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {isAdmin && (
          <select className="input" value={pro} onChange={(e) => setPro(e.target.value)} aria-label="Profesional">
            <option value="">Todas las profesionales</option>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Estado">
          <option value="">Todos los estados</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="flex gap-1">
          <input type="date" className="input px-2" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Desde" />
          <input type="date" className="input px-2" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Hasta" />
        </div>
      </div>

      <div className="card overflow-x-auto">
        {rows === null ? <Empty>Cargando…</Empty> : rows.length === 0 ? <Empty>No hay citas con esos filtros.</Empty> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line/60 bg-bg-alt/50 text-left text-xs uppercase tracking-wider text-ink-soft">
              <tr><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Hora</th><th className="px-3 py-2">Clienta</th><th className="px-3 py-2">Servicio</th><th className="px-3 py-2">Duración</th><th className="px-3 py-2">Profesional</th><th className="px-3 py-2">Estado</th></tr>
            </thead>
            <tbody className="divide-y divide-line/40">
              {rows.map((a) => (
                <tr key={a.id} className="cursor-pointer hover:bg-bg" onClick={() => setOpenId(a.id)}>
                  <td className="px-3 py-2 first-letter:uppercase">{a.starts_at ? fmtDate(a.starts_at) : a.legacy_date}</td>
                  <td className="px-3 py-2">{a.starts_at ? `${fmtTime(a.starts_at)} – ${fmtTime(a.ends_at!)}` : a.legacy_time}</td>
                  <td className="px-3 py-2 font-medium">{a.customer_name}<span className="block text-xs font-normal text-ink-soft">{a.phone}</span></td>
                  <td className="px-3 py-2">{a.service}</td>
                  <td className="px-3 py-2">{fmtDuration(a.duration_minutes)}</td>
                  <td className="px-3 py-2"><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: a.professional_color ?? "#ccc" }} />{a.professional_name ?? "—"}</td>
                  <td className="px-3 py-2"><StatusChip status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {openId && <AppointmentModal id={openId} isAdmin={isAdmin} professionals={pros} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  );
}
