"use client";
import { useEffect, useState } from "react";
import { Plus, LogOut } from "lucide-react";
import { api, ApiError } from "@/components/api";
import { Empty, Field, Modal, toast } from "@/components/ui";
import type { Professional } from "@/components/types";

type U = { id: string; username: string; display_name: string; email: string | null; role: "admin" | "professional"; professional_id: string | null;
  professional_name: string | null; active: boolean; totp_enabled: boolean; last_login_at: string | null; locked_until: string | null };

export default function UsuariosPage() {
  const [rows, setRows] = useState<U[] | null>(null);
  const [pros, setPros] = useState<Professional[]>([]);
  const [edit, setEdit] = useState<U | "new" | null>(null);
  const [log, setLog] = useState<{ id: number; username: string | null; display_name: string | null; event: string; ip_hash: string | null; created_at: string }[]>([]);
  const load = () => {
    api<{ users: U[] }>("/api/admin/users").then((d) => setRows(d.users)).catch((e) => toast.error(e.message));
    api<{ log: typeof log }>("/api/admin/access-log").then((d) => setLog(d.log)).catch(() => {});
  };
  useEffect(() => { load(); api<{ professionals: Professional[] }>("/api/admin/professionals").then((d) => setPros(d.professionals)).catch(() => {}); /* eslint-disable-next-line */ }, []);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="h1 mr-auto">Usuarios de la agenda</h1>
        <button className="btn-primary" onClick={() => setEdit("new")}><Plus size={16} /> Nuevo usuario</button>
      </div>
      <p className="max-w-3xl text-sm text-ink-soft"><b>Administración</b>: todo el sistema. <b>Profesional</b>: solo ve sus propias citas y puede marcarlas como completadas o no asistió.</p>
      <div className="card overflow-x-auto">
        {rows === null ? <Empty>Cargando…</Empty> : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line/60 bg-bg-alt/50 text-left text-xs uppercase tracking-wider text-ink-soft">
              <tr><th className="px-3 py-2">Usuario</th><th className="px-3 py-2">Rol</th><th className="px-3 py-2">Dos pasos</th><th className="px-3 py-2">Último acceso</th><th className="px-3 py-2">Estado</th></tr>
            </thead>
            <tbody className="divide-y divide-line/40">
              {rows.map((u) => (
                <tr key={u.id} className="cursor-pointer hover:bg-bg" onClick={() => setEdit(u)}>
                  <td className="px-3 py-2 font-medium">{u.display_name}<span className="block text-xs font-normal text-ink-soft">{u.username}</span></td>
                  <td className="px-3 py-2">{u.role === "admin" ? "Administración" : `Profesional · ${u.professional_name ?? "—"}`}</td>
                  <td className="px-3 py-2">{u.totp_enabled ? "Activada" : "No"}</td>
                  <td className="px-3 py-2">{u.last_login_at ? new Date(u.last_login_at).toLocaleString("es-SV", { timeZone: "America/El_Salvador" }) : "—"}</td>
                  <td className="px-3 py-2">{!u.active ? "Desactivado" : u.locked_until && new Date(u.locked_until) > new Date() ? "Bloqueado temporalmente" : "Activo"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <section className="card overflow-x-auto">
        <p className="label px-4 pt-4">Registro de accesos (últimos 200)</p>
        {log.length === 0 ? <Empty>Sin registros.</Empty> : (
          <table className="w-full min-w-[560px] text-sm">
            <tbody className="divide-y divide-line/40">
              {log.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-1.5 text-xs text-ink-soft">{new Date(l.created_at).toLocaleString("es-SV", { timeZone: "America/El_Salvador" })}</td>
                  <td className="px-4 py-1.5">{l.display_name ?? l.username ?? "—"}</td>
                  <td className={`px-4 py-1.5 ${/failed|locked|rate_limited/.test(l.event) ? "text-red-700" : ""}`}>{EVENTS[l.event] ?? l.event}</td>
                  <td className="px-4 py-1.5 font-mono text-xs text-ink-soft" title="Huella de la IP (no se guarda la IP completa)">{l.ip_hash?.slice(0, 8)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {edit && <UserForm user={edit === "new" ? null : edit} pros={pros} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

const EVENTS: Record<string, string> = {
  login_success: "Inicio de sesión", login_failed: "Intento fallido", login_locked: "Cuenta bloqueada", login_rate_limited: "Demasiados intentos (IP)",
  mfa_failed: "Código incorrecto", recovery_code_used: "Usó código de recuperación", logout: "Cerró sesión", session_expired: "Sesión expirada por inactividad",
  sessions_revoked: "Cerró sesiones", password_changed: "Cambió contraseña", mfa_enabled: "Activó dos pasos", mfa_disabled: "Desactivó dos pasos",
  recovery_codes_generated: "Generó códigos de recuperación",
};

function UserForm({ user, pros, onClose, onSaved }: { user: U | null; pros: Professional[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ username: user?.username ?? "", display_name: user?.display_name ?? "", email: user?.email ?? "", role: user?.role ?? "professional",
    professional_id: user?.professional_id ?? "", active: user?.active ?? true, password: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent, extra: Record<string, unknown> = {}) => {
    e.preventDefault(); setBusy(true);
    const body: Record<string, unknown> = user
      ? { display_name: f.display_name, email: f.email || null, role: f.role, professional_id: f.role === "professional" ? f.professional_id || null : null, active: f.active, ...(f.password ? { password: f.password } : {}), ...extra }
      : { ...f, email: f.email || null, professional_id: f.role === "professional" ? f.professional_id : null };
    try { await api(user ? `/api/admin/users/${user.id}` : "/api/admin/users", { method: user ? "PATCH" : "POST", json: body }); toast.ok("Guardado"); onSaved(); }
    catch (err) { toast.error(err instanceof ApiError ? err.message : "No se pudo guardar."); } finally { setBusy(false); }
  };
  return (
    <Modal title={user ? user.display_name : "Nuevo usuario"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Usuario" hint="Minúsculas, números, punto o guion"><input className="input" value={f.username} disabled={!!user} maxLength={40} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} required /></Field>
        <Field label="Nombre visible"><input className="input" maxLength={80} value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} required /></Field>
        <Field label="Correo (opcional)" hint="Permite entrar con el correo en lugar del usuario"><input type="email" className="input" maxLength={120} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Rol"><select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as U["role"] })}>
          <option value="professional">Profesional</option><option value="admin">Administración</option></select></Field>
        {f.role === "professional" && <Field label="Ficha de profesional"><select className="input" value={f.professional_id} onChange={(e) => setF({ ...f, professional_id: e.target.value })} required>
          <option value="">Elegir…</option>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        <Field label={user ? "Nueva contraseña (opcional)" : "Contraseña inicial"} hint="Mínimo 12 caracteres. Al cambiarla se cierran sus sesiones.">
          <input type="password" className="input" autoComplete="new-password" maxLength={200} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required={!user} /></Field>
        {user && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Activo</label>}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy}>Guardar</button>
          {user && <button type="button" className="btn-ghost" disabled={busy} onClick={async () => {
            try { await api(`/api/admin/users/${user.id}`, { method: "PATCH", json: { revoke_sessions: true } }); toast.ok("Sesiones cerradas"); }
            catch (err) { toast.error((err as Error).message); } }}><LogOut size={14} /> Cerrar sus sesiones</button>}
          {user?.totp_enabled && <button type="button" className="btn-ghost" disabled={busy} onClick={(e) => submit(e as unknown as React.FormEvent, { reset_mfa: true })}>Restablecer verificación en dos pasos</button>}
        </div>
      </form>
    </Modal>
  );
}
