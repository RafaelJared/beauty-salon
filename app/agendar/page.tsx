import type { Metadata } from "next";
import Booking from "@/components/sections/Booking";
import PageNav from "@/components/ui/PageNav";

export const metadata: Metadata = {
  title: "Agendar cita",
  description: "Elige tu servicio, fecha y hora, y confirma tu cita por WhatsApp.",
};

export default async function AgendarPage({
  searchParams,
}: {
  searchParams: Promise<{ servicio?: string | string[] }>;
}) {
  const { servicio } = await searchParams;
  const initialService = Array.isArray(servicio) ? servicio[0] : servicio;

  return (
    <>
      <PageNav backHref="/servicios" backLabel="Volver a servicios" />
      {/* key: reinicia el formulario si cambia el servicio en la URL */}
      <div className="-mt-12 sm:-mt-16">
        <Booking key={initialService ?? "none"} initialService={initialService} />
      </div>
    </>
  );
}
