import { NextRequest } from "next/server";
import { forward } from "@/lib/reservas";
import { jsonError } from "@/lib/security/request";

export const dynamic = "force-dynamic";
const SLUG = /^[a-z0-9-]{1,60}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Horarios libres de un día: ?service=slug&date=AAAA-MM-DD */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const service = p.get("service") ?? "", date = p.get("date") ?? "";
  if (!SLUG.test(service) || !DATE.test(date)) return jsonError("Datos inválidos.", 400);
  return forward(req, "GET", `/api/v1/availability?${new URLSearchParams({ service, date })}`);
}
