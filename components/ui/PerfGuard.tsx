"use client";
import { useEffect } from "react";
import { enableLite, isLite } from "@/lib/perf";

const MIN_FPS = 45;
const WINDOW_MS = 2000;

/**
 * Mide los cuadros por segundo reales: una vez tras la carga y durante los primeros
 * desplazamientos. Con dos mediciones lentas activa el modo ligero. No dibuja nada.
 */
export default function PerfGuard() {
  useEffect(() => {
    if (isLite()) return;
    let raf = 0, slow = 0, samples = 0, measuring = false;

    const measure = () => {
      if (measuring || samples >= 6 || document.hidden) return;
      measuring = true;
      let start = 0, last = 0, frames = 0;
      const tick = (t: number) => {
        // Pestaña en segundo plano o pausa larga: la medición no es válida
        if (document.hidden || (last && t - last > 700)) { measuring = false; return; }
        if (!start) start = t; else frames++;
        last = t;
        if (t - start < WINDOW_MS) { raf = requestAnimationFrame(tick); return; }
        measuring = false;
        samples++;
        if ((frames * 1000) / (t - start) < MIN_FPS && ++slow >= 2) { stop(); enableLite(); }
        else if (samples >= 6) stop();
      };
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener("scroll", measure);
    };
    // Se espera a que termine la carga inicial, que siempre es más lenta
    const timer = setTimeout(() => {
      measure();
      window.addEventListener("scroll", measure, { passive: true });
    }, 3000);
    return stop;
  }, []);
  return null;
}
