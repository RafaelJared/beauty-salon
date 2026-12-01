"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { MapPin } from "lucide-react";

/**
 * Círculo flotante de ubicación (encima del de WhatsApp) que lleva a /ubicacion.
 * Se muestra en todas las páginas menos en la propia página del mapa.
 */
export default function MapFloat() {
  const pathname = usePathname();
  if (pathname === "/ubicacion" || pathname?.startsWith("/admin")) return null;

  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ delay: 1.2, duration: 0.4, type: "spring", stiffness: 200 }}
      className="fixed z-[1000] right-[2rem] bottom-[calc(2rem+56px+14px)] group"
    >
      {/* Anillo pulsante */}
      <span className="absolute inset-0 rounded-full bg-gold/40 animate-ping [animation-duration:2.5s] pointer-events-none" />

      <Link
        href="/ubicacion"
        aria-label="Ver ubicación en el mapa"
        className="relative w-14 h-14 rounded-full bg-gradient-to-br from-gold via-[#967A5E] to-[#6E5843] text-white flex items-center justify-center shadow-strong ring-4 ring-white/70 hover:scale-110 transition-transform"
      >
        <MapPin size={24} />
      </Link>

      <span className="pointer-events-none absolute right-16 top-1/2 -translate-y-1/2 whitespace-nowrap bg-ink text-white text-xs font-body px-3 py-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
        ¿Cómo llegar?
      </span>
    </motion.div>
  );
}
