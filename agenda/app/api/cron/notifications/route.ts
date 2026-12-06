import { NextRequest } from "next/server";
import { timingSafeEqual } from "crypto";
import { processDueNotifications } from "@/lib/notifications";
import { auditLog, json, jsonError, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Proceso programado de avisos. Lo invoca cada 5 minutos un programador externo
 * (Supabase pg_cron + pg_net, Vercel Cron o GitHub Actions) con:
 *   Authorization: Bearer <CRON_SECRET>
 */
async function run(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given), b = Buffer.from(secret);
  if (secret.length < 32 || a.length !== b.length || !timingSafeEqual(a, b)) {
    auditLog("cron_rejected", req);
    return jsonError("No autorizado.", 401);
  }
  try {
    const result = await processDueNotifications(25);
    auditLog("cron_notifications", req, result);
    return json(result);
  } catch (e) {
    return serverError("cron/notifications", e);
  }
}

export const GET = run;
export const POST = run;
