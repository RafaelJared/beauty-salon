"use client";

import { motion, AnimatePresence, useInView } from "framer-motion";
import { Star, Quote, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useEffect, useCallback, useRef } from "react";

const GOOGLE_REVIEWS_URL =
  "https://www.google.com/maps/place/AUR%C3%89+Beauty+Lounge/@13.6967777,-89.2858204,14z/data=!4m10!1m2!2m1!1sAUR%C3%89+Beauty+Lounge+San+Salvador!3m6!1s0x8f63310cf2187955:0xa1f4ffa6681c99ad!8m2!3d13.6967777!4d-89.2497715!15sCiBBVVLDiSBCZWF1dHkgTG91bmdlIFNhbiBTYWx2YWRvcloiIiBhdXLDqSBiZWF1dHkgbG91bmdlIHNhbiBzYWx2YWRvcpIBDGJlYXV0eV9zYWxvbpoBRENpOURRVWxSUVVOdlpFTm9kSGxqUmpsdlQyNXNVMDFIT1d0U1YzQjJVMVU1VkZkSFduVk5SVGxRVkVkMFZsWnJSUkFC4AEA-gEECAAQSg!16s%2Fg%2F11hgk3__gv?entry=ttu&g_ep=EgoyMDI2MDgwNS4xIKXMDSoASAFQAw%3D%3D";

const reviews = [
  {
    id: 1,
    name: "Alex Rivera",
    service: "Pedicura",
    rating: 5,
    text: "Excelente servicio, el personal muy atento y amable estoy muy satisfecho!! Visítenlo!!!",
    avatar: "A",
    date: "hace 3 semanas",
  },
  {
    id: 2,
    name: "Melida L.",
    service: "Alisado Permanente",
    rating: 5,
    text: "Excelente servicio, un personal bien profesional y atento!. Instalaciones limpias y estoy encantada con el trabajo que me realizaron, definitivamente los vuelvo a visitar.",
    avatar: "M",
    date: "hace 3 días",
  },
  {
    id: 3,
    name: "Sofía L.",
    service: "Esmaltado de uñas",
    rating: 5,
    text: "Vine por primera vez y quedé enamorada del lugar. Muy limpio, el ambiente es precioso y el nail art que me hicieron fue exactamente lo que pedí.",
    avatar: "S",
    date: "hace 3 semanas",
  },
  {
    id: 4,
    name: "Rocio Gallardo",
    service: "Esmaltado de Uñas",
    rating: 5,
    text: "Me encantó el servicio, las uñas quedaron perfectas 😍✨ súper prolijas, brillantes y justo como las quería, 100% recomendado 💖💅",
    avatar: "R",
    date: "hace 8 meses",
  },
  {
    id: 5,
    name: "Andrea P.",
    service: "Corte de Cabello",
    rating: 5,
    text: "La estilista entendió perfectamente lo que quería. Corte preciso, explicó todo el proceso y quedé feliz con el resultado.",
    avatar: "A",
    date: "hace 2 meses",
  },
  {
    id: 6,
    name: "Valeria M.",
    service: "Tinte de Cabello",
    rating: 5,
    text: "Quedé fascinada con el color de mi cabello. Me asesoraron para elegir el tono ideal y el resultado superó mis expectativas. Mi cabello quedó brillante, suave y con un acabado muy natural.",
    avatar: "V",
    date: "hace 1 día",
  },
  {
    id: 7,
    name: "Daniela C.",
    service: "Diseño de Color",
    rating: 5,
    text: "El diseño de color quedó espectacular. Hicieron un degradado hermoso y cuidaron mucho la salud de mi cabello durante todo el proceso. Sin duda volveré y lo recomiendo al 100%.",
    avatar: "D",
    date: "hace 2 semanas",
  },
];

// Servicios destacados como "Popular" (deben coincidir con los de Services.tsx)
const POPULAR_SERVICES = ["Tinte de Cabello", "Alisado Permanente", "Diseño de Color"];

const isPopularService = (service: string) =>
  POPULAR_SERVICES.some((s) => s.toLowerCase() === service.trim().toLowerCase());

const INTERVAL = 6000;

function StarRating({ rating, size = 13 }: { rating: number; size?: number }) {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} size={size} className={i < rating ? "fill-gold text-gold" : "text-line"} />
      ))}
    </div>
  );
}

const slide = {
  enter: (dir: number) => ({ x: dir > 0 ? "60%" : "-60%", opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? "-60%" : "60%", opacity: 0 }),
};

