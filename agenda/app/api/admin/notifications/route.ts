import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { json, jsonError, serverError } from "@/lib/http";
import { whatsappStatus } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
const STATUSES = ["pending", "sending", "sent", "failed", "cancelled"];

/** Registro de avisos y estado de la integración con WhatsApp */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const status = req.nextUrl.searchParams.get("status");
  if (status && !STATUSES.includes(status)) return jsonError("Estado inválido.", 400);
  try {
    const sql = db();
    const notifications = await sql`
      SELECT n.id, n.kind, n.status, n.recipient, n.scheduled_for, n.sent_at, n.attempts, n.last_error, n.provider_message_id,
             a.name AS customer_name, a.service, a.starts_at, a.id AS appointment_id
      FROM notifications n JOIN appointments a ON a.id = n.appointment_id
      ${status ? sql`WHERE n.status = ${status}` : sql``}
      ORDER BY n.scheduled_for DESC LIMIT 300`;
    const counts = await sql`SELECT status, COUNT(*)::int AS n FROM notifications GROUP BY status`;
    return json({ whatsapp: whatsappStatus(), counts, notifications });
  } catch (e) {
    return serverError("admin/notifications", e);
  }
}
