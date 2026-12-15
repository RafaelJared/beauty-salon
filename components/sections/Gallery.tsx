"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import { Instagram, ExternalLink, RefreshCw } from "lucide-react";
import { safeHttpsUrl } from "@/lib/security/validate";

const BEHOLD_URL = "https://feeds.behold.so/0lTclGfHHy2VoS0DYerg";

interface IgPost {
  id:           string;
  media_url:    string;
  permalink:    string;
  caption?:     string;
  media_type:   string;
  thumbnail_url?: string;
}

const FALLBACK: IgPost[] = Array.from({ length: 3 }, (_, i) => ({
  id:         `placeholder-${i}`,
  media_url:  "",
  permalink:  "#",
  caption:    "Trabajo del salón",
  media_type: "IMAGE",
}));

const IG_HANDLE = "@aure_beautylounge";
const IG_PROFILE = "https://www.instagram.com/aure_beautylounge/";
const MEDIA_HOSTS = ["cdninstagram.com", "fbcdn.net", "behold.pictures"];

export default function Gallery() {
  const [posts, setPosts]     = useState<IgPost[]>(FALLBACK);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(false);

  useEffect(() => {
    fetch(BEHOLD_URL)
      .then((r) => r.json())
      .then((data) => {
        const raw = data?.posts ?? [];
        if (raw.length) {
          // El feed es externo: solo se aceptan enlaces https a Instagram
          // e imágenes https de sus CDNs (evita enlaces javascript: o a otros sitios)
          const mapped: IgPost[] = raw.slice(0, 3).map((p: any, i: number) => ({
            id:           String(p.id ?? i),
            media_url:    safeHttpsUrl(p.sizes?.large?.mediaUrl, MEDIA_HOSTS) // tamaño justo para la tarjeta
              ?? safeHttpsUrl(p.mediaType === "VIDEO" ? p.thumbnailUrl : p.mediaUrl, MEDIA_HOSTS) ?? "",
            permalink:    safeHttpsUrl(p.permalink, ["instagram.com"]) ?? IG_PROFILE,
            caption:      typeof p.prunedCaption === "string" ? p.prunedCaption.slice(0, 300) : "",
            media_type:   p.mediaType === "VIDEO" ? "VIDEO" : "IMAGE",
            thumbnail_url: safeHttpsUrl(p.thumbnailUrl, MEDIA_HOSTS) ?? undefined,
          }));
          setPosts(mapped);
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  const gradients = [
    "from-rose/25 to-rose/20",
    "from-rose/20 to-bg-alt",
    "from-bg-alt to-line",
    "from-line to-rose/25",
    "from-rose/25 to-bg-alt",
    "from-rose/20 to-line",
    "from-bg-alt to-rose/25",
    "from-line to-rose/20",
    "from-rose/25 to-line",
  ];

  return (
    <section id="galeria" className="py-16 lg:py-32 bg-bg">
      <div className="section-padding max-w-7xl mx-auto">

        {/* Header */}
        <div className="text-center mb-10 lg:mb-14">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex items-center justify-center gap-2 mb-4"
          >
            <div className="w-8 h-px bg-gold" />
            <span className="eyebrow">Nuestro trabajo</span>
            <div className="w-8 h-px bg-gold" />
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="heading-section text-ink"
          >
            Galería
          </motion.h2>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="flex items-center justify-center gap-2 mt-4"
          >
            <Instagram size={16} className="text-gold" />
            <a
              href={`https://instagram.com/${IG_HANDLE.replace("@", "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-body text-sm text-ink-soft hover:text-gold transition-colors link-underline"
            >
              {IG_HANDLE}
            </a>
          </motion.div>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center gap-3 py-10 text-ink-soft">
            <RefreshCw size={18} className="animate-spin text-gold" />
            <span className="font-body text-sm">Cargando galería...</span>
          </div>
        )}

        {/* Grid */}
        {!loading && (
          // Móvil: tarjetas deslizables horizontalmente · Escritorio: 3 tarjetas en fila
          <div className="-mx-5 px-5 sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-3 gap-4 sm:gap-6 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-4 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {posts.map((post, i) => (
              <motion.a
                key={post.id}
                href={post.permalink}
                target="_blank"
                rel="noopener noreferrer"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.55, delay: i * 0.1 }}
                className="group snap-center shrink-0 w-[78%] sm:w-auto bg-white rounded-3xl p-3 shadow-card border border-line/50 hover:shadow-strong hover:-translate-y-1 transition-all duration-300 flex flex-col"
              >
                <div className="relative aspect-[4/5] rounded-2xl overflow-hidden img-zoom">
                  {post.media_url ? (
                    <Image
                      src={post.media_url}
                      alt={post.caption || "Foto del salón"}
                      fill
                      className="object-cover"
                      sizes="(max-width: 640px) 80vw, 33vw"
                    />
                  ) : (
                    <div className={`w-full h-full bg-gradient-to-br ${gradients[i % gradients.length]} flex items-center justify-center`}>
                      <span className="font-display text-gold/50 italic text-sm">{i + 1}</span>
                    </div>
                  )}
                  {post.media_type === "VIDEO" && (
                    <span className="absolute top-3 left-3 bg-ink/70 text-white text-[0.6rem] font-body font-medium tracking-widest uppercase px-2.5 py-1 rounded-full">
                      Video
                    </span>
                  )}
                </div>

                <div className="flex items-start gap-3 px-2 pt-4 pb-2">
                  <p className="flex-1 min-w-0 font-body text-sm text-ink-soft leading-snug line-clamp-2">
                    {post.caption || "Trabajo del salón"}
                  </p>
                  <span className="shrink-0 w-8 h-8 rounded-full border border-line flex items-center justify-center text-gold-deep group-hover:bg-gold group-hover:border-gold group-hover:text-white transition-colors">
                    <ExternalLink size={14} />
                  </span>
                </div>
              </motion.a>
            ))}
          </div>
        )}

        {error && (
          <p className="text-center font-body text-sm text-ink-soft/60 mt-6">
            Las imágenes no están disponibles en este momento.
          </p>
        )}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4"
        >
          <a
            href={`https://instagram.com/${IG_HANDLE.replace("@", "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-outline inline-flex items-center justify-center gap-2 w-full sm:w-auto"
          >
            <Instagram size={16} />
            Ver más en Instagram
          </a>
        </motion.div>
      </div>
    </section>
  );
}
