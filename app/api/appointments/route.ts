import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/security/supabaseServer";
import { clientIp, jsonError, readJson, requireAdmin, securityLog } from "@/lib/security/request";
import { rateLimit } from "@/lib/security/rateLimit";
import { cleanFutureDate, cleanPhone, cleanText, cleanTime } from "@/lib/security/validate";

export const dynamic = "force-dynamic";

/** Crear cita (público): validado y con límite de envíos por IP */
export async function POST(req: NextRequest) {
  const limit = rateLimit(`book:${clientIp(req)}`, 5, 10 * 60 * 1000);
  if (!limit.ok) {
    securityLog("booking_rate_limited", req);
    return jsonError("Demasiadas solicitudes. Intenta más tarde.", 429, {
      "Retry-After": String(limit.retryAfterSec),
    });
  }

  const supabase = getServiceSupabase();
  if (!supabase) return jsonError("Servicio no disponible", 503);

  const body = await readJson(req, 2_000);
  const name = cleanText(body?.name, 80);
  const phone = cleanPhone(body?.phone);
  const service = cleanText(body?.service, 80);
  const date = cleanFutureDate(body?.date);
  const time = cleanTime(body?.time);

  if (!name || !phone || !service || !date || !time) {
    return jsonError("Datos inválidos o incompletos", 400);
  }

  try {
    const { data: existing, error: lookupError } = await supabase
      .from("appointments")
      .select("id")
      .eq("date", date)
      .eq("time", time)
      .in("status", ["pending", "confirmed"]);
    if (lookupError) throw lookupError;

    if (existing && existing.length > 0) {
      return jsonError("Ese horario ya está ocupado. Elige otro.", 409);
    }

    const { error } = await supabase
      .from("appointments")
      .insert([{ name, phone, service, date, time, status: "pending" }]);
    if (error) throw error;

    // No se devuelven los datos guardados (no hace falta exponerlos)
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (e) {
    console.error("appointments POST failed:", e instanceof Error ? e.name : "unknown");
    return jsonError("No se pudo registrar la cita", 500);
  }
}

/** Listar citas: SOLO administrador (contiene datos personales) */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const supabase = getServiceSupabase();
  if (!supabase) return NextResponse.json({ appointments: [] });

  const date = req.nextUrl.searchParams.get("date");
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonError("Fecha inválida", 400);
  }

  try {
    let query = supabase
      .from("appointments")
      .select("id, name, phone, service, date, time, status, created_at")
      .order("date", { ascending: true })
      .order("time", { ascending: true })
      .limit(500);
    if (date) query = query.eq("date", date);

    const { data, error } = await query;
    if (error) throw error;

    securityLog("admin_list_appointments", req, { count: data?.length ?? 0 });
    return NextResponse.json({ appointments: data }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("appointments GET failed:", e instanceof Error ? e.name : "unknown");
    return jsonError("No se pudieron cargar las citas", 500);
  }
}
