import type { Metadata } from "next";
import Services from "@/components/sections/Services";
import PageNav from "@/components/ui/PageNav";

export const metadata: Metadata = {
  title: "Servicios",
  description:
    "Tintes, alisados, diseño de color, rituales SOS, cortes, ondas y uñas. Conoce precios y agenda tu cita.",
};

export default function ServiciosPage() {
  return (
    <>
      <PageNav backHref="/" />
      <div className="-mt-6 lg:-mt-16">
        <Services />
      </div>
    </>
  );
}
