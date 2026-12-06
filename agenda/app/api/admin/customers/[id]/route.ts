import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { listAppointments, serialize } from "@/lib/appointments";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { email, isUuid, text } from "@/lib/validate";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Ficha del cliente con su historial de citas */
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Cliente no encontrado.", 404);
  try {
    const [customer] = await db()`
      SELECT id, name, phone, phone_normalized, email, notify_whatsapp, whatsapp_consent_at, status, notes, created_at
      FROM customers WHERE id = ${id}`;
    if (!customer) return jsonError("Cliente no encontrado.", 404);
    const appointments = (await listAppointments(auth.staff, { customerId: id, limit: 500 })).map(serialize);
    auditLog("customer_viewed", req, { user: auth.staff.username, customer: id });
    return json({ customer, appointments });
  } catch (e) {
    return serverError("admin/customers/[id] GET", e);
  }
}

/** Actualizar preferencias/datos (avisos por WhatsApp, estado, email, notas internas) */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Cliente no encontrado.", 404);
  const b = await readJson(req, 3_000);
  const cols: Record<string, unknown> = {};
  if (b?.name !== undefined) { const n = text(b.name, 80); if (!n) return jsonError("Nombre inválido.", 400); cols.name = n; }
  if (b?.email !== undefined) {
    if (b.email === null || b.email === "") cols.email = null;
    else { const e = email(b.email); if (!e) return jsonError("Email inválido.", 400); cols.email = e; }
  }
  if (b?.notes !== undefined) {
    if (b.notes === null || b.notes === "") cols.notes = null;
    else { const t = text(b.notes, 1000); if (!t) return jsonError("Notas inválidas.", 400); cols.notes = t; }
  }
  if (b?.status !== undefined) { if (!["active", "blocked"].includes(b.status as string)) return jsonError("Estado inválido.", 400); cols.status = b.status; }
  if (b?.notify_whatsapp !== undefined) { if (typeof b.notify_whatsapp !== "boolean") return jsonError("Valor inválido.", 400); cols.notify_whatsapp = b.notify_whatsapp; }
  if (!Object.keys(cols).length) return jsonError("Nada que actualizar.", 400);
  try {
    const sql = db();
    const rows = await sql.begin(async (tx) => {
      const r = await tx`UPDATE customers SET ${tx(cols as Record<string, string>)}, updated_at = NOW() WHERE id = ${id} RETURNING id`;
      // Si deja de querer avisos, se cancelan los pendientes
      if (r.length && cols.notify_whatsapp === false) {
        await tx`UPDATE notifications n SET status = 'cancelled', last_error = 'La clienta desactivó los avisos', updated_at = NOW()
                 FROM appointments a WHERE a.id = n.appointment_id AND a.customer_id = ${id} AND n.status = 'pending'`;
      }
      return r;
    });
    if (!rows.length) return jsonError("Cliente no encontrado.", 404);
    auditLog("customer_updated", req, { user: auth.staff.username, customer: id, fields: Object.keys(cols) });
    return json({ ok: true });
  } catch (e) {
    return serverError("admin/customers/[id] PATCH", e);
  }
}
