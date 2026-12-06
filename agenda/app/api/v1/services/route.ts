import { NextRequest } from "next/server";
import { verifySigned } from "@/lib/integration";
import { publicServices } from "@/lib/catalog";
import { json, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Catálogo público: servicios activos y si se pueden reservar en línea */
export async function GET(req: NextRequest) {
  const v = await verifySigned(req);
  if ("error" in v) return v.error;
  try {
    return json({ services: await publicServices() });
  } catch (e) {
    return serverError("v1/services", e);
  }
}