/**
 * Carrusel de opiniones: una tarjeta horizontal a la vez que se desliza
 * de derecha a izquierda. Se pausa al pasar el mouse / tocar.
 */
export default function Reviews() {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const visible = useInView(rootRef); // fuera de pantalla no avanza

  const go = useCallback((dir: number) => {
    setDirection(dir);
    setIndex((prev) => (prev + dir + reviews.length) % reviews.length);
  }, []);

  useEffect(() => {
    if (paused || !visible) return;
    const t = setInterval(() => go(1), INTERVAL);
    return () => clearInterval(t);
  }, [paused, visible, go]);

  const review = reviews[index];

  return (
    <div ref={rootRef} className="w-full">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <span className="eyebrow !text-[#D8C2A8] block mb-2">Lo que dicen ellas</span>
          <h3 className="font-display text-white text-3xl sm:text-4xl font-medium leading-none">
            Opiniones
          </h3>
        </div>
        <a
          href={GOOGLE_REVIEWS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 group"
        >
          <StarRating rating={5} size={15} />
          <span className="font-display text-2xl text-white">4.9</span>
          <span className="font-body text-xs text-[#EDE2D3]/85 underline decoration-gold/40 underline-offset-2 group-hover:text-[#D8C2A8] transition-colors">
            +29 reseñas en Google
          </span>
        </a>
      </div>

      {/* Tarjeta horizontal (las tarjetas se apilan en la misma celda para que no salte la altura) */}
      <div
        className="grid overflow-hidden rounded-3xl"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
      >
        <AnimatePresence initial={false} custom={direction}>
          <motion.article
            key={review.id}
            custom={direction}
            variants={slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.55, ease: [0.25, 0.46, 0.45, 0.94] }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.4}
            onDragEnd={(_, info) => {
              if (info.offset.x < -60) go(1);
              else if (info.offset.x > 60) go(-1);
            }}
            className="[grid-area:1/1] bg-white rounded-3xl p-5 sm:p-7 shadow-strong relative overflow-hidden flex flex-col sm:flex-row gap-4 sm:gap-6 cursor-grab active:cursor-grabbing select-none"
          >
            <Quote className="absolute top-4 right-4 text-rose/50 w-10 h-10" />

            {/* Columna izquierda: autora */}
            <div className="flex sm:flex-col items-center sm:items-start gap-3 sm:w-36 shrink-0 sm:pr-6 sm:border-r border-line/60">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-br from-gold to-rose flex items-center justify-center shrink-0">
                <span className="font-display text-xl sm:text-2xl font-medium text-white">{review.avatar}</span>
              </div>
              <div className="min-w-0">
                <p className="font-body font-semibold text-ink text-sm">{review.name}</p>
                <p className="font-body text-xs text-ink-soft/70">{review.date}</p>
              </div>
            </div>

            {/* Columna derecha: opinión */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="flex items-center gap-2 flex-wrap mb-2.5 pr-10">
                <StarRating rating={review.rating} />
                <span className="font-body text-xs text-ink-soft">· {review.service}</span>
                {isPopularService(review.service) && (
                  <span className="bg-gold-deep text-white text-[0.55rem] font-body font-medium tracking-widest uppercase px-2 py-0.5 rounded-full leading-none">
                    Popular
                  </span>
                )}
              </div>
              <p className="font-display italic text-lg sm:text-xl text-ink leading-snug">
                “{review.text}”
              </p>
            </div>
          </motion.article>
        </AnimatePresence>
      </div>

      {/* Controles */}
      <div className="flex items-center justify-between mt-5">
        <div className="flex gap-1.5">
          {reviews.map((r, i) => (
            <button
              key={r.id}
              aria-label={`Ver opinión ${i + 1}`}
              onClick={() => { setDirection(i > index ? 1 : -1); setIndex(i); }}
              className={`transition-all duration-500 rounded-full ${
                i === index ? "w-6 h-2 bg-gold" : "w-2 h-2 bg-white/25 hover:bg-white/50"
              }`}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <button
            aria-label="Opinión anterior"
            onClick={() => go(-1)}
            className="w-10 h-10 rounded-full border border-white/20 text-white/80 flex items-center justify-center hover:bg-gold hover:border-gold hover:text-white transition-colors"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            aria-label="Siguiente opinión"
            onClick={() => go(1)}
            className="w-10 h-10 rounded-full border border-white/20 text-white/80 flex items-center justify-center hover:bg-gold hover:border-gold hover:text-white transition-colors"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
