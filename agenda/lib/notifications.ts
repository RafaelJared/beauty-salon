// Procesa la cola persistente de avisos (tabla notifications).
// Lo llama /api/cron/notifications cada pocos minutos (ver docs/AGENDA.md).
import { db } from "./db";
import { fmtDateLong, fmtTime } from "./time";
import { sendTemplate, whatsappStatus, type NotificationKind } from "./whatsapp";

type Claimed = { id: string; appointment_id: string; kind: NotificationKind; recipient: string; scheduled_for: Date; attempts: number };
type Appt = { status: string; starts_at: Date | null; name: string; service: string; notify_whatsapp: boolean; customer_status: string };

const MAX_ATTEMPTS = 5;

/** Explica por qué ya no corresponde enviar un aviso (o null si sigue vigente) */
function staleReason(n: Claimed, a: Appt | undefined): string | null {
  if (!a || !a.starts_at) return "La cita ya no existe";
  if (!a.notify_whatsapp || a.customer_status !== "active") return "La clienta no tiene avisos por WhatsApp activos";
  if (n.kind === "cancellation") return a.status === "cancelled" ? null : "La cita ya no está cancelada";
  if (!["confirmed", "pending"].includes(a.status)) return `La cita está ${a.status}`;
  if (n.kind.startsWith("reminder") && a.starts_at.getTime() <= Date.now()) return "La cita ya empezó";
  // Un recordatorio debe corresponder al horario vigente (protege contra cambios de último momento)
  const expected = n.kind === "reminder_24h" ? 24 : n.kind === "reminder_2h" ? 2 : null;
  // (solo en el primer intento: los reintentos corren la hora programada)
  if (expected && n.attempts === 1 && Math.abs(a.starts_at.getTime() - expected * 3600_000 - n.scheduled_for.getTime()) > 60_000) {
    return "El horario de la cita cambió";
  }
  return null;
}

export async function processDueNotifications(limit = 20) {
  const status = whatsappStatus();
  const sql = db();
  if (!status.configured) {
    const [{ n }] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM notifications WHERE status = 'pending' AND scheduled_for <= NOW()`;
    return { configured: false, missing: status.missing, due: n, sent: 0, failed: 0, skipped: 0, retried: 0 };
  }

  const claimed = await sql<Claimed[]>`SELECT id, appointment_id, kind, recipient, scheduled_for, attempts FROM claim_due_notifications(${limit})`;
  let sent = 0, failed = 0, skipped = 0, retried = 0;

  for (const n of claimed) {
    const [a] = await sql<Appt[]>`
      SELECT a.status, a.starts_at, c.name, a.service, c.notify_whatsapp, c.status AS customer_status
      FROM appointments a LEFT JOIN customers c ON c.id = a.customer_id
      WHERE a.id = ${n.appointment_id}`;

    const reason = staleReason(n, a);
    if (reason) {
      await sql`UPDATE notifications SET status = 'cancelled', last_error = ${reason}, updated_at = NOW() WHERE id = ${n.id}`;
      skipped++;
      continue;
    }

    const firstName = a!.name.split(/\s+/)[0].slice(0, 40);
    const result = await sendTemplate(n.kind, n.recipient, [firstName, a!.service, fmtDateLong(a!.starts_at!), fmtTime(a!.starts_at!)]);

    if (result.ok) {
      await sql`UPDATE notifications SET status = 'sent', sent_at = NOW(), provider_message_id = ${result.messageId},
                provider_response = ${sql.json(result.response as never)}, last_error = NULL, updated_at = NOW()
                WHERE id = ${n.id}`;
      sent++;
    } else if (result.retryable && n.attempts < MAX_ATTEMPTS) {
      // Reintento con espera creciente: 2, 4, 8, 16 min
      await sql`UPDATE notifications SET status = 'pending', last_error = ${result.error},
                scheduled_for = NOW() + make_interval(mins => ${2 ** n.attempts}), updated_at = NOW()
                WHERE id = ${n.id}`;
      retried++;
    } else {
      await sql`UPDATE notifications SET status = 'failed', last_error = ${result.error},
                provider_response = ${sql.json((result.response ?? {}) as never)}, updated_at = NOW()
                WHERE id = ${n.id}`;
      failed++;
    }
  }
  return { configured: true, missing: [], due: claimed.length, sent, failed, skipped, retried };
}
