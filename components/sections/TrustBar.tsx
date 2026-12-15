import { Star, Crown, Sparkle, Gem, BadgeCheck } from "lucide-react";

const items = [
  { icon: Star,       label: "4.9 de calificación"        },
  { icon: Crown,      label: "10,000+ clientas atendidas" },
  { icon: Sparkle,    label: "8 años de experiencia"      },
  { icon: Gem,        label: "Productos profesionales"    },
  { icon: BadgeCheck, label: "Especialistas certificadas" },
];

function Item({ icon: Icon, label }: (typeof items)[number]) {
  return (
    <div className="flex items-center gap-2 md:gap-2.5 font-body whitespace-nowrap">
      <Icon className="text-gold shrink-0 w-3.5 h-3.5 md:w-[17px] md:h-[17px]" />
      {label}
    </div>
  );
}

export default function TrustBar() {
  return (
    <section className="bg-ink text-[#FAF7F2]">
      {/* Móvil: una sola línea delgada que se desliza sola */}
      <div className="trust-mask md:hidden overflow-hidden py-2.5 text-[0.72rem] [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
        <div className="trust-marquee flex w-max gap-7 pr-7">
          {[...items, ...items].map((it, i) => (
            <Item key={`${it.label}-${i}`} {...it} />
          ))}
        </div>
      </div>

      {/* Tablet / escritorio: fila fija */}
      <div className="hidden md:flex section-padding max-w-7xl mx-auto py-5 flex-wrap justify-between items-center gap-5 text-[0.86rem]">
        {items.map((it) => (
          <Item key={it.label} {...it} />
        ))}
      </div>
    </section>
  );
}
