"use client";

// Reserva en línea conectada al sistema central de citas (aplicación independiente).
// - La disponibilidad la decide la agenda: aquí solo se muestran los días y horas que devuelve.
// - Al confirmar, la agenda vuelve a comprobar todo y guarda la cita de forma atómica.
// - Si aún no está configurada, se usa el flujo por WhatsApp (BookingWhatsApp).
// - Si está configurada pero no responde, se muestra un error controlado: nunca se
//   presenta una cita como confirmada si no quedó guardada.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";
import { es } from "date-fns/locale";
import { User, Phone, CheckCircle2, MessageCircle, ShieldCheck, Clock, CalendarDays, RefreshCw } from "lucide-react";
import BookingWhatsApp, { SERVICE_ICONS } from "./BookingWhatsApp";
import { whatsappLink } from "@/lib/whatsapp";

type Svc = { slug: string; name: string; price: string | null; duration_text: string | null; duration_minutes: number | null; bookable: boolean };
type Slot = { starts_at: string; ends_at: string; label: string; end_label: string };
type Booked = { code: string; service: string; price: string | null; starts_at: string; ends_at: string; duration_minutes: number; whatsapp_notifications: boolean };

const TZ = "America/El_Salvador";
const stepLabels = ["Servicio", "Fecha", "Hora", "Datos"];
const localToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-SV", { timeZone: TZ, ...o }).format(new Date(iso));
const fmtTime = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit", hour12: true });
const fmtLong = (iso: string) => fmt(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtDur = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return !h ? `${r} min` : r ? `${h} h ${r} min` : `${h} h`; };
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export default function Booking({ initialService }: { initialService?: string } = {}) {
  const [services, setServices] = useState<Svc[] | null>(null);
  // loading · live (reservas en línea) · whatsapp (aún no configurado) · down (sistema central sin respuesta)
  const [mode, setMode] = useState<"loading" | "live" | "whatsapp" | "down">("loading");

  const load = useCallback(() => {
    setMode("loading");
    fetch("/api/reservas/servicios", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.ok && Array.isArray(d.services)) { setServices(d.services); setMode("live"); }
        else if (r.status === 503 && d.configured === false) setMode("whatsapp");
        else setMode("down");
      })
      .catch(() => setMode("down"));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (mode === "whatsapp") return <BookingWhatsApp initialService={initialService} />;
  return (
    <section id="reservar" className="py-24 lg:py-32 bg-bg">
      <div className="section-padding max-w-2xl mx-auto">
        <div className="text-center mb-12">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="flex items-center justify-center gap-2 mb-4">
            <div className="w-8 h-px bg-gold" /><span className="eyebrow">Agenda en línea</span><div className="w-8 h-px bg-gold" />
          </motion.div>
          <motion.h2 initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }} className="heading-section text-ink">
            Reserva tu Cita
          </motion.h2>
          <motion.p initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 }} className="font-body text-sm text-ink-soft mt-3">
            Elige tu horario y tu cita queda confirmada al instante 🌸
          </motion.p>
        </div>
        {mode === "down" ? (
          <div role="alert" className="bg-white rounded-4xl p-8 sm:p-10 shadow-card border border-line/40 text-center">
            <h3 className="font-display text-2xl text-ink mb-2">Las reservas en línea no están disponibles en este momento</h3>
            <p className="font-body text-sm text-ink-soft mb-6 max-w-sm mx-auto">
              No se registró ninguna cita. Intenta de nuevo en unos minutos o escríbenos por WhatsApp y te ayudamos a agendar.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button type="button" onClick={load} className="btn-outline justify-center text-xs py-2.5 px-6"><RefreshCw size={14} /> Intentar de nuevo</button>
              <a href={whatsappLink(`Hola! Me gustaría agendar una cita${initialService ? ` para *${initialService}*` : ""} 💅`)} target="_blank" rel="noopener noreferrer"
                 className="btn-whatsapp justify-center"><MessageCircle size={16} /> Agendar por WhatsApp</a>
            </div>
          </div>
        ) : mode === "loading" || !services
          ? <div className="bg-white rounded-4xl p-10 shadow-card border border-line/40 flex items-center justify-center gap-2 text-sm text-ink-soft"><RefreshCw size={16} className="animate-spin text-gold" /> Cargando horarios…</div>
          : <LiveBooking services={services} initialService={initialService} />}
      </div>
    </section>
  );
}

