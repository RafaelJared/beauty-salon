"use client";
import { useState } from "react";
import { ShieldCheck, Copy } from "lucide-react";
import { api, ApiError } from "./api";
import { Field, toast } from "./ui";

/** Activación de la verificación en dos pasos + muestra única de los códigos de recuperación */
export function MfaSetup({ onDone }: { onDone: () => void }) {
  const [setup, setSetup] = useState<{ secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try { setSetup(await api<{ secret: string }>("/api/auth/mfa")); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "No se pudo iniciar."); }
    finally { setBusy(false); }
  };
  const confirm = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { setCodes((await api<{ recovery_codes: string[] }>("/api/auth/mfa", { method: "POST", json: { code } })).recovery_codes); }
    catch (err) { toast.error(err instanceof ApiError ? err.message : "Código incorrecto."); }
    finally { setBusy(false); }
  };

  if (codes) {
    return (
      <div className="space-y-3 text-sm">
        <p className="flex items-center gap-2 font-medium text-emerald-800"><ShieldCheck size={16} /> Verificación en dos pasos activada.</p>
        <p>Guarda estos <b>códigos de recuperación</b> en un lugar seguro (por ejemplo, un gestor de contraseñas). Cada uno sirve <b>una sola vez</b> para entrar si pierdes tu teléfono. No se volverán a mostrar.</p>
        <ul className="grid grid-cols-2 gap-1.5 rounded-xl bg-bg p-3 font-mono text-sm tracking-wider">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
        <button type="button" className="btn-ghost" onClick={() => navigator.clipboard?.writeText(codes.join("\n")).then(() => toast.ok("Copiados"))}><Copy size={14} /> Copiar</button>
        <label className="flex items-center gap-2"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> Ya guardé mis códigos</label>
        <button className="btn-primary" disabled={!saved} onClick={onDone}>Continuar</button>
      </div>
    );
  }
  if (!setup) {
    return (
      <div className="space-y-3 text-sm">
        <p>Necesitas una app autenticadora en tu teléfono (Google Authenticator, Microsoft Authenticator u otra compatible).</p>
        <button className="btn-gold" disabled={busy} onClick={start}>Configurar ahora</button>
      </div>
    );
  }
  return (
    <form onSubmit={confirm} className="space-y-3 text-sm">
      <p>1. En la app, agrega una cuenta con esta clave (tipo: basada en tiempo, 6 dígitos):</p>
      <p className="select-all break-all rounded-xl bg-bg px-3 py-2 font-mono text-base tracking-wider">{setup.secret.match(/.{1,4}/g)?.join(" ")}</p>
      <Field label="2. Escribe el código que muestra la app">
        <input className="input w-40 text-center tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
               value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
      </Field>
      <button className="btn-primary" disabled={busy || code.length !== 6}>Activar</button>
    </form>
  );
}
