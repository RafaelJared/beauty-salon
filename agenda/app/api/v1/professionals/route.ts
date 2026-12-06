import { NextRequest } from "next/server";
import { verifySigned } from "@/lib/integration";
import { db } from "@/lib/db";
import { json, jsonError, serverError } from "@/lib/http";
import { isSlug } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Profesionales que realizan un servicio (solo nombre de pila: dato público) */
export async function GET(req: NextRequest) {
  const v = await verifySigned(req);
  if ("error" in v) return v.error;
  const slug = req.nextUrl.searchParams.get("service");
  if (!isSlug(slug)) return jsonError("Datos inválidos.", 400);
  try {
    const rows = await db()<{ name: string }[]>`
      SELECT split_part(p.name, ' ', 1) AS name FROM professionals p
      JOIN professional_services ps ON ps.professional_id = p.id
      JOIN services s ON s.id = ps.service_id
      WHERE s.slug = ${slug} AND s.active AND p.active ORDER BY p.name`;
    return json({ professionals: rows.map((r) => r.name) });
  } catch (e) {
    return serverError("v1/professionals", e);
  }
}
