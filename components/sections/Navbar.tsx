"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, CalendarHeart, MapPin } from "lucide-react";

const links = [
  { href: "/servicios",  label: "Servicios" },
  { href: "/#galeria",   label: "Galería"   },
  { href: "/#opiniones", label: "Opiniones" },
  { href: "/#contacto",  label: "Contacto"  },
];

export default function Navbar() {
  const [scrolled,  setScrolled]  = useState(false);
  const [menuOpen,  setMenuOpen]  = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // En /agendar la barra propia de la reserva (volver · pasos · ubicación) reemplaza al menú
  if (pathname?.startsWith("/agendar")) return null;

  return (
    <>
      <motion.header
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0,   opacity: 1  }}
        transition={{ duration: 0.7, ease: [0.25, 0.46, 0.45, 0.94] }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          scrolled
            ? "bar-glass bg-bg/85 backdrop-blur-md shadow-[0_1px_0_var(--color-line)] py-1"
            : "bg-transparent"
        }`}
      >
        <nav className="section-padding flex items-center justify-between h-16 sm:h-20">
          {/* Logo */}
          <Link href="/" className="flex flex-col leading-none group">
            <span className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-wide">
              AURÉ
            </span>
            <span className="eyebrow text-[0.58rem] tracking-[0.3em] -mt-0.5">
              Beauty Lounge
            </span>
          </Link>

          {/* Desktop nav */}
          <ul className="hidden md:flex items-center gap-6">
            {links.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="font-body text-sm transition-colors duration-200 link-underline text-ink-soft hover:text-ink"
                >
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                href="/ubicacion"
                aria-label="Nuestra ubicación"
                title="Nuestra ubicación"
                className="w-11 h-11 rounded-full border border-line bg-white/70 text-gold-deep flex items-center justify-center hover:bg-gold hover:border-gold hover:text-white transition-colors"
              >
                <MapPin size={19} />
              </Link>
            </li>
            <li>
              <a href="/agendar" className="btn-agendar px-6 py-3 text-[0.85rem]">
                <CalendarHeart size={17} />
                Agendar Cita
              </a>
            </li>
          </ul>

          {/* Mobile: CTA siempre visible + burger */}
          <div className="flex md:hidden items-center gap-1.5">
            <Link
              href="/ubicacion"
              aria-label="Nuestra ubicación"
              className="w-9 h-9 rounded-full border border-line bg-white/70 text-gold-deep flex items-center justify-center active:scale-95 transition-transform"
            >
              <MapPin size={17} />
            </Link>
            <a href="/agendar" className="btn-agendar px-4 py-2.5 text-[0.75rem]">
              <CalendarHeart size={14} />
              Agendar Cita
            </a>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="p-2 text-ink"
              aria-label="Menú"
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </nav>
      </motion.header>

      {/* Mobile drawer */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: "100%" }}
            transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="fixed inset-0 z-40 bg-bg flex flex-col items-center justify-center gap-8"
          >
            <button onClick={() => setMenuOpen(false)} className="absolute top-5 right-5 p-2">
              <X size={24} className="text-ink" />
            </button>

            {links.map((l, i) => (
              <motion.a
                key={l.href}
                href={l.href}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                onClick={() => setMenuOpen(false)}
                className="font-display text-3xl font-medium transition-colors text-ink hover:text-gold-deep"
              >
                {l.label}
              </motion.a>
            ))}

            <motion.a
              href="/agendar"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: links.length * 0.08 }}
              onClick={() => setMenuOpen(false)}
              className="btn-agendar mt-4 px-8 py-4 text-base"
            >
              <CalendarHeart size={20} />
              Agendar Cita
            </motion.a>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
