"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/components/api";
import { Empty, toast } from "@/components/ui";
import { fmtDate } from "@/components/time";

type C = { id: string; name: string; phone: string; email: string | null; notify_whatsapp: boolean; status: string;
  total: number; completed: number; cancelled: number; no_show: number; last_visit: string | null; next_visit: string | null };

export default function ClientesPage() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<C[] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      api<{ customers: C[] }>(`/api/admin/customers?q=${encodeURIComponent(q.trim())}`).then((d) => setRows(d.customers)).catch((e) => toast.error(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="space-y-4">
      <h1 className="h1">Clientes</h1>
      <label className="relative block max-w-md">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
        <input className="input pl-8" placeholder="Buscar por nombre o teléfono" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
      </label>
      <div className="card overflow-x-auto">
        {rows === null ? <Empty>Cargando…</Empty> : rows.length === 0 ? <Empty>Sin clientes registradas.</Empty> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line/60 bg-bg-alt/50 text-left text-xs uppercase tracking-wider text-ink-soft">
              <tr><th className="px-3 py-2">Clienta</th><th className="px-3 py-2">Citas</th><th className="px-3 py-2">Completadas</th><th className="px-3 py-2">Canceladas</th><th className="px-3 py-2">No asistió</th><th className="px-3 py-2">Última</th><th className="px-3 py-2">Próxima</th><th className="px-3 py-2">WhatsApp</th></tr>
            </thead>
            <tbody className="divide-y divide-line/40">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-bg">
                  <td className="px-3 py-2"><Link href={`/clientes/${c.id}`} className="font-medium text-ink underline decoration-gold/40 underline-offset-2">{c.name}</Link>
                    <span className="block text-xs text-ink-soft">{c.phone}{c.status === "blocked" && " · bloqueada"}</span></td>
                  <td className="px-3 py-2">{c.total}</td><td className="px-3 py-2">{c.completed}</td><td className="px-3 py-2">{c.cancelled}</td><td className="px-3 py-2">{c.no_show}</td>
                  <td className="px-3 py-2 first-letter:uppercase">{c.last_visit ? fmtDate(c.last_visit) : "—"}</td>
                  <td className="px-3 py-2 first-letter:uppercase">{c.next_visit ? fmtDate(c.next_visit) : "—"}</td>
                  <td className="px-3 py-2">{c.notify_whatsapp ? "Sí" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
