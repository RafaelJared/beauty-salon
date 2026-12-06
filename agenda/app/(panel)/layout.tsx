"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, ListChecks, Users, Scissors, UserRound, Clock, Bell, KeyRound, ShieldCheck, LogOut, Menu, X } from "lucide-react";
import { api } from "@/components/api";
import { Toaster } from "@/components/ui";
import type { Me } from "@/components/types";
import { MeContext } from "@/components/me";
import { MfaSetup } from "@/components/MfaSetup";

const NAV = [
  { href: "/", label: "Agenda", icon: CalendarDays, admin: false },
  { href: "/citas", label: "Citas", icon: ListChecks, admin: false },
  { href: "/clientes", label: "Clientes", icon: Users, admin: true },
  { href: "/servicios", label: "Servicios", icon: Scissors, admin: true },
  { href: "/profesionales", label: "Profesionales", icon: UserRound, admin: true },
  { href: "/horarios", label: "Horarios y bloqueos", icon: Clock, admin: true },
  { href: "/avisos", label: "Avisos WhatsApp", icon: Bell, admin: true },
  { href: "/usuarios", label: "Usuarios", icon: ShieldCheck, admin: true },
  { href: "/cuenta", label: "Mi cuenta", icon: KeyRound, admin: false },
];

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);

  useEffect(() => {
    api<{ authenticated: boolean; user?: Me; mfa_setup_required?: boolean }>("/api/auth/me")
      .then((d) => {
        if (!d.authenticated || !d.user) return router.replace("/login");
        setMfaRequired(Boolean(d.mfa_setup_required)); setMe(d.user);
      })
      .catch(() => router.replace("/login"));
  }, [router]);
  useEffect(() => setOpen(false), [path]);

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  };

  if (!me) return <div className="flex min-h-screen items-center justify-center text-sm text-ink-soft">Cargando…</div>;
  if (mfaRequired) {
    return (
      <main className="flex min-h-screen items-center justify-center p-5">
        <div className="card w-full max-w-md p-7">
          <p className="font-display text-2xl text-ink">Protege tu cuenta</p>
          <p className="mb-4 mt-1 text-sm text-ink-soft">Para la administración, la verificación en dos pasos es obligatoria. Actívala para continuar.</p>
          <MfaSetup onDone={() => { setMfaRequired(false); setMe({ ...me, mfa: true }); }} />
          <button onClick={logout} className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-soft hover:text-red-700"><LogOut size={13} /> Cerrar sesión</button>
        </div>
        <Toaster />
      </main>
    );
  }
  const items = NAV.filter((n) => !n.admin || me.role === "admin");

  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${active ? "bg-ink text-white" : "text-ink-soft hover:bg-bg-alt hover:text-ink"}`}>
            <Icon size={16} /> {label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <MeContext.Provider value={me}>
      <div className="min-h-screen lg:grid lg:grid-cols-[230px_1fr]">
        {/* Barra lateral (escritorio) */}
        <aside className="hidden border-r border-line/60 bg-white/70 p-4 lg:flex lg:flex-col lg:gap-6 lg:sticky lg:top-0 lg:h-screen">
          <div>
            <p className="font-display text-2xl font-semibold text-ink">AURÉ</p>
            <p className="text-[0.6rem] font-semibold uppercase tracking-[0.3em] text-gold-deep">Agenda</p>
          </div>
          {nav}
          <div className="mt-auto border-t border-line/60 pt-3 text-xs text-ink-soft">
            <p className="font-medium text-ink">{me.display_name}</p>
            <p>{me.role === "admin" ? "Administración" : "Profesional"}</p>
            <button onClick={logout} className="mt-2 inline-flex items-center gap-1.5 text-ink-soft hover:text-red-700"><LogOut size={14} /> Cerrar sesión</button>
          </div>
        </aside>

        {/* Barra superior (móvil) */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line/60 bg-bg/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <p className="font-display text-xl font-semibold">AURÉ <span className="text-xs font-body font-semibold uppercase tracking-[0.25em] text-gold-deep">Agenda</span></p>
          <button onClick={() => setOpen(!open)} className="rounded-full p-2" aria-label="Menú">{open ? <X size={20} /> : <Menu size={20} />}</button>
        </header>
        {open && (
          <div className="fixed inset-x-0 top-[49px] z-30 border-b border-line bg-white p-3 shadow-card lg:hidden">
            {nav}
            <button onClick={logout} className="mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-red-700 hover:bg-red-50"><LogOut size={16} /> Cerrar sesión</button>
          </div>
        )}

        <main className="min-w-0 p-3 sm:p-6">{children}</main>
      </div>
      <Toaster />
    </MeContext.Provider>
  );
}
