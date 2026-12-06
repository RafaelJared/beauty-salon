"use client";
import { useEffect, useState } from "react";
import { LogOut, Monitor } from "lucide-react";
import { api, ApiError } from "@/components/api";
import { useMe } from "@/components/me";
import { MfaSetup } from "@/components/MfaSetup";
import { Field, toast } from "@/components/ui";

type Session = { id: string; created_at: string; last_seen_at: string; user_agent: string | null; current: boolean };
const when = (iso: string) => new Date(iso).toLocaleString("es-SV", { timeZone: "America/El_Salvador", dateStyle: "medium", timeStyle: "short" });
const device = (ua: string | null) => !ua ? "Dispositivo desconocido"
  : `${/iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "Otro"} · ${/Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "Navegador"}`;

export default function CuentaPage() {
  const me = useMe()!;
  const [cur, setCur] = useState(""); const [nw, setNw] = useState(""); const [nw2, setNw2] = useState("");
  const [enabled, setEnabled] = useState(me.mfa); const [setupOpen, setSetupOpen] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [regenCode, setRegenCode] = useState(""); const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [pw, setPw] = useState("");
  const [sessions, setSessions] = useState<Session[]>([]);

  const loadSessions = () => api<{ sessions: Session[] }>("/api/auth/sessions").then((d) => setSessions(d.sessions)).catch(() => {});
  const loadRemaining = () => api<{ remaining: number }>("/api/auth/recovery-codes").then((d) => setRemaining(d.remaining)).catch(() => {});
  useEffect(() => { loadSessions(); if (me.mfa) loadRemaining(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nw !== nw2) return toast.error("Las contraseñas nuevas no coinciden.");
    try { await api("/api/auth/password", { method: "POST", json: { current: cur, new: nw } }); toast.ok("Contraseña cambiada. Se cerraron tus otras sesiones."); setCur(""); setNw(""); setNw2(""); loadSessions(); }
    catch (err) { toast.error(err instanceof ApiError ? err.message : "No se pudo cambiar."); }
  };
  const regen = async (e: React.FormEvent) => {
    e.preventDefault();
    try { setNewCodes((await api<{ recovery_codes: string[] }>("/api/auth/recovery-codes", { method: "POST", json: { code: regenCode } })).recovery_codes); setRegenCode(""); setRemaining(10); }
    catch (err) { toast.error((err as Error).message); }
  };
  const disable = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api("/api/auth/mfa", { method: "DELETE", json: { password: pw } }); toast.ok("Verificación en dos pasos desactivada"); setEnabled(false); setPw(""); }
    catch (err) { toast.error((err as Error).message); }
  };
  const revoke = async (body: Record<string, unknown>) => {
    try { const r = await api<{ revoked: number }>("/api/auth/sessions", { method: "DELETE", json: body }); toast.ok(`${r.revoked} sesión(es) cerrada(s)`); loadSessions(); }
    catch (err) { toast.error((err as Error).message); }
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="h1">Mi cuenta</h1>
      <p className="text-sm text-ink-soft">{me.display_name} · {me.username}{me.email ? ` · ${me.email}` : ""} · {me.role === "admin" ? "Administración" : "Profesional"}</p>

      <form onSubmit={change} className="card space-y-3 p-4">
        <p className="label">Cambiar contraseña</p>
        <Field label="Contraseña actual"><input type="password" className="input" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required /></Field>
        <Field label="Nueva contraseña" hint="Mínimo 12 caracteres. Al cambiarla se cierran tus otras sesiones."><input type="password" className="input" autoComplete="new-password" maxLength={200} value={nw} onChange={(e) => setNw(e.target.value)} required /></Field>
        <Field label="Repite la nueva contraseña"><input type="password" className="input" autoComplete="new-password" maxLength={200} value={nw2} onChange={(e) => setNw2(e.target.value)} required /></Field>
        <button className="btn-primary">Cambiar</button>
      </form>

      <section className="card space-y-3 p-4">
        <p className="label">Verificación en dos pasos</p>
        {enabled ? (
          <>
            <p className="text-sm text-emerald-800">Activada: al entrar se pide un código de tu app autenticadora.</p>
            <p className="text-sm text-ink-soft">Códigos de recuperación sin usar: <b>{remaining ?? "…"}</b> de 10.</p>
            {newCodes ? (
              <div className="space-y-2 text-sm">
                <p>Guarda tus nuevos códigos (los anteriores ya no sirven). No se volverán a mostrar:</p>
                <ul className="grid grid-cols-2 gap-1.5 rounded-xl bg-bg p-3 font-mono tracking-wider">{newCodes.map((c) => <li key={c}>{c}</li>)}</ul>
                <button className="btn-ghost" onClick={() => setNewCodes(null)}>Listo</button>
              </div>
            ) : (
              <form onSubmit={regen} className="flex flex-wrap items-end gap-2">
                <Field label="Código actual de la app"><input className="input w-36 text-center tracking-[0.3em]" inputMode="numeric" maxLength={6} value={regenCode} onChange={(e) => setRegenCode(e.target.value.replace(/\D/g, ""))} required /></Field>
                <button className="btn-ghost">Generar códigos nuevos</button>
              </form>
            )}
            {me.role !== "admin" && (
              <form onSubmit={disable} className="space-y-2 border-t border-line/60 pt-3">
                <Field label="Contraseña para desactivarla"><input type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
                <button className="btn-danger">Desactivar</button>
              </form>
            )}
          </>
        ) : setupOpen ? (
          <MfaSetup onDone={() => { setEnabled(true); setSetupOpen(false); setRemaining(10); }} />
        ) : (
          <><p className="text-sm text-ink-soft">Protege tu cuenta con un código temporal además de la contraseña.</p>
            <button className="btn-gold" onClick={() => setSetupOpen(true)}>Configurar</button></>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <div className="flex items-center gap-2">
          <p className="label mr-auto">Sesiones abiertas</p>
          {sessions.length > 1 && <button className="btn-ghost" onClick={() => revoke({ others: true })}><LogOut size={14} /> Cerrar las demás</button>}
        </div>
        <p className="text-xs text-ink-soft">Las sesiones se cierran solas tras 30 minutos sin actividad o 12 horas desde el inicio.</p>
        <ul className="divide-y divide-line/40 text-sm">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-2 py-2">
              <Monitor size={15} className="text-ink-soft" />
              <span className="mr-auto">{device(s.user_agent)}{s.current && <b className="ml-1 text-emerald-700">(esta)</b>}
                <span className="block text-xs text-ink-soft">Inicio {when(s.created_at)} · última actividad {when(s.last_seen_at)}</span></span>
              {!s.current && <button className="text-xs text-red-700 hover:underline" onClick={() => revoke({ id: s.id })}>Cerrar</button>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
