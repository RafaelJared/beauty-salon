"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/components/api";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ authenticated: boolean }>("/api/auth/me").then((d) => d.authenticated && router.replace("/")).catch(() => {});
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const d = await api<{ ok?: boolean; mfa_required?: boolean }>("/api/auth/login", {
        method: "POST", json: { username, password, ...(needCode ? { code } : {}) },
      });
      if (d.mfa_required) { setNeedCode(true); return; }
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo iniciar sesión.");
      if (needCode) setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <form onSubmit={submit} className="card w-full max-w-sm p-8">
        <p className="font-display text-3xl font-semibold tracking-wide text-ink">AURÉ</p>
        <p className="mb-6 text-[0.65rem] font-semibold uppercase tracking-[0.3em] text-gold-deep">Agenda · Beauty Lounge</p>
        {!needCode ? (
          <div className="space-y-3">
            <label className="block"><span className="label">Usuario o correo</span>
              <input className="input" autoComplete="username" value={username} maxLength={120} required
                     onChange={(e) => setUsername(e.target.value)} autoFocus /></label>
            <label className="block"><span className="label">Contraseña</span>
              <input className="input" type="password" autoComplete="current-password" value={password} maxLength={200} required
                     onChange={(e) => setPassword(e.target.value)} /></label>
          </div>
        ) : (
          <label className="block"><span className="label">Código de verificación</span>
            <input className="input text-center text-lg tracking-[0.3em] uppercase" autoComplete="one-time-code"
                   value={code} maxLength={11} required autoFocus onChange={(e) => setCode(e.target.value.replace(/[^0-9A-Za-z-]/g, ""))} />
            <span className="mt-1 block text-xs text-ink-soft/70">Código de 6 dígitos de tu app autenticadora, o uno de tus códigos de recuperación (XXXXX-XXXXX).</span>
          </label>
        )}
        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <button className="btn-primary mt-5 w-full py-2.5" disabled={busy}>{busy ? "Verificando…" : needCode ? "Verificar" : "Entrar"}</button>
      </form>
    </main>
  );
}
