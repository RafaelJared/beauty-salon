"use client";

import { motion } from "framer-motion";
import {
  MapPin,
  Phone,
  Clock,
  Instagram,
  MessageCircle,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { whatsappLink } from "@/lib/whatsapp";

// Google Maps
const MAPS_URL =
  "https://maps.app.goo.gl/K9UoyzmkgKNiQYK5A";

const MAPS_EMBED =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2781.081640833281!2d-89.25226892342536!3d13.6970359!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x8f63310cf2187955%3A0xa1f4ffa6681c99ad!2sAUR%C3%89%20Beauty%20Lounge!5e1!3m2!1ses-419!2ssv!4v1786322749933!5m2!1ses-419!2ssv";

const info = [
  {
    icon: MapPin,
    label: "Dirección",
    value:
      "Ave. Jerusalén, calle la mascota, sunset plaza #14, San Salvador, El Salvador",
    href: MAPS_URL,
  },
  {
    icon: Phone,
    label: "WhatsApp",
    value: "6974 1855",
    href: whatsappLink(),
  },
  {
    icon: Phone,
    label: "Teléfono fijo",
    value: "2228 5580",
    href: null,
  },
  {
    icon: Clock,
    label: "Horario",
    value: "Lun – Sáb: 9:00 AM – 6:00 PM",
    href: null,
  },
];

export default function Contact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanName = name.trim().slice(0, 80);
    const cleanEmail = email.trim().slice(0, 120);
    const cleanMessage = message.trim().slice(0, 1000);

    if (!cleanName || !cleanEmail || !cleanMessage) {
      toast.error("Completa todos los campos.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error("Escribe un email válido.");
      return;
    }

    setLoading(true);

    const whatsappUrl = whatsappLink(
      `Hola! Soy *${cleanName}* (${cleanEmail}).\n\n${cleanMessage}`
    );

    window.open(whatsappUrl, "_blank", "noopener,noreferrer");

    toast.success("¡Mensaje enviado por WhatsApp! ✨");

    setName("");
    setEmail("");
    setMessage("");

    setLoading(false);
  };

  return (
    <section
      id="contacto"
      className="py-14 sm:py-24 lg:py-32 bg-bg-alt"
    >
      <div className="section-padding max-w-7xl mx-auto">

        {/* Header */}
        <div className="text-center mb-8 sm:mb-14">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex items-center justify-center gap-2 mb-4"
          >
            <div className="w-8 h-px bg-gold" />

            <span className="eyebrow">
              Estamos aquí
            </span>

            <div className="w-8 h-px bg-gold" />
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="heading-section text-ink"
          >
            Contáctanos
          </motion.h2>
        </div>

        {/* Celular: datos → formulario → mapa. Escritorio: datos y mapa a la izquierda, formulario a la derecha */}
        <div className="grid lg:grid-cols-2 gap-6 lg:gap-x-12 lg:gap-y-6">

          {/* Left: Info */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="order-1 lg:order-none lg:col-start-1 lg:row-start-1"
          >
            <div className="space-y-4 sm:space-y-5 mb-6 sm:mb-10">

              {info.map((item) => {
                const Icon = item.icon;

                const content = (
                  <div className="flex gap-4 items-start group">
                    <div className="w-10 h-10 rounded-xl bg-rose/15 flex items-center justify-center flex-shrink-0 group-hover:bg-rose/25 transition-colors">
                      <Icon
                        size={16}
                        className="text-gold"
                      />
                    </div>

                    <div>
                      <p className="font-body text-xs text-ink-soft/60 uppercase tracking-wider mb-0.5">
                        {item.label}
                      </p>

                      <p
                        className={`font-body text-sm text-ink ${
                          item.href
                            ? "group-hover:text-gold transition-colors"
                            : ""
                        }`}
                      >
                        {item.value}
                      </p>
                    </div>
                  </div>
                );

                return item.href ? (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {content}
                  </a>
                ) : (
                  <div key={item.label}>
                    {content}
                  </div>
                );
              })}

            </div>

            {/* Social */}
            <div className="flex gap-3">

              {/* Instagram */}
              <a
                href="https://www.instagram.com/aure_beautylounge/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="w-10 h-10 rounded-full bg-rose/15 flex items-center justify-center text-gold hover:bg-rose/25 transition-colors"
              >
                <Instagram size={16} />
              </a>

              {/* WhatsApp */}
              <a
                href={whatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="w-10 h-10 rounded-full bg-[#e8f8ee] flex items-center justify-center text-[#25D366] hover:bg-[#d0f0da] transition-colors"
              >
                <MessageCircle size={16} />
              </a>

            </div>
          </motion.div>

          {/* Google Maps (en celular va debajo del formulario) */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="order-3 lg:order-none lg:col-start-1 lg:row-start-2"
          >
            <a
              href={MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-3xl overflow-hidden shadow-soft border border-line/40 hover:shadow-medium transition-shadow"
            >
              <div className="relative w-full h-52 bg-line/20">

                <iframe
                  src={MAPS_EMBED}
                  width="100%"
                  height="100%"
                  style={{
                    border: 0,
                    pointerEvents: "none",
                  }}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title="Ubicación AURÉ Beauty Lounge"
                />

                {/* Overlay */}
                <div className="absolute inset-0 flex items-end justify-center pb-3">
                  <span className="bg-white/90 backdrop-blur-sm text-gold text-xs font-body font-medium px-4 py-1.5 rounded-full shadow-soft flex items-center gap-1.5">
                    <MapPin size={12} />
                    Abrir en Google Maps
                  </span>
                </div>

              </div>
            </a>
          </motion.div>

          {/* Right: Form (en celular va entre los datos de contacto y el mapa) */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{
              duration: 0.7,
              delay: 0.15,
            }}
            className="order-2 lg:order-none lg:col-start-2 lg:row-start-1 lg:row-span-2"
          >
            <form
              onSubmit={handleSend}
              className="bg-white rounded-3xl sm:rounded-4xl p-5 sm:p-8 shadow-card border border-line/40 space-y-3 sm:space-y-4"
            >

              <h3 className="font-display text-xl sm:text-2xl text-ink mb-1 sm:mb-2">
                Envíanos un mensaje
              </h3>

              {/* Nombre */}
              <div>
                <label className="sr-only sm:not-sr-only sm:font-body sm:text-xs sm:text-ink-soft/70 sm:uppercase sm:tracking-wider sm:mb-1.5 sm:block">
                  Nombre
                </label>

                <input
                  type="text"
                  value={name}
                  onChange={(e) =>
                    setName(e.target.value)
                  }
                  placeholder="Tu nombre"
                  maxLength={80}
                  autoComplete="name"
                  className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-line/60 bg-bg font-body text-sm focus:outline-none focus:border-gold focus:ring-2 focus:ring-gold/10 transition-all"
                />
              </div>

              {/* Email */}
              <div>
                <label className="sr-only sm:not-sr-only sm:font-body sm:text-xs sm:text-ink-soft/70 sm:uppercase sm:tracking-wider sm:mb-1.5 sm:block">
                  Email
                </label>

                <input
                  type="email"
                  value={email}
                  onChange={(e) =>
                    setEmail(e.target.value)
                  }
                  placeholder="tu@email.com"
                  maxLength={120}
                  autoComplete="email"
                  className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-line/60 bg-bg font-body text-sm focus:outline-none focus:border-gold focus:ring-2 focus:ring-gold/10 transition-all"
                />
              </div>

              {/* Mensaje */}
              <div>
                <label className="sr-only sm:not-sr-only sm:font-body sm:text-xs sm:text-ink-soft/70 sm:uppercase sm:tracking-wider sm:mb-1.5 sm:block">
                  Mensaje
                </label>

                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) =>
                    setMessage(e.target.value)
                  }
                  placeholder="¿En qué te podemos ayudar?"
                  maxLength={1000}
                  className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-line/60 bg-bg font-body text-sm resize-none focus:outline-none focus:border-gold focus:ring-2 focus:ring-gold/10 transition-all"
                />
              </div>

              {/* Botón */}
              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center !py-3 sm:!py-4 disabled:opacity-40"
              >
                {loading
                  ? "Enviando..."
                  : "Enviar Mensaje"}
              </button>

              <p className="font-body text-xs text-center text-ink-soft/50">
                También puedes escribirnos por{" "}

                <a
                  href={whatsappLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#25D366] hover:underline"
                >
                  WhatsApp
                </a>
              </p>

            </form>
          </motion.div>

        </div>
      </div>
    </section>
  );
}