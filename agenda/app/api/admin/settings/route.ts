import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { int, isTime } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  try {
    const sql = db();
    const [settings] = await sql`SELECT timezone, slot_step_minutes, min_lead_minutes, max_days_ahead FROM agenda_settings WHERE id`;
    const business_hours = await sql`SELECT weekday, is_open, to_char(open_time, 'HH24:MI') AS open_time,
                                     to_char(close_time, 'HH24:MI') AS close_time FROM business_hours ORDER BY weekday`;
    return json({ settings, business_hours });
  } catch (e) {
    return serverError("admin/settings GET", e);
  }
}

/** Días laborables, horario de atención y reglas de reserva */
export async function PUT(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const b = await readJson(req, 4_000);
  const step = int(b?.slot_step_minutes, 5, 120), lead = int(b?.min_lead_minutes, 0, 10080), maxd = int(b?.max_days_ahead, 1, 365);
  const hours = Array.isArray(b?.business_hours) ? (b!.business_hours as Record<string, unknown>[]) : null;
  if (step === null || lead === null || maxd === null || !hours || hours.length !== 7) return jsonError("Datos inválidos.", 400);
  for (const h of hours) {
    const wd = Number(h?.weekday);
    if (!Number.isInteger(wd) || wd < 0 || wd > 6 || typeof h.is_open !== "boolean") return jsonError("Horario inválido.", 400);
    if (h.is_open && (!isTime(h.open_time) || !isTime(h.close_time) || h.open_time >= h.close_time)) {
      return jsonError("Cada día abierto necesita hora de apertura y una de cierre posterior.", 400);
    }
  }
  try {
    await db().begin(async (tx) => {
      await tx`UPDATE agenda_settings SET slot_step_minutes = ${step}, min_lead_minutes = ${lead}, max_days_ahead = ${maxd}, updated_at = NOW() WHERE id`;
      for (const h of hours) {
        await tx`UPDATE business_hours SET is_open = ${h.is_open as boolean},
                 open_time = ${h.is_open ? (h.open_time as string) : null}, close_time = ${h.is_open ? (h.close_time as string) : null}
                 WHERE weekday = ${Number(h.weekday)}`;
      }
    });
    auditLog("settings_updated", req, { user: auth.staff.username });
    return json({ ok: true });
  } catch (e) {
    return serverError("admin/settings PUT", e);
  }
}
