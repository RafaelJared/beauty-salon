import { NextRequest } from "next/server";
import { verifySigned } from "@/lib/integration";
import { db } from "@/lib/db";
import { json, jsonError, serverError } from "@/lib/http";
import { normalizePhone } from "@/lib/validate";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Consultar una reserva: exige el código Y el teléfono con que se hizo.
 * Sin ambos datos no se revela nada (evita consultar citas ajenas).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const v = await verifySigned(req);
  if ("error" in v) return v.error;
  const { code } = await params;
  const tel = normalizePhone(req.nextUrl.searchParams.get("phone") ?? "");
  if (!/^[0-9A-F]{10}$/.test(code) || !tel) return jsonError("Reserva no encontrada.", 404);
  try {
    if (!(await allow(`lookup:${v.ok.client}`, 10, 600))) return jsonError("Demasiadas consultas. Espera un momento.", 429);
    const [a] = await db()<{ status: string; service: string; starts_at: Date; ends_at: Date; duration_minutes: number; price_snapshot: string | null }[]>`
      SELECT a.status, a.service, a.starts_at, a.ends_at, a.duration_minutes, a.price_snapshot
      FROM appointments a JOIN customers c ON c.id = a.customer_id
      WHERE a.booking_code = ${code} AND c.phone_normalized = ${tel}`;
    if (!a) return jsonError("Reserva no encontrada.", 404);
    return json({ booking: { code, status: a.status, service: a.service, price: a.price_snapshot,
      starts_at: a.starts_at.toISOString(), ends_at: a.ends_at.toISOString(), duration_minutes: a.duration_minutes } });
  } catch (e) {
    return serverError("v1/bookings/[code]", e);
  }
}
