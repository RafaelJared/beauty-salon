import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { auditLog, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Verificación del webhook por parte de Meta */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "";
  if (token.length >= 16 && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    const challenge = (p.get("hub.challenge") ?? "").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 100);
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return jsonError("No autorizado.", 403);
}

/**
 * Estados de entrega (enviado, entregado, leído, fallido). Solo se aceptan
 * eventos firmados por Meta (X-Hub-Signature-256 con WHATSAPP_APP_SECRET).
 */
export async function POST(req: NextRequest) {
  const secret = process.env.WHATSAPP_APP_SECRET ?? "";
  const raw = await req.text();
  if (!secret || raw.length > 200_000) return jsonError("No autorizado.", 403);
  const sig = (req.headers.get("x-hub-signature-256") ?? "").replace(/^sha256=/, "");
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    auditLog("whatsapp_webhook_rejected", req);
    return jsonError("No autorizado.", 403);
  }
  try {
    const body = JSON.parse(raw) as { entry?: { changes?: { value?: { statuses?: { id?: string; status?: string; timestamp?: string; errors?: { code?: number; title?: string }[] }[] } }[] }[] };
    const sql = db();
    for (const entry of body.entry ?? []) for (const ch of entry.changes ?? []) for (const st of ch.value?.statuses ?? []) {
      if (!st.id || !/^[A-Za-z0-9._=:-]{5,200}$/.test(st.id) || !["sent", "delivered", "read", "failed"].includes(st.status ?? "")) continue;
      const delivery = { status: st.status, at: st.timestamp ?? null, error: st.errors?.[0] ? { code: st.errors[0].code, title: st.errors[0].title?.slice(0, 200) } : null };
      await sql`UPDATE notifications SET provider_response = COALESCE(provider_response, '{}'::jsonb) || ${sql.json({ delivery })},
                ${st.status === "failed" ? sql`status = 'failed', last_error = ${"Meta: entrega fallida" + (st.errors?.[0]?.code ? ` (${st.errors[0].code})` : "")},` : sql``}
                updated_at = NOW()
                WHERE provider_message_id = ${st.id}`;
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true }); // Meta reintenta si no respondemos 200; el error ya no es recuperable
  }
}
