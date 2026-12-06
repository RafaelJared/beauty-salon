import { NextRequest } from "next/server";
import { forward } from "@/lib/reservas";
import { jsonError } from "@/lib/security/request";

export const dynamic = "force-dynamic";
const SLUG = /^[a-z0-9-]{1,60}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Días con horarios libres: ?service=slug&from=AAAA-MM-DD&days=N */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const service = p.get("service") ?? "", from = p.get("from") ?? "", days = Number(p.get("days") ?? "31");
  if (!SLUG.test(service) || !DATE.test(from) || !Number.isInteger(days) || days < 1 || days > 62) return jsonError("Datos inválidos.", 400);
  return forward(req, "GET", `/api/v1/availability/dates?${new URLSearchParams({ service, from, days: String(days) })}`);
}