function LiveBooking({ services, initialService }: { services: Svc[]; initialService?: string }) {
  const pre = services.find((s) => s.name === initialService);
  const [step, setStep] = useState(pre ? (pre.bookable ? 2 : 1) : 1);
  const [svc, setSvc] = useState<Svc | null>(pre ?? null);
  const [days, setDays] = useState<Set<string> | null>(null);
  const [month, setMonth] = useState<Date>(fromYmd(localToday()));
  const [date, setDate] = useState<string>("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<Booked | null>(null);
  const key = useRef(newKey()); // misma clave si se envía dos veces → una sola cita

  const phoneValid = phone.replace(/\D/g, "").length >= 8;

  // Días con disponibilidad (62 días desde hoy, según la agenda)
  useEffect(() => {
    if (!svc?.bookable) return;
    setDays(null);
    fetch(`/api/reservas/fechas?${new URLSearchParams({ service: svc.slug, from: localToday(), days: "62" })}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setDays(new Set((d.dates ?? []).filter((x: { available: boolean }) => x.available).map((x: { date: string }) => x.date))))
      .catch(() => setDays(new Set()));
  }, [svc]);

  const loadSlots = useCallback(async (d: string) => {
    if (!svc) return;
    setSlots(null);
    try {
      const r = await fetch(`/api/reservas/horarios?${new URLSearchParams({ service: svc.slug, date: d })}`, { cache: "no-store" });
      const data = await r.json();
      setSlots(r.ok ? data.slots ?? [] : []);
    } catch { setSlots([]); }
  }, [svc]);

  const pickService = (s: Svc) => {
    if (!s.bookable) return;
    setSvc(s); setDate(""); setSlot(null); setError("");
    setTimeout(() => setStep(2), 200);
  };
  const pickDate = (d: Date | undefined) => {
    if (!d) return;
    const s = ymd(d); setDate(s); setSlot(null); setError("");
    loadSlots(s);
    setTimeout(() => setStep(3), 200);
  };
  const pickSlot = (s: Slot) => { setSlot(s); setError(""); setTimeout(() => setStep(4), 200); };

  const confirm = async () => {
    if (!svc || !slot || busy) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/reservas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: svc.slug, starts_at: slot.starts_at, name: name.trim(), phone: phone.trim(),
          idempotency_key: key.current, whatsapp_consent: consent }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.booking) { setBooked(d.booking); return; }
      if (r.status === 409) {               // el horario se ocupó mientras tanto
        setError(d.error ?? "Ese horario acaba de ocuparse. Elige otro, por favor.");
        key.current = newKey(); setSlot(null); setStep(3); loadSlots(date);
        return;
      }
      setError(d.error ?? "No pudimos completar la reserva. Intenta de nuevo o escríbenos por WhatsApp.");
    } catch {
      setError("No pudimos completar la reserva: no se registró ninguna cita. Revisa tu conexión e intenta de nuevo.");
    } finally { setBusy(false); }
  };

  const reset = () => { setStep(1); setSvc(null); setDate(""); setSlot(null); setName(""); setPhone(""); setConsent(false); setBooked(null); setError(""); key.current = newKey(); };

  const waLink = useMemo(() => whatsappLink(`Hola! Me gustaría agendar una cita${svc ? ` para *${svc.name}*` : ""} 💅`), [svc]);
  const today = fromYmd(localToday());

  if (booked) {
    return (
      <div className="bg-white rounded-4xl p-8 sm:p-10 shadow-card border border-line/40 text-center">
        <CheckCircle2 size={56} className="text-gold mx-auto mb-4" />
        <h3 className="font-display text-3xl text-ink mb-2">¡Tu cita está confirmada!</h3>
        <p className="font-body text-ink-soft text-sm max-w-sm mx-auto leading-relaxed">
          Te esperamos en AURÉ Beauty Lounge 🌸{booked.whatsapp_notifications ? " Te enviaremos la confirmación y recordatorios por WhatsApp." : ""}
        </p>
        <div className="bg-rose/15 rounded-2xl p-4 text-left max-w-sm mx-auto mt-6 space-y-1.5 font-body text-sm text-ink">
          <p>✂️ <b>{booked.service}</b>{booked.price ? ` · ${booked.price}` : ""}</p>
          <p className="first-letter:uppercase">📅 {fmtLong(booked.starts_at)}</p>
          <p>🕐 {fmtTime(booked.starts_at)} – {fmtTime(booked.ends_at)} ({fmtDur(booked.duration_minutes)})</p>
          <p className="text-xs text-ink-soft pt-1">Código de reserva: <b className="tracking-wider text-ink">{booked.code}</b></p>
        </div>
        <p className="font-body text-xs text-ink-soft/80 mt-4">¿Necesitas cambiar o cancelar? Escríbenos por WhatsApp con tu código.</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-6">
          <a href={whatsappLink(`Hola! Tengo la reserva ${booked.code} y quisiera hacer un cambio 🙏`)} target="_blank" rel="noopener noreferrer" className="btn-whatsapp justify-center"><MessageCircle size={16} /> Escribir al salón</a>
          <button type="button" onClick={reset} className="btn-outline text-xs py-2.5 px-6 justify-center">Hacer otra reserva</button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-center gap-1 mb-10">
        {stepLabels.map((label, i) => {
          const s = i + 1, active = step === s, isDone = step > s;
          return (
            <div key={label} className="flex items-center gap-1">
              <button type="button" disabled={!isDone} onClick={() => isDone && setStep(s)}
                className={`flex items-center gap-1.5 transition-all duration-300 ${active ? "opacity-100" : isDone ? "opacity-70 hover:opacity-100 cursor-pointer" : "opacity-30 cursor-default"}`}>
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-body font-medium transition-colors duration-300 ${active ? "bg-gold-deep text-white" : isDone ? "bg-rose/25 text-gold" : "bg-line text-ink-soft"}`}>{isDone ? "✓" : s}</div>
                <span className="font-body text-xs text-ink hidden sm:block">{label}</span>
              </button>
              {i < 3 && <div className="w-5 h-px bg-line mx-1" />}
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-4xl p-6 sm:p-10 shadow-card border border-line/40 min-h-[300px]">
        {error && <p role="alert" className="mb-4 rounded-2xl bg-red-50 px-4 py-3 font-body text-sm text-red-700">{error}</p>}

        {step === 1 && (
          <div>
            <h3 className="font-display text-2xl text-ink mb-2">¿Qué servicio deseas?</h3>
            <p className="font-body text-xs text-ink-soft/70 mb-6">Toca uno para continuar</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {services.map((s) => {
                const Icon = SERVICE_ICONS[s.name];
                const active = svc?.slug === s.slug;
                if (!s.bookable) {
                  return (
                    <a key={s.slug} href={whatsappLink(`Hola! Me gustaría agendar una cita para *${s.name}* 💅`)} target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 text-left px-5 py-4 rounded-2xl border-2 border-dashed border-line/70 font-body text-sm text-ink-soft hover:border-rose">
                      <span>{s.name}<span className="block text-[0.7rem] text-gold-deep">Agéndalo por WhatsApp</span></span>
                      <span className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-[#e8f8ee] text-[#25D366]"><MessageCircle size={16} /></span>
                    </a>
                  );
                }
                return (
                  <button key={s.slug} type="button" onClick={() => pickService(s)}
                    className={`flex items-center justify-between gap-3 text-left px-5 py-4 rounded-2xl border-2 font-body text-sm transition-all duration-200 ${active ? "border-gold bg-rose/15 text-ink font-medium" : "border-line/60 text-ink-soft hover:border-rose hover:bg-rose/10"}`}>
                    <span>{s.name}<span className="block text-[0.7rem] text-ink-soft/80">{s.price}{s.duration_minutes ? ` · ${fmtDur(s.duration_minutes)}` : ""}</span></span>
                    {Icon && <span className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors ${active ? "bg-gold-deep text-white" : "bg-rose/25 text-gold-deep"}`}><Icon size={16} /></span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && svc && (
          <div>
            <h3 className="font-display text-2xl text-ink mb-2">Elige una fecha</h3>
            <p className="font-body text-sm text-ink-soft mb-6">
              ✂️ <span className="font-medium text-ink">{svc.name}</span>
              <button type="button" onClick={() => setStep(1)} className="ml-2 text-xs text-gold-deep underline underline-offset-2 hover:text-gold">Cambiar</button>
            </p>
            <div className="flex justify-center mb-4">
              {days === null ? (
                <p className="flex items-center gap-2 py-10 font-body text-sm text-ink-soft"><RefreshCw size={15} className="animate-spin text-gold" /> Consultando disponibilidad…</p>
              ) : (
                <DayPicker mode="single" selected={date ? fromYmd(date) : undefined} onSelect={pickDate} locale={es}
                  month={month} onMonthChange={setMonth} fromDate={today}
                  disabled={(d) => !days.has(ymd(d))} />
              )}
            </div>
            {days && days.size === 0 && <p className="text-center font-body text-sm text-ink-soft mb-4">No hay horarios libres en las próximas semanas. <a href={waLink} target="_blank" rel="noopener noreferrer" className="text-[#25D366] underline">Escríbenos por WhatsApp</a>.</p>}
            <button type="button" onClick={() => setStep(1)} className="btn-outline text-xs py-2.5 px-5">Atrás</button>
          </div>
        )}

        {step === 3 && svc && (
          <div>
            <h3 className="font-display text-2xl text-ink mb-2">Elige un horario</h3>
            {date && <p className="font-body text-sm text-ink-soft mb-6 first-letter:uppercase">{fmtLong(`${date}T12:00:00-06:00`)}</p>}
            {slots === null ? (
              <p className="flex items-center gap-2 py-6 font-body text-sm text-ink-soft"><RefreshCw size={15} className="animate-spin text-gold" /> Buscando horarios…</p>
            ) : slots.length === 0 ? (
              <p className="font-body text-sm text-ink-soft mb-6">Ya no quedan horarios este día. Elige otra fecha.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-8">
                {slots.map((s) => (
                  <button key={s.starts_at} type="button" onClick={() => pickSlot(s)}
                    className={`py-2.5 px-3 rounded-xl border font-body text-xs transition-all duration-200 ${slot?.starts_at === s.starts_at ? "bg-gold-deep text-white border-gold" : "border-line/60 text-ink-soft hover:border-rose"}`}>
                    <span className="block text-sm font-medium">{s.label}</span>
                    <span className="block opacity-80">hasta {s.end_label}</span>
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setStep(2)} className="btn-outline text-xs py-2.5 px-5">Atrás</button>
          </div>
        )}

        {step === 4 && svc && slot && (
          <div>
            <h3 className="font-display text-2xl text-ink mb-6">Tus datos y resumen</h3>
            <div className="bg-rose/15 rounded-2xl p-4 mb-6 space-y-1.5 font-body text-sm text-ink">
              <p className="eyebrow mb-2">Resumen de tu cita</p>
              <p>✂️ <b>{svc.name}</b>{svc.price ? <> · <span>{svc.price}</span></> : null}</p>
              <p className="flex items-center gap-1.5 first-letter:uppercase"><CalendarDays size={14} className="text-gold-deep" /> {fmtLong(slot.starts_at)}</p>
              <p className="flex items-center gap-1.5"><Clock size={14} className="text-gold-deep" /> {fmtTime(slot.starts_at)} – {fmtTime(slot.ends_at)}
                {svc.duration_minutes && <span className="text-ink-soft">({fmtDur(svc.duration_minutes)} aprox.)</span>}</p>
            </div>
            <div className="space-y-4 mb-5">
              <div className="relative">
                <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft/60 pointer-events-none" />
                <input type="text" autoComplete="name" placeholder="Tu nombre completo" maxLength={80} value={name} onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl border border-line/60 bg-bg font-body text-sm text-ink placeholder:text-ink-soft/50 focus:outline-none focus:border-gold focus:ring-2 focus:ring-gold/10 transition-all" />
              </div>
              <div className="relative">
                <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft/60 pointer-events-none" />
                <input type="tel" inputMode="tel" autoComplete="tel" placeholder="Tu número de WhatsApp (ej. 7974-1855)" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl border border-line/60 bg-bg font-body text-sm text-ink placeholder:text-ink-soft/50 focus:outline-none focus:border-gold focus:ring-2 focus:ring-gold/10 transition-all" />
                {phone.length > 0 && !phoneValid && <p className="font-body text-xs text-gold-deep mt-1.5 ml-1">Ingresa un número de al menos 8 dígitos</p>}
              </div>
              <label className="flex items-start gap-2.5 font-body text-xs text-ink-soft leading-relaxed cursor-pointer">
                <input type="checkbox" className="mt-0.5 accent-[#806749]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                Quiero recibir por WhatsApp la confirmación y recordatorios de esta cita (24 h y 2 h antes). No enviamos publicidad.
              </label>
            </div>
            <div className="flex items-center gap-2 mb-6 text-ink-soft/70">
              <ShieldCheck size={14} className="text-gold flex-shrink-0" />
              <p className="font-body text-xs">Sin pago en línea. Usamos tus datos solo para gestionar tu cita.</p>
            </div>
            <div className="flex justify-between items-center gap-3">
              <button type="button" onClick={() => setStep(3)} className="btn-outline text-xs py-2.5 px-5">Atrás</button>
              <button type="button" disabled={!name.trim() || !phoneValid || busy} onClick={confirm}
                className="btn-agendar px-6 py-3 text-sm disabled:opacity-40 disabled:cursor-not-allowed">
                {busy ? "Confirmando…" : "Confirmar cita"}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
