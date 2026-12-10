import { NextRequest } from "next/server";
import { actorOf, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { canAccessAppointment, listAppointments, serialize } from "@/lib/appointments";
import { findConflicts } from "@/lib/requests";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { instant, int, isUuid, text } from "@/lib/validate";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Detalle: cita + historial de cambios + avisos */
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Cita no encontrada.", 404);
  try {
    if (!(await canAccessAppointment(auth.staff, id))) return jsonError("Cita no encontrada.", 404);
    const sql = db();
    const [row] = await listAppointments(auth.staff, { id, limit: 1 });
    if (!row) return jsonError("Cita no encontrada.", 404);
    const [history, notifications] = await Promise.all([
      sql`SELECT actor, action, details, created_at FROM appointment_history WHERE appointment_id = ${id} ORDER BY id`,
      sql`SELECT kind, status, scheduled_for, sent_at, attempts, last_error FROM notifications WHERE appointment_id = ${id} ORDER BY scheduled_for, created_at`,
    ]);
    return json({ appointment: serialize(row), history, notifications });
  } catch (e) {
    return serverError("admin/appointments/[id] GET", e);
  }
}

/**
 * Acciones:
 *  { action: "confirm", force? } · { action: "reject", reason? }               (solicitudes pendientes; admin o el profesional asignado)
 *  { action: "reschedule", starts_at?, duration_minutes?, professional_id? }   (administrador)
 *  { action: "cancel", reason?, notify? }                                       (administrador)
 *  { action: "status", status: "confirmed" | "completed" | "no_show" }         (admin o el profesional asignado)
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Cita no encontrada.", 404);
  const b = await readJson(req, 2_000);
  const action = b?.action;
  const staff = auth.staff, actor = actorOf(staff), sql = db();

  try {
    if (!(await canAccessAppointment(staff, id))) return jsonError("Cita no encontrada.", 404);

    if (action === "confirm") {
      const r = await sql.begin(async (tx) => {
        const [cur] = await tx<{ status: string }[]>`SELECT status FROM appointments WHERE id = ${id} FOR UPDATE`;
        if (cur?.status !== "pending") return { gone: true as const };
        const conflicts = await findConflicts(tx, staff, id);
        if (conflicts.length && b?.force !== true) return { conflicts };
        await tx`SELECT set_appointment_status(${id}, 'confirmed', ${actor})`;
        await tx`SELECT schedule_notifications(${id}, 'created')`;
        return { ok: true as const, conflicts: conflicts.length };
      });
      if ("gone" in r) return jsonError("Esta solicitud ya fue atendida.", 409);
      if (!("ok" in r)) return json({ error: "La hora choca con otra cita.", code: "CONFLICT", conflicts: r.conflicts }, 409);
      auditLog("appointment_confirmed", req, { user: staff.username, appointment: id, conflicts: r.conflicts });
      return json({ ok: true });
    }

    if (action === "reject") {
      const reason = b?.reason ? text(b.reason, 300) : null;
      if (b?.reason && !reason) return jsonError("Motivo inválido.", 400);
      const ok = await sql.begin(async (tx) => {
        const [cur] = await tx<{ status: string }[]>`SELECT status FROM appointments WHERE id = ${id} FOR UPDATE`;
        if (cur?.status !== "pending") return false;
        await tx`SELECT cancel_appointment(${id}, ${reason ?? "Solicitud rechazada"}, ${actor}, TRUE)`;
        return true;
      });
      if (!ok) return jsonError("Esta solicitud ya fue atendida.", 409);
      auditLog("appointment_rejected", req, { user: staff.username, appointment: id });
      return json({ ok: true });
    }

    if (action === "status") {
      const status = b?.status;
      const allowed = staff.role === "admin" ? ["confirmed", "completed", "no_show"] : ["completed", "no_show"];
      if (typeof status !== "string" || !allowed.includes(status)) return jsonError("Estado no permitido.", 400);
      if (status === "confirmed") {
        const [cur] = await sql<{ status: string }[]>`SELECT status FROM appointments WHERE id = ${id}`;
        if (cur?.status === "pending") return jsonError("Usa «Confirmar» en la solicitud.", 400);
      }
      const [a] = await sql`SELECT id, status FROM set_appointment_status(${id}, ${status}, ${actor})`;
      auditLog("appointment_status", req, { user: staff.username, appointment: id, status });
      return json({ appointment: a });
    }

    if (staff.role !== "admin") return jsonError("No tienes permiso para esta acción.", 403);

    if (action === "reschedule") {
      const [cur] = await sql<{ starts_at: Date | null }[]>`SELECT starts_at FROM appointments WHERE id = ${id}`;
      const starts = b?.starts_at === undefined ? cur?.starts_at ?? null : instant(b.starts_at);
      const duration = b?.duration_minutes === undefined || b?.duration_minutes === null ? null : int(b.duration_minutes, 5, 720);
      const pro = b?.professional_id ?? null;
      if (!starts || (b?.duration_minutes != null && duration === null) || (pro !== null && !isUuid(pro))) {
        return jsonError("Datos inválidos.", 400);
      }
      const [a] = await sql`SELECT id, starts_at, ends_at, duration_minutes, professional_id
                            FROM reschedule_appointment(${id}, ${starts}, ${duration}, ${pro}, ${actor})`;
      auditLog("appointment_rescheduled", req, { user: staff.username, appointment: id });
      return json({ appointment: a });
    }

    if (action === "cancel") {
      const reason = b?.reason ? text(b.reason, 300) : null;
      if (b?.reason && !reason) return jsonError("Motivo inválido.", 400);
      const [a] = await sql`SELECT id, status FROM cancel_appointment(${id}, ${reason}, ${actor}, ${b?.notify !== false})`;
      auditLog("appointment_cancelled", req, { user: staff.username, appointment: id });
      return json({ appointment: a });
    }

    return jsonError("Acción inválida.", 400);
  } catch (e) {
    return serverError("admin/appointments/[id] PATCH", e);
  }
}
