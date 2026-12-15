import type { Metadata } from "next";
import Booking from "@/components/sections/Booking";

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
      {/* key: reinicia el formulario si cambia el servicio en la URL */}
      <Booking key={initialService ?? "none"} initialService={initialService} />
    </>
  );
}
