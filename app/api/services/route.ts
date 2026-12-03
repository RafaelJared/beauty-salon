import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/security/supabaseServer";
import { jsonError, readJson, requireAdmin, securityLog } from "@/lib/security/request";
import { cleanText, optionalText } from "@/lib/security/validate";

export const dynamic = "force-dynamic";

/** Servicios activos (público) */
export async function GET() {
  const supabase = getServiceSupabase();
  if (!supabase) return NextResponse.json({ services: [] });

  try {
    const { data, error } = await supabase
      .from("services")
      .select("id, name, description, price, duration, popular, sort_order")
      .eq("active", true)
      .order("sort_order");
    if (error) throw error;
    return NextResponse.json({ services: data });
  } catch (e) {
    console.error("services GET failed:", e instanceof Error ? e.name : "unknown");
    return jsonError("No se pudieron cargar los servicios", 500);
  }
}

/** Agregar servicio: SOLO administrador */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const body = await readJson(req, 4_000);
  const name = cleanText(body?.name, 80);
  const description = optionalText(body?.description, 500);
  const price = optionalText(body?.price, 40);
  const duration = optionalText(body?.duration, 40);
  const popular = body?.popular === true;
  const sortOrder = Number.isInteger(body?.sort_order) ? Math.min(Math.max(body!.sort_order as number, 0), 9999) : 99;

  if (!name || description === null || price === null || duration === null) {
    return jsonError("Datos inválidos", 400);
  }

  const supabase = getServiceSupabase();
  if (!supabase) return jsonError("Servicio no disponible", 503);

  try {
    const { data, error } = await supabase
      .from("services")
      .insert([{ name, description, price, duration, popular, sort_order: sortOrder, active: true }])
      .select("id, name")
      .single();
    if (error) throw error;

    securityLog("admin_create_service", req, { serviceId: data?.id });
    return NextResponse.json({ service: data }, { status: 201 });
  } catch (e) {
    console.error("services POST failed:", e instanceof Error ? e.name : "unknown");
    return jsonError("No se pudo agregar el servicio", 500);
  }
}
