"use client";

import { motion } from "framer-motion";
import { useInView } from "framer-motion";
import { useRef } from "react";
import Link from "next/link";
import FaqList from "@/components/ui/FaqList";
import {
  Scissors, Sparkles, Wind, Waves, Palette, Brush,
  Highlighter, Droplets, CalendarHeart, ChevronRight, MessageCircle,
} from "lucide-react";
import { whatsappLink } from "@/lib/whatsapp";


const services = [
  {
    id: 1,
    icon: Palette,
    name: "Tinte de Cabello",
    solves: "Resuelve: color apagado, canas, raíces marcadas",
    description:
      "Coloración profesional con marcas premium. Tinte completo y técnicas de fantasía.",
    price: "Desde $49.90",
    duration: "2–3 horas",
    popular: true,
    color: "from-rose/25 to-rose/20",
  },
  {
    id: 2,
    icon: Wind,
    name: "Alisado Permanente",
    solves: "Resuelve: cabello encrespado, frizz, difícil de peinar",
    description:
      "Alisado keratina, japonés y nanoplastia. Hasta 6 meses de duración con cabello liso y brillante.",
    price: "Desde $89.90",
    duration: "3–4 horas",
    popular: true,
    color: "from-bg-alt to-line",
  },
  {
    id: 7,
    icon: Highlighter,
    name: "Diseño de Color",
    solves: "Resuelve: color plano, sin dimensión ni luz",
    description:
      "Mechas tradicionales, baby lights y balayage. Iluminación y dimensión personalizada.",
    price: "Desde $99.90",
    duration: "3–4 horas",
    popular: true,
    color: "from-rose/25 to-line",
  },
  {
    id: 8,
    icon: Droplets,
    name: "Rituales SOS",
    solves: "Resuelve: cabello sumamente dañado y sin vida",
    description:
      "Nutrición, reparación, hidratación o fortalecimiento para cabellos dañados y/o procedados químicamente, incluye estilizado.",
    price: "Desde $45.90",
    duration: "1–2 horas",
    popular: false,
    color: "from-line to-rose/20",
  },
  {
    id: 3,
    icon: Sparkles,
    name: "Secado/Planchado",
    solves: "Resuelve: falta de brillo, ondas indeseadas",
    description:
      "Secado o Planchado profesional, con finalizado profesional y duradero, incluye protector térmico y gotas selladoras.",
    price: "Desde $15.90",
    duration: "45 min",
    popular: false,
    color: "from-rose/20 to-rose/25",
  },
  {
    id: 4,
    icon: Waves,
    name: "Ondas Perfectas",
    solves: "Resuelve: cabello sin movimiento, look plano",
    description:
      "Ondas románticas, surferas o clásicas. Usamos técnica de ondas con pinza y difusor.",
    price: "Desde $15.90",
    duration: "1 hora",
    popular: false,
    color: "from-line to-bg-alt",
  },
  {
    id: 6,
    icon: Brush,
    name: "Esmaltado de Uñas",
    solves: "Resuelve: uñas descuidadas, ocasión especial",
    description:
      "Manicure express o pedicure express de gel permanente. Diseños personalizados y nail art.",
    price: "$15.90",
    duration: "45 min–1.5h",
    popular: false,
    color: "from-rose/20 to-line",
  },
  {
    id: 5,
    icon: Scissors,
    name: "Corte de Cabello",
    solves: "Resuelve: falta de forma, puntas dañadas",
    description:
      "Corte personalizado según tu estructura facial y estilo de vida.",
    price: "$15.90",
    duration: "1 hora",
    popular: false,
    color: "from-rose/25 to-bg-alt",
  },
];

