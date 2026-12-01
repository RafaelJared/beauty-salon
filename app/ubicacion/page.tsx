import type { Metadata } from "next";
import { MapPin, Clock, Navigation, CalendarHeart } from "lucide-react";
import Link from "next/link";
import PageNav from "@/components/ui/PageNav";
import { MAPS_URL, MAPS_EMBED, WAZE_URL, ADDRESS, HOURS } from "@/lib/location";

export const metadata: Metadata = {
  title: "Ubicación",
  description: `Encuéntranos en ${ADDRESS}. ${HOURS}.`,
};

export default function UbicacionPage() {
  return (
    <>
      <PageNav backHref="/" backLabel="Regresar" />

      <section className="section-padding max-w-6xl mx-auto pt-8 pb-20 lg:pb-28">
        <div className="text-center mb-8 lg:mb-10">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="w-8 h-px bg-gold" />
            <span className="eyebrow">Visítanos</span>
            <div className="w-8 h-px bg-gold" />
          </div>
          <h1 className="heading-section text-ink">¿Cómo llegar?</h1>
        </div>

        <div className="grid lg:grid-cols-[1fr_340px] gap-6">
          {/* Mapa interactivo */}
          <div className="rounded-3xl overflow-hidden shadow-strong border border-line/50 bg-line/20 h-[360px] sm:h-[460px] lg:h-[520px]">
            <iframe
              src={MAPS_EMBED}
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title="Mapa de AURÉ Beauty Lounge"
            />
          </div>

          {/* Datos + botones */}
          <div className="bg-white rounded-3xl p-6 sm:p-7 shadow-card border border-line/50 flex flex-col gap-5">
            <div className="flex gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose/15 flex items-center justify-center shrink-0">
                <MapPin size={17} className="text-gold" />
              </span>
              <div>
                <p className="font-body text-xs text-ink-soft/60 uppercase tracking-wider mb-0.5">Dirección</p>
                <p className="font-body text-sm text-ink leading-relaxed">{ADDRESS}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose/15 flex items-center justify-center shrink-0">
                <Clock size={17} className="text-gold" />
              </span>
              <div>
                <p className="font-body text-xs text-ink-soft/60 uppercase tracking-wider mb-0.5">Horario</p>
                <p className="font-body text-sm text-ink">{HOURS}</p>
              </div>
            </div>

            <div className="flex flex-col gap-3 mt-auto pt-2">
              <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="btn-primary justify-center">
                <Navigation size={16} />
                Abrir en Google Maps
              </a>
              <a href={WAZE_URL} target="_blank" rel="noopener noreferrer" className="btn-outline justify-center">
                Abrir en Waze
              </a>
              <Link href="/agendar" className="btn-agendar justify-center py-3.5 text-sm">
                <CalendarHeart size={17} />
                Agendar Cita
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
