// Mapa de la ubicación del salón (se muestra al terminar una reserva)
import { MapPin, Navigation } from "lucide-react";
import { MAPS_EMBED, MAPS_URL, WAZE_URL, ADDRESS } from "@/lib/location";

export default function LocationMap() {
  return (
    <div className="mt-6 bg-white rounded-4xl p-5 sm:p-6 shadow-card border border-line/40">
      <p className="eyebrow mb-3 text-center">¿Cómo llegar?</p>
      <div className="rounded-3xl overflow-hidden border border-line/50 bg-line/20 h-[260px] sm:h-[320px]">
        <iframe src={MAPS_EMBED} width="100%" height="100%" style={{ border: 0 }} allowFullScreen loading="lazy"
          referrerPolicy="no-referrer-when-downgrade" title="Mapa de AURÉ Beauty Lounge" />
      </div>
      <p className="flex gap-2 font-body text-sm text-ink-soft mt-4 leading-relaxed">
        <MapPin size={16} className="text-gold shrink-0 mt-0.5" />{ADDRESS}
      </p>
      <div className="flex flex-col sm:flex-row gap-3 mt-4">
        <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="btn-primary justify-center flex-1"><Navigation size={16} /> Abrir en Google Maps</a>
        <a href={WAZE_URL} target="_blank" rel="noopener noreferrer" className="btn-outline justify-center flex-1">Abrir en Waze</a>
      </div>
    </div>
  );
}
