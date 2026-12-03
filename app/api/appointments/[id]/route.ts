import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/security/supabaseServer";
import { jsonError, readJson, requireAdmin, securityLog } from "@/lib/security/request";
import { isStatus, isUuid } from "@/lib/security/validate";

export const dynamic = "force-dynamic";

/** Cambiar el estado de una cita: SOLO administrador */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  if (!isUuid(id)) return jsonError("Cita no encontrada", 404);

  const body = await readJson(req, 500);
  const status = body?.status;
  if (!isStatus(status) || status === "pending") {
    return jsonError("Estado inválido", 400);
  }

  const supabase = getServiceSupabase();
  if (!supabase) return jsonError("Servicio no disponible", 503);

  try {
    const { data, error } = await supabase
      .from("appointments")
      .update({ status })
      .eq("id", id)
      .select("id, status")
      .maybeSingle();
    if (error) throw error;
    if (!data) return jsonError("Cita no encontrada", 404);

    securityLog("admin_update_appointment", req, { appointmentId: id, status });
    return NextResponse.json({ appointment: data });
  } catch (e) {
    console.error("appointments PATCH failed:", e instanceof Error ? e.name : "unknown");
    return jsonError("No se pudo actualizar la cita", 500);
  }
}
