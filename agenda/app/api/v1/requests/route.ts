import { NextRequest } from "next/server";
import { verifySigned } from "@/lib/integration";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, serverError, sha256 } from "@/lib/http";
import { instant, normalizePhone, phone, text } from "@/lib/validate";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Solicitud enviada desde el formulario de WhatsApp del sitio (cuando la reserva
 * en línea no está disponible). Entra como cita pendiente SIN profesional
 * asignada: no aparta lugar; el personal la confirma o la rechaza en el panel.
 */
export async function POST(req: NextRequest) {
  const v = await verifySigned(req);
  if ("error" in v) return v.error;

  let body: Record<string, unknown>;
  try { body = JSON.parse(v.ok.body); } catch { return jsonError("Datos inválidos.", 400); }
  const service = text(body.service, 80), starts = instant(body.starts_at);
  const name = text(body.name, 80), tel = phone(body.phone);
  const key = typeof body.idempotency_key === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(body.idempotency_key) ? body.idempotency_key : null;
  if (!service || !starts || !name || !tel || !key) return jsonError("Revisa los datos de tu solicitud.", 400);
  const norm = normalizePhone(tel);
  if (!norm) return jsonError("Teléfono inválido.", 400);

  try {
    if (!(await allow(`book:${v.ok.client}`, 5, 600)) || !(await allow(`book-phone:${sha256(norm)}`, 4, 86400))) {
      auditLog("request_rate_limited", req, { client: v.ok.client });
      return jsonError("Demasiadas solicitudes seguidas.", 429);
    }
    const sql = db();
    const [blocked] = await sql`SELECT 1 FROM customers WHERE phone_normalized = ${norm} AND status = 'blocked'`;
    if (blocked) return jsonError("No pudimos registrar la solicitud.", 403);

    const r = await sql.begin(async (tx) => {
      const [dup] = await tx<{ booking_code: string }[]>`SELECT booking_code FROM appointments WHERE idempotency_key = ${key}`;
      if (dup) return { code: dup.booking_code };
      const [svc] = await tx<{ id: string; name: string; price: string | null; price_amount: number | null; dur: number; buffer_minutes: number }[]>`
        SELECT id, name, price, price_amount, buffer_minutes,
               COALESCE(duration_default_minutes, duration_max_minutes, duration_min_minutes, 60) AS dur
        FROM services WHERE active AND name = ${service} LIMIT 1`;
      if (!svc) return { error: "Servicio no disponible.", status: 404 };
      const [s] = await tx<{ timezone: string; max_days_ahead: number }[]>`SELECT timezone, max_days_ahead FROM agenda_settings WHERE id`;
      const [ok] = await tx<{ ok: boolean }[]>`
        SELECT ${starts}::timestamptz > NOW() AND (${starts}::timestamptz AT TIME ZONE ${s.timezone}::text)::date
               <= (NOW() AT TIME ZONE ${s.timezone}::text)::date + ${s.max_days_ahead}::int AS ok`;
      if (!ok.ok) return { error: "Esa fecha no está disponible.", status: 400 };

      const [cu] = await tx<{ id: string }[]>`
        INSERT INTO customers AS cu (name, phone, phone_normalized) VALUES (${name}, ${tel}, ${norm})
        ON CONFLICT (phone_normalized) DO UPDATE SET updated_at = NOW() RETURNING id`;
      const [a] = await tx<{ id: string; booking_code: string }[]>`
        INSERT INTO appointments (name, phone, service, date, time, status, notes, customer_id, professional_id, service_id,
          price_snapshot, price_amount, duration_minutes, buffer_minutes, starts_at, ends_at, blocked_until,
          source, booking_code, idempotency_key)
        VALUES (${name}, ${tel}, ${svc.name}, (${starts}::timestamptz AT TIME ZONE ${s.timezone}::text)::date,
          to_char(${starts}::timestamptz AT TIME ZONE ${s.timezone}::text, 'FMHH12:MI AM'), 'pending', 'Solicitud enviada por WhatsApp',
          ${cu.id}, NULL, ${svc.id}, ${svc.price}, ${svc.price_amount}, ${svc.dur}, ${svc.buffer_minutes},
          ${starts}, ${starts}::timestamptz + make_interval(mins => ${svc.dur}::int),
          ${starts}::timestamptz + make_interval(mins => ${svc.dur + svc.buffer_minutes}::int),
          'web', upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), ${key})
        RETURNING id, booking_code`;
      await tx`INSERT INTO appointment_history (appointment_id, actor, action, details)
               VALUES (${a.id}, 'cliente-web', 'created', ${tx.json({ source: "whatsapp", service: svc.name, starts_at: starts.toISOString() })})`;
      return { code: a.booking_code, id: a.id };
    });
    if ("error" in r) return jsonError(r.error!, r.status!);
    if (r.id) auditLog("request_created", req, { appointment: r.id, client: v.ok.client });
    return json({ request: { code: r.code, status: "pending" } }, 201);
  } catch (e) {
    return serverError("v1/requests", e);
  }
}
