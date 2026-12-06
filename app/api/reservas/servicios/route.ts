import { NextRequest } from "next/server";
import { forward } from "@/lib/reservas";

export const dynamic = "force-dynamic";

/** Servicios del catálogo según la agenda (y si se pueden reservar en línea) */
export async function GET(req: NextRequest) {
  return forward(req, "GET", "/api/v1/services");
}
