"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import Reviews from "@/components/sections/Reviews";
import { whatsappLink } from "@/lib/whatsapp";


export default function FinalCTA() {
  const waLink = whatsappLink("Hola! Me gustaría reservar una cita en AURÉ 💅");

  return (
    <section id="opiniones" className="relative bg-ink text-[#FAF7F2] overflow-hidden scroll-mt-16">
      <div
        className="absolute w-[620px] h-[620px] rounded-full pointer-events-none -top-48 -left-40"
        style={{ background: "radial-gradient(circle, rgba(185,155,125,.35), transparent 65%)" }}
      />
      <div
        className="absolute w-[520px] h-[520px] rounded-full pointer-events-none -bottom-56 -right-32"
        style={{ background: "radial-gradient(circle, rgba(216,194,168,.18), transparent 65%)" }}
      />

      <div className="section-padding max-w-7xl mx-auto py-20 lg:py-28 relative grid lg:grid-cols-2 gap-14 lg:gap-16 items-center">
        {/* Mitad izquierda: Tu momento */}
        <div className="text-center lg:text-left">
          <motion.span
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="eyebrow !text-[#D8C2A8] block mb-4"
          >
            Tu momento
          </motion.span>

          <motion.h2
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="font-display text-white text-[clamp(2.4rem,5vw,4.2rem)] font-medium leading-[1.05] mb-6"
          >
            Mereces sentirte<br />
            <em className="italic text-[#D8C2A8]">irresistible.</em>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="font-body text-[#EDE2D3]/85 max-w-md mx-auto lg:mx-0 mb-10 text-lg"
          >
            Imagina salir de aquí sintiéndote segura, luminosa y completamente tú. Ese día empieza con una cita.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
            className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center lg:justify-start"
          >
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp justify-center !px-8 !py-4"
            >
              <MessageCircle size={16} />
              Reservar por WhatsApp
            </a>
            <Link href="/servicios" className="btn-primary !bg-white !text-ink justify-center">
              Ver servicios
            </Link>
          </motion.div>
        </div>

        {/* Mitad derecha: Opiniones 1 a 1 */}
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="min-w-0"
        >
          <Reviews />
        </motion.div>
      </div>
    </section>
  );
}
