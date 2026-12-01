"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import Link from "next/link";
import FaqList from "@/components/ui/FaqList";
import { HelpCircle, ChevronDown, CalendarHeart, MessageCircle } from "lucide-react";
import { whatsappLink } from "@/lib/whatsapp";


export default function FAQ() {
  const [showList, setShowList] = useState(false);

  return (
    <section id="faq" className="py-16 lg:py-32 bg-bg">
      <div className="section-padding max-w-3xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-6 lg:mb-8"
        >
          <span className="eyebrow block mb-3">Antes de reservar</span>
          <h2 className="heading-section text-ink">Resolvamos tus dudas.</h2>
        </motion.div>

        {/* Botón para desplegar las preguntas (opcional) */}
        <button
          onClick={() => setShowList((v) => !v)}
          aria-expanded={showList}
          className="w-full flex items-center justify-center gap-2.5 rounded-full border border-line bg-white px-5 py-3.5 font-body text-sm font-medium text-ink cursor-pointer transition-colors hover:border-gold"
        >
          <HelpCircle size={18} className="text-gold-deep" />
          {showList ? "Ocultar preguntas frecuentes" : "Ver preguntas frecuentes"}
          <ChevronDown
            size={18}
            className={`text-ink-soft transition-transform duration-300 ${showList ? "rotate-180" : ""}`}
          />
        </button>

        <AnimatePresence initial={false}>
          {showList && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="overflow-hidden"
            >
              <FaqList className="mt-6" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Llamado a reservar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mt-8 text-center"
        >
          <p className="font-body text-sm text-ink-soft mb-4">
            ¿Todo claro? Reserva tu espacio en minutos 🌸
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <Link href="/agendar" className="btn-agendar px-8 py-4 text-sm w-full sm:w-auto">
              <CalendarHeart size={18} />
              Agendar Cita
            </Link>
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
        </motion.div>
      </div>
    </section>
  );
}
