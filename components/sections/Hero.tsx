"use client";

import { motion, AnimatePresence, useInView } from "framer-motion";
import { ArrowDown, ChevronLeft, ChevronRight, CalendarHeart, Maximize2, X } from "lucide-react";
import { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { useLite } from "@/lib/perf";

// ─── Pon tus videos en public/images/ ───
// label: nombre del servicio que se muestra en la burbuja flotante (opcional)
type HeroVideo = { src: string; label?: string };
const ALL_VIDEOS: HeroVideo[] = [
  { src: "/images/hero-1.mp4" },
   { src: "/images/hero-2.mp4" },
  { src: "/images/alisado-permanente.mp4", label: "Alisado permanente" },
  { src: "/images/ondas.mp4",              label: "Ondas perfectas" },
 
  { src: "/images/hero-3.mp4" },
  { src: "/images/hero-4.mp4" },
];
// Equipos lentos: los mismos videos en versión pequeña (public/images/lite/, mismo nombre).
// Si agregas un video arriba, agrega también su versión en esa carpeta.
const LITE_VIDEOS: HeroVideo[] = ALL_VIDEOS.map((v) => ({ ...v, src: v.src.replace("/images/", "/images/lite/") }));

export default function Hero() {
  const lite = useLite(); // null hasta saber el tipo de equipo: aún no se descarga ningún video
  const VIDEOS = lite ? LITE_VIDEOS : ALL_VIDEOS;
  const [index, setCurrent] = useState(0);
  const current = index % VIDEOS.length;

  const total = VIDEOS.length;
  const next = useCallback(() => setCurrent((c) => (c + 1) % total), [total]);
  const prev = useCallback(() => setCurrent((c) => (c - 1 + total) % total), [total]);

  // Vista maximizada del video (pantalla completa dentro de la página)
  const [expanded, setExpanded] = useState(false);

  // El video solo se reproduce mientras se ve en pantalla
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playing = useInView(frameRef) && !expanded;
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) v.play().catch(() => {}); else v.pause();
  }, [playing]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // evita que la página se desplace detrás
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [expanded, next, prev]);


  return (
    <section className="relative min-h-[88vh] lg:min-h-screen flex items-center overflow-hidden bg-bg">

      {/* Decorative blobs */}
      {/* (degradados en vez de desenfoque: se ven igual y no cargan el equipo) */}
      <div className="absolute top-4 -right-6 w-96 h-96 pointer-events-none" style={{ background: "radial-gradient(closest-side, rgba(216,194,168,.2) 25%, rgba(216,194,168,.1) 60%, transparent)" }} />
      <div className="absolute bottom-4 -left-6 w-[32rem] h-[32rem] pointer-events-none" style={{ background: "radial-gradient(closest-side, rgba(185,155,125,.1) 45%, rgba(185,155,125,.05) 75%, transparent)" }} />

      <div className="relative z-10 section-padding w-full pt-24 pb-12 md:pt-28 lg:pb-20">
        <div className="max-w-7xl mx-auto grid md:grid-cols-2 items-center gap-8 md:gap-8 lg:gap-12">

          {/* ── Izquierda: Texto (primero en móvil para que el CTA esté arriba) ── */}
          <div className="order-1">
            <div
              style={{ animationDelay: "0.1s" }}
              className="hero-in flex items-center gap-2 mb-6"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-pulse-dot rounded-full bg-[#4caf7d]" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#4caf7d]" />
              </span>
              <span className="eyebrow">Salón de Belleza Premium</span>
            </div>

            <h1
              style={{ animationDelay: "0.25s" }}
              className="hero-in heading-hero text-ink mb-4 lg:mb-6"
            >
              Tu ritual,{" "}
              <em>tu</em>
              <br />
              momento.
            </h1>

            <p
              style={{ animationDelay: "0.4s" }}
              className="hero-in font-body text-ink-soft text-base lg:text-lg leading-relaxed mb-6 lg:mb-10 max-w-md"
            >
              Transforma tu imagen en un espacio diseñado para ti. Tintes,
              alisados, cortes y más. Con amor y precisión en cada detalle.
            </p>

            <div
              style={{ animationDelay: "0.55s" }}
              className="hero-in flex flex-col sm:flex-row md:flex-col lg:flex-row gap-3 sm:gap-4 md:max-w-xs lg:max-w-none"
            >
              <Link href="/agendar" className="btn-agendar justify-center px-8 py-4 text-sm">
                <CalendarHeart size={18} />
                Agendar Cita
              </Link>
              <Link href="/servicios" className="btn-outline justify-center">Ver Servicios</Link>
            </div>

            <p
              style={{ animationDelay: "0.65s" }}
              className="hero-in font-body text-xs text-ink-soft/70 mt-4"
            >
              Confirmación por WhatsApp en minutos · Atención confiable y con experiencia
            </p>

            {/* Stats */}
            <div
              style={{ animationDelay: "0.7s" }}
              className="hero-in flex justify-between sm:justify-start gap-4 sm:gap-8 mt-6 sm:mt-14 pt-5 sm:pt-10 border-t border-line"
            >
              {[
                { value: "10,000+", label: "Clientas felices"    },
                { value: "8+",   label: "Años de experiencia" },
                { value: "99.98%", label: "Satisfacción"        },
              ].map((s) => (
                <div key={s.label}>
                  <p className="font-display text-[1.6rem] sm:text-3xl font-semibold text-ink leading-tight">{s.value}</p>
                  <p className="font-body text-[0.7rem] sm:text-xs text-ink-soft mt-0.5 leading-tight">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* ── Derecha: Video vertical ── */}
          <div className="order-2 flex justify-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1, delay: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="relative"
            >
              {/* Marco del video */}
              <div ref={frameRef} className="relative bg-bg-alt w-52 sm:w-64 md:w-60 lg:w-72 h-[380px] sm:h-[480px] md:h-[440px] lg:h-[540px] rounded-[2.5rem] sm:rounded-[3rem] overflow-hidden shadow-strong">
                <AnimatePresence mode="wait">
                  {lite !== null && <motion.div
                    key={VIDEOS[current].src}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.8 }}
                    className="absolute inset-0"
                  >
                    <video
                      ref={videoRef}
                      key={VIDEOS[current].src}
                      src={VIDEOS[current].src}
                      autoPlay={playing}
                      preload={playing ? "auto" : "none"}
                      muted
                      playsInline
                      onEnded={next}
                      className="w-full h-full object-cover"
                    />
                  </motion.div>}
                </AnimatePresence>

                {/* Overlay suave en los bordes */}
                <div className="absolute inset-0 bg-gradient-to-t from-ink/20 via-transparent to-transparent pointer-events-none" />

                {/* Botón para ver el video maximizado */}
                <button
                  onClick={() => setExpanded(true)}
                  aria-label="Ver video en grande"
                  title="Ver en grande"
                  className="absolute top-3 left-3 z-10 w-9 h-9 rounded-full bg-black/35 border border-white/40 flex items-center justify-center text-white hover:bg-black/40 hover:border-white/70 transition-all"
                >
                  <Maximize2 size={15} />
                </button>

                {/* Flechas dentro del video */}
                <button onClick={prev}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-transparent border border-white/40 flex items-center justify-center text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.45))] hover:bg-white/15 hover:border-white/70 transition-all">
                  <ChevronLeft size={16} />
                </button>
                <button onClick={next}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-transparent border border-white/40 flex items-center justify-center text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.45))] hover:bg-white/15 hover:border-white/70 transition-all">
                  <ChevronRight size={16} />
                </button>

                {/* Dots */}
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                  {VIDEOS.map((_, i) => (
                    <button key={i} onClick={() => setCurrent(i)}
                      className={`transition-all duration-300 rounded-full ${
                        i === current ? "w-5 h-1.5 bg-white" : "w-1.5 h-1.5 bg-white/50 hover:bg-white"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Tarjeta flotante — popular */}
              <div
                className="float-up absolute -bottom-6 -left-8 bg-white rounded-2xl p-2.5 sm:p-4 shadow-medium border border-line"
              >
                <p className="eyebrow mb-0.5 sm:mb-1 !text-[0.55rem] sm:!text-[0.72rem]">Más popular</p>
                <p className="font-display text-sm sm:text-lg font-medium text-ink">Tinte + Baño</p>
                <p className="font-body text-xs text-ink-soft">de color</p>
              </div>

              {/* Tarjeta flotante — disponible */}
              <div
                className="float-down absolute -top-6 -right-16 sm:-right-14 bg-ink rounded-2xl px-3 py-2 sm:px-4 sm:py-3 shadow-medium"
              >
                <p className="font-body text-[0.68rem] sm:text-xs text-white/80 leading-tight mb-0.5">Nuevas citas</p>
                <p className="font-display text-base sm:text-lg font-medium text-[#EDE2D3] leading-tight">Disponibles 🌸</p>
              </div>

              {/* Burbuja flotante — servicio del video actual */}
              <AnimatePresence mode="wait">
                {VIDEOS[current].label && (
                  <motion.div
                    key={VIDEOS[current].label}
                    initial={{ opacity: 0, y: 10, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.9 }}
                    transition={{ duration: 0.4 }}
                    className="absolute -bottom-6 -right-8 sm:-bottom-4 sm:-right-6 z-20 max-w-[125px] sm:max-w-none"
                  >
                    <div className="float-up bg-white/95 rounded-2xl px-2.5 py-2 sm:px-4 sm:py-3 shadow-medium border border-line">
                    <p className="eyebrow mb-0.5 !text-[0.55rem] sm:!text-[0.72rem]">Se hizo</p>
                    <p className="font-display text-sm sm:text-lg font-medium text-ink leading-tight sm:whitespace-nowrap">
                      {VIDEOS[current].label} ✨
                    </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Sombra decorativa */}
              <div className="absolute -z-10 top-8 left-8 w-full h-full rounded-[3rem] bg-rose/30" />
            </motion.div>
          </div>

        </div>
      </div>

      {/* ── Video maximizado ── */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="fixed inset-0 z-[2000] bg-black/90 flex items-center justify-center p-4"
            onClick={() => setExpanded(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Video en grande"
          >
            <motion.video
              key={VIDEOS[current].src}
              src={VIDEOS[current].src}
              autoPlay
              muted
              playsInline
              controls
              onEnded={next}
              onClick={(e) => e.stopPropagation()}
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.55, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="max-h-[88vh] max-w-full w-auto rounded-2xl shadow-strong bg-black"
            />

            <button
              onClick={() => setExpanded(false)}
              aria-label="Cerrar video"
              className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 border border-white/30 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
            >
              <X size={22} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); prev(); }}
              aria-label="Video anterior"
              className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 border border-white/30 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); next(); }}
              aria-label="Siguiente video"
              className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 border border-white/30 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
            >
              <ChevronRight size={22} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scroll indicator */}
      <motion.a href="#opiniones"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 hidden lg:flex flex-col items-center gap-2 text-ink-soft/60 hover:text-gold-deep transition-colors z-10"
      >
        <span className="font-body text-[0.65rem] tracking-widest uppercase">Explorar</span>
        <div className="float-arrow">
          <ArrowDown size={16} />
        </div>
      </motion.a>
    </section>
  );
}
