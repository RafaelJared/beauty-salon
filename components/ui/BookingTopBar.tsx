"use client";
// Barra superior de la página /agendar: flecha para volver, pasos de la reserva
// al centro y acceso a la ubicación (reemplaza al menú general en esta página).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";

export default function BookingTopBar({ labels, step, done = false, onStep }: {
  labels: string[]; step: number; done?: boolean; onStep: (s: number) => void;
}) {
  const router = useRouter();
  const back = () => (step > 1 && !done ? onStep(step - 1) : router.push("/servicios"));
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bar-glass bg-bg/90 backdrop-blur-md shadow-[0_1px_0_var(--color-line)]">
      <nav className="section-padding grid grid-cols-[auto_1fr_auto] items-center gap-2 h-16 sm:h-20">
        <button type="button" onClick={back} aria-label="Volver" title="Volver"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-line bg-white/70 text-ink flex items-center justify-center hover:bg-gold hover:border-gold hover:text-white transition-colors">
          <ArrowLeft size={19} />
        </button>

        <div className="flex items-center justify-center gap-0.5 sm:gap-1">
          {labels.map((label, i) => {
            const s = i + 1, active = !done && step === s, isDone = done || step > s;
            return (
              <div key={label} className="flex items-center gap-0.5 sm:gap-1">
                <button type="button" disabled={!isDone || done} onClick={() => isDone && !done && onStep(s)}
                  className={`flex items-center gap-1.5 transition-all duration-300 ${active ? "opacity-100" : isDone ? "opacity-70 hover:opacity-100 cursor-pointer disabled:cursor-default" : "opacity-30 cursor-default"}`}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-body font-medium transition-colors duration-300 ${active ? "bg-gold-deep text-white" : isDone ? "bg-rose/25 text-gold" : "bg-line text-ink-soft"}`}>{isDone ? "✓" : s}</div>
                  <span className="font-body text-xs text-ink hidden sm:block">{label}</span>
                </button>
                {i < labels.length - 1 && <div className="w-3 sm:w-5 h-px bg-line mx-0.5 sm:mx-1" />}
              </div>
            );
          })}
        </div>

        <Link href="/ubicacion" aria-label="Nuestra ubicación" title="Nuestra ubicación"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-line bg-white/70 text-gold-deep flex items-center justify-center hover:bg-gold hover:border-gold hover:text-white transition-colors">
          <MapPin size={19} />
        </Link>
      </nav>
    </header>
  );
}
