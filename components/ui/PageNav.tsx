import Link from "next/link";
import { ArrowLeft, Home } from "lucide-react";

/**
 * Barra de navegación para páginas internas: flecha para regresar
 * (siempre a una página fija, para no depender del historial del navegador)
 * y acceso directo al inicio.
 */
export default function PageNav({
  backHref = "/",
  backLabel = "Regresar",
}: {
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="section-padding max-w-7xl mx-auto pt-24 sm:pt-28 flex items-center justify-between gap-3">
      <Link
        href={backHref}
        className="group inline-flex items-center gap-2.5 font-body text-sm text-ink-soft hover:text-ink transition-colors"
      >
        <span className="w-10 h-10 rounded-full border border-line bg-white flex items-center justify-center shadow-card group-hover:bg-gold group-hover:border-gold group-hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </span>
        {backLabel}
      </Link>

      <Link
        href="/"
        className="inline-flex items-center gap-2 font-body text-sm text-ink-soft hover:text-ink border border-line rounded-full px-4 py-2 bg-white/60 hover:bg-white transition-colors"
      >
        <Home size={15} />
        Ir al inicio
      </Link>
    </div>
  );
}
