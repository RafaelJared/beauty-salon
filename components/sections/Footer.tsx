import { Instagram, MessageCircle, Facebook, Heart, CalendarHeart } from "lucide-react";
import { whatsappLink } from "@/lib/whatsapp";

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" className={className}>
      <path d="M16.6 5.82a4.28 4.28 0 0 1-1.05-2.82h-3.1v12.3a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1-2.59-2.59 2.59 2.59 0 0 1 3.4-2.46V9.6a5.7 5.7 0 0 0-.8-.06A5.69 5.69 0 0 0 4.2 15.2a5.69 5.69 0 0 0 5.69 5.69 5.69 5.69 0 0 0 5.69-5.69V9.01a7.35 7.35 0 0 0 4.28 1.37V7.28a4.28 4.28 0 0 1-3.26-1.46z" />
    </svg>
  );
}

const YEAR      = new Date().getFullYear();

const links = [
  { href: "/servicios",  label: "Servicios"    },
  { href: "/#galeria",   label: "Galería"      },
  { href: "/#opiniones", label: "Opiniones"    },
  { href: "/agendar",    label: "Agendar Cita" },
  { href: "/#contacto",  label: "Contacto"     },

];

export default function Footer() {
  return (
    <footer className="bg-[#3B322B] text-white/70">
      <div className="section-padding max-w-7xl mx-auto pt-9 pb-28 sm:py-20">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-10 mb-6 sm:mb-10">

          {/* Brand */}
          <div>
            <h3 className="font-display text-2xl font-semibold text-white mb-0.5 sm:mb-1">AURÉ</h3>
            <p className="eyebrow text-gold/70 mb-2 sm:mb-4">Beauty Lounge</p>
            <p className="font-body text-xs sm:text-sm leading-relaxed text-white/50">
              Tu espacio de belleza y bienestar. Cada detalle, cuidado con amor.
            </p>
          </div>

          {/* Links */}
          <div>
            <p className="hidden sm:block eyebrow text-white/50 mb-4">Navegación</p>
            {/* Celular: enlaces en una línea que se acomoda sola */}
            <ul className="flex flex-wrap gap-x-5 gap-y-2 sm:block sm:space-y-2">
              {links.map((l) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    className="font-body text-sm text-white/50 hover:text-white transition-colors link-underline"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Social */}
          <div>
            <p className="hidden sm:block eyebrow text-white/50 mb-4">Síguenos</p>
            {/* Celular: redes y botón en la misma fila */}
            <div className="flex flex-wrap items-center gap-3 sm:block">
            <div className="flex gap-2 sm:gap-3 sm:mb-6">
              <a
                href="https://www.instagram.com/aure_beautylounge/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/15 flex items-center justify-center hover:bg-gold hover:border-gold transition-colors"
              >
                <Instagram size={16} className="text-white/70" />
              </a>
              <a
                href={whatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/15 flex items-center justify-center hover:bg-[#25D366] hover:border-[#25D366] transition-colors"
              >
                <MessageCircle size={16} className="text-[#25D366]" />
              </a>
              <a
                href="https://www.facebook.com/AureBeautyLounge"
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/15 flex items-center justify-center hover:bg-[#1877F2] hover:border-[#1877F2] transition-colors"
              >
                <Facebook size={16} className="text-white/70" />
              </a>
              <a
                href="https://www.tiktok.com/@aure_beautylounge"
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/15 flex items-center justify-center hover:bg-white hover:border-white hover:text-black transition-colors"
              >
                <TikTokIcon className="text-white/70" />
              </a>
            </div>
            <a
              href="/agendar"
              className="btn-agendar py-2.5 px-4 text-xs sm:py-3 sm:px-6 sm:text-sm"
            >
              <CalendarHeart size={15} />
              Agendar Cita
            </a>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 pt-4 sm:pt-6 flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-3 text-center">
          <p className="font-body text-xs text-white/30">
            © {YEAR} AURÉ Beauty Lounge. Todos los derechos reservados.
          </p>
          <p className="font-body text-xs text-white/30 flex items-center gap-1">
            Hecho con <Heart size={10} className="text-rose fill-rose" /> para bellas mujeres
          </p>
        </div>
      </div>
    </footer>
  );
}
