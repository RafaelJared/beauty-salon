import { NextRequest } from "next/server";
import { actorOf, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { listAppointments, serialize } from "@/lib/appointments";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { fromLocal } from "@/lib/time";
import { email, instant, int, isDate, isUuid, phone, text } from "@/lib/validate";

export const dynamic = "force-dynamic";
const STATUSES = ["pending", "confirmed", "cancelled", "completed", "no_show"];

/** Buscar y filtrar citas */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  const p = req.nextUrl.searchParams;
  const q = p.get("q")?.trim().slice(0, 60) || undefined;
  const service = p.get("service") || undefined, pro = p.get("professional") || undefined, status = p.get("status") || undefined;
  const from = p.get("from"), to = p.get("to");
  if ((service && !isUuid(service)) || (pro && !isUuid(pro)) || (status && !STATUSES.includes(status))
      || (from && !isDate(from)) || (to && !isDate(to))) return jsonError("Filtros inválidos.", 400);
  try {
    const rows = await listAppointments(auth.staff, {
      q, serviceId: service, professionalId: pro, status,
      from: from ? fromLocal(from, "00:00") : undefined,
      to: to ? new Date(fromLocal(to, "00:00").getTime() + 86400_000) : undefined,
      limit: 300,
    });
    return json({ appointments: rows.map(serialize) });
  } catch (e) {
    return serverError("admin/appointments GET", e);
  }
}

/** Crear cita manual (administrador). Pasa por el mismo motor que las reservas web. */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const b = await readJson(req, 4_000);
  const service = b?.service_id, pro = b?.professional_id ?? null;
  const starts = instant(b?.starts_at), name = text(b?.name, 80), tel = phone(b?.phone);
  const duration = b?.duration_minutes === undefined || b?.duration_minutes === null ? null : int(b.duration_minutes, 5, 720);
  const mail = b?.email ? email(b.email) : null;
  const notes = b?.notes ? text(b.notes, 1000) : null;
  if (!isUuid(service) || (pro !== null && !isUuid(pro)) || !starts || !name || !tel
      || (b?.duration_minutes != null && duration === null) || (b?.email && !mail) || (b?.notes && !notes)) {
    return jsonError("Revisa los datos de la cita.", 400);
  }
  try {
    const [a] = await db()<{ id: string }[]>`
      SELECT id FROM book_appointment(${service}, ${starts}, ${name}, ${tel}, ${pro}, ${duration}, NULL,
                                      'admin', ${actorOf(auth.staff)}, ${mail}, ${notes}, TRUE, ${b?.whatsapp_consent === true})`;
    auditLog("appointment_created_manual", req, { user: auth.staff.username, appointment: a.id });
    return json({ id: a.id }, 201);
  } catch (e) {
    return serverError("admin/appointments POST", e);
  }
}
