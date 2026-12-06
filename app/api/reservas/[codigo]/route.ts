import { NextRequest } from "next/server";
import { forward } from "@/lib/reservas";
import { jsonError } from "@/lib/security/request";

export const dynamic = "force-dynamic";

/** Consultar una reserva: código + teléfono (la agenda verifica que coincidan) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const phone = (req.nextUrl.searchParams.get("phone") ?? "").replace(/\D/g, "");
  if (!/^[0-9A-F]{10}$/.test(codigo) || phone.length < 8 || phone.length > 15) return jsonError("Reserva no encontrada.", 404);
  return forward(req, "GET", `/api/v1/bookings/${codigo}?${new URLSearchParams({ phone })}`, undefined, 20);
}
