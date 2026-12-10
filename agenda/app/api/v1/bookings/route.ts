import { NextRequest } from "next/server";
import { verifySigned } from "@/lib/integration";
import { db } from "@/lib/db";
import { serviceBySlug } from "@/lib/catalog";
import { auditLog, json, jsonError, serverError, sha256 } from "@/lib/http";
import { email, instant, isSlug, normalizePhone, phone, text } from "@/lib/validate";
import { allow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

type Booked = { id: string; booking_code: string; status: string; starts_at: Date; ends_at: Date;
  duration_minutes: number; price_snapshot: string | null; service: string; professional_id: string };

/**
 * Crea una reserva. La disponibilidad se vuelve a comprobar dentro de la base,
 * en una sola operación atómica (book_appointment + restricción EXCLUDE).
 */
export async function POST(req: NextRequest) {
  const v = await verifySigned(req);
  if ("error" in v) return v.error;

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(v.ok.body);
  } catch {
    return jsonError("Datos inválidos.", 400);
  }
  const slug = body.service, starts = instant(body.starts_at);
  const name = text(body.name, 80), tel = phone(body.phone);
  const mail = body.email ? email(body.email) : null;
  const key = typeof body.idempotency_key === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(body.idempotency_key) ? body.idempotency_key : null;
  const consent = body.whatsapp_consent === true;

  if (!isSlug(slug) || !starts || !name || !tel || !key || (body.email && !mail)) {
    return jsonError("Revisa los datos de tu reserva.", 400);
  }

  try {
    const norm = normalizePhone(tel)!;
    // Límites: por visitante y por teléfono (evita llenar la agenda con reservas falsas)
    if (!(await allow(`book:${v.ok.client}`, 5, 600)) || !(await allow(`book-phone:${sha256(norm)}`, 4, 86400))) {
      auditLog("booking_rate_limited", req, { client: v.ok.client });
      return jsonError("Demasiadas reservas seguidas. Escríbenos por WhatsApp si necesitas ayuda.", 429);
    }
    const blocked = await db()`SELECT 1 FROM customers WHERE phone_normalized = ${norm} AND status = 'blocked'`;
    if (blocked.length) return jsonError("No pudimos completar la reserva en línea. Escríbenos por WhatsApp.", 403);

    const svc = await serviceBySlug(slug);
    if (!svc) return jsonError("Servicio no disponible.", 404);

    const a = await db().begin(async (tx) => {
      const [r] = await tx<(Booked & { is_new: boolean })[]>`
        SELECT id, booking_code, status, starts_at, ends_at, duration_minutes, price_snapshot, service, professional_id,
               (created_at = NOW()) AS is_new
        FROM book_appointment(${svc.id}, ${starts}, ${name}, ${tel}, NULL, NULL, ${key}, 'web', 'cliente-web',
                              ${mail}, NULL, FALSE, ${consent})`;
      // Entra como solicitud: aparta la hora y el personal la confirma o rechaza. Los avisos
      // se programan al confirmar. (En un doble envío no es nueva: se deja como esté.)
      if (r.is_new) {
        await tx`UPDATE appointments SET status = 'pending' WHERE id = ${r.id}`;
        await tx`DELETE FROM notifications WHERE appointment_id = ${r.id}`;
        r.status = "pending";
      }
      return r;
    });
    const [pro] = await db()<{ name: string }[]>`SELECT split_part(name, ' ', 1) AS name FROM professionals WHERE id = ${a.professional_id}`;

    auditLog("booking_created", req, { appointment: a.id, client: v.ok.client });
    return json({
      booking: {
        code: a.booking_code, status: a.status, service: a.service, price: a.price_snapshot,
        starts_at: a.starts_at.toISOString(), ends_at: a.ends_at.toISOString(),
        duration_minutes: a.duration_minutes, professional: pro?.name ?? null, whatsapp_notifications: consent,
      },
    }, 201);
  } catch (e) {
    return serverError("v1/bookings", e);
  }
}