// Tarjeta compacta: 3 por fila en celular; en pantallas grandes se acomodan solas
function ServiceCard({ service, index }: { service: typeof services[0]; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const Icon = service.icon;
  const bookHref = `/agendar?servicio=${encodeURIComponent(service.name)}`;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 24 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, delay: (index % 6) * 0.06, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="group bg-white rounded-2xl border border-line/70 overflow-hidden flex flex-col hover:shadow-medium hover:-translate-y-1 transition-all duration-300"
    >
      <div className={`aspect-[4/3] sm:aspect-[16/9] bg-gradient-to-br ${service.color} flex items-center justify-center relative`}>
        <Icon className="text-gold-deep w-5 h-5 sm:w-6 sm:h-6" />
        {service.popular && (
          <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 bg-gold-deep text-white text-[0.45rem] sm:text-[0.55rem] font-body font-medium tracking-widest uppercase px-1.5 sm:px-2 py-0.5 rounded-full leading-none sm:leading-normal">
            Popular
          </span>
        )}
      </div>

      <div className="p-2 sm:p-4 flex flex-col flex-1">
        <h3 className="font-display text-[0.92rem] sm:text-lg font-medium text-ink leading-tight mb-0.5 sm:mb-1 [overflow-wrap:anywhere]">
          {/* espacio invisible tras "/" para que "Secado/Planchado" pueda partirse en dos líneas */}
          {service.name.replace("/", "/​")}
        </h3>
        <p className="hidden sm:block font-body text-[0.7rem] text-gold-deep font-medium mb-1.5 line-clamp-1">
          {service.solves.replace("Resuelve: ", "")}
        </p>
        <p className="hidden sm:block font-body text-xs text-ink-soft leading-relaxed line-clamp-3 mb-3">
          {service.description}
        </p>

        <div className="mt-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 mb-2 sm:mb-3 pt-1.5 sm:pt-3 border-t border-line/60">
            <span className="font-display text-sm sm:text-lg font-semibold text-ink leading-none">{service.price}</span>
            <span className="font-body text-[0.6rem] sm:text-[0.7rem] text-ink-soft">⏱ {service.duration}</span>
          </div>
          <Link
            href={bookHref}
            className="btn-gold w-full justify-center !gap-1 !px-1 !py-1.5 sm:!py-2 !text-[0.62rem] sm:!text-xs"
          >
            <CalendarHeart className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            Agendar
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

export default function Services() {
  const headRef = useRef<HTMLDivElement>(null);
  const headInView = useInView(headRef, { once: true, margin: "-60px" });

  return (
    <section id="servicios" className="py-16 lg:py-32 bg-bg">
      <div className="section-padding max-w-7xl mx-auto">

        <div ref={headRef} className="text-center mb-8 lg:mb-14">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={headInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6 }}
            className="flex items-center justify-center gap-2 mb-4"
          >
            <div className="w-8 h-px bg-gold" />
            <span className="eyebrow">Lo que ofrecemos</span>
            <div className="w-8 h-px bg-gold" />
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={headInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="heading-section text-ink"
          >
            Nuestros Servicios
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={headInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.25 }}
            className="font-body text-sm sm:text-base text-ink-soft mt-4 max-w-lg mx-auto leading-relaxed"
          >
            Cada servicio está diseñado para realzar tu belleza natural con
            productos premium y técnicas modernas.
          </motion.p>
        </div>

        {/* 3 por fila en celular · en pantallas mayores, tantas como quepan (mín. 210px) */}
        <div className="grid grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2 sm:gap-5">
          {services.map((s, i) => (
            <ServiceCard key={s.id} service={s} index={i} />
          ))}
        </div>

        {/* Un solo botón de WhatsApp, centrado, debajo de todas las tarjetas */}
        <div className="flex justify-center mt-8 sm:mt-10">
          <a
            href={whatsappLink("Hola! Me gustaría reservar una cita en AURÉ 💅")}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-whatsapp justify-center !px-8 !py-4 w-full sm:w-auto"
          >
            <MessageCircle size={17} />
            Reservar por WhatsApp
          </a>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mt-12"
        >
          <p className="font-display text-2xl sm:text-3xl text-ink mb-1">
            ¿Tienes dudas sobre algún servicio?
          </p>
          <p className="font-body text-sm text-ink-soft mb-2">
            Aquí respondemos las preguntas más frecuentes.
          </p>
          <FaqList className="max-w-3xl mx-auto text-left mb-8" />
          <p className="font-body text-sm text-ink-soft mb-4">
            ¿No encontraste tu respuesta? Escríbenos:
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={whatsappLink("Hola! Quisiera más información sobre sus servicios 💅")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline inline-flex items-center gap-2"
            >
              Consultar ahora <ChevronRight size={16} />
            </a>
            <a
              href={whatsappLink("Hola! Me gustaría preguntar por más servicios que ofrecen ✨")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline inline-flex items-center gap-2"
            >
              Preguntar por más servicios <ChevronRight size={16} />
            </a>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
