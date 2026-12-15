"use client";
// Modo ligero automático: <html data-perf="lite"> en equipos lentos, con poca
// memoria o con ahorro de datos. Lo decide primero PERF_SCRIPT (antes de pintar)
// y después PerfGuard, que mide la fluidez real. Los estilos están en globals.css.
import { useSyncExternalStore } from "react";

const EVENT = "aure:perf";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};
export const isLite = () => document.documentElement.dataset.perf === "lite";

export function enableLite() {
  if (isLite()) return;
  document.documentElement.dataset.perf = "lite";
  try { sessionStorage.setItem("aure-perf", "lite"); } catch { /* almacenamiento bloqueado */ }
  window.dispatchEvent(new Event(EVENT));
}

/** null mientras no se sabe (servidor e hidratación); después, true o false */
export const useLite = (): boolean | null => useSyncExternalStore<boolean | null>(subscribe, isLite, () => null);
