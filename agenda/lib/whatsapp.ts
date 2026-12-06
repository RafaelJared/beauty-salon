// WhatsApp Business Platform (Cloud API de Meta).
//
// Los avisos de citas se envían con PLANTILLAS aprobadas por Meta (requisito para
// escribir fuera de la ventana de 24 h de atención). Cada plantilla recibe, en
// este orden, las variables del cuerpo: {{1}} nombre, {{2}} servicio, {{3}} fecha, {{4}} hora.
// Textos sugeridos para aprobar en Meta: ver docs/AGENDA.md.
//
// Sin credenciales configuradas, nada se envía y los avisos quedan en cola.

export type NotificationKind = "confirmation" | "reminder_24h" | "reminder_2h" | "cancellation" | "reschedule";

const TEMPLATE_ENV: Record<NotificationKind, string> = {
  confirmation: "WHATSAPP_TEMPLATE_CONFIRMATION",
  reminder_24h: "WHATSAPP_TEMPLATE_REMINDER_24H",
  reminder_2h: "WHATSAPP_TEMPLATE_REMINDER_2H",
  cancellation: "WHATSAPP_TEMPLATE_CANCELLATION",
  reschedule: "WHATSAPP_TEMPLATE_RESCHEDULE",
};

export function whatsappStatus() {
  const missing: string[] = [];
  if (!/^\d{5,20}$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID ?? "")) missing.push("WHATSAPP_PHONE_NUMBER_ID");
  if (!(process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim()) missing.push("WHATSAPP_ACCESS_TOKEN");
  for (const env of Object.values(TEMPLATE_ENV)) if (!/^[a-z0-9_]{1,512}$/.test(process.env[env] ?? "")) missing.push(env);
  return { configured: missing.length === 0, missing };
}

export type SendResult =
  | { ok: true; messageId: string; response: unknown }
  | { ok: false; retryable: boolean; error: string; response: unknown };

/**
 * Envía una plantilla. Solo devuelve ok si Meta confirmó la solicitud con un id
 * de mensaje. El host está fijo (graph.facebook.com): no hay URLs controlables desde fuera.
 */
export async function sendTemplate(kind: NotificationKind, to: string, params: string[]): Promise<SendResult> {
  const version = /^v\d{1,2}\.\d$/.test(process.env.WHATSAPP_API_VERSION ?? "") ? process.env.WHATSAPP_API_VERSION! : "v21.0";
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const template = process.env[TEMPLATE_ENV[kind]]!;
  const language = /^[a-z]{2}(_[A-Z]{2})?$/.test(process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "") ? process.env.WHATSAPP_TEMPLATE_LANGUAGE! : "es";

  const body = {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: template,
      language: { code: language },
      components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.slice(0, 200) })) }],
    },
  };

  let res: Response;
  try {
    res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
  } catch (e) {
    return { ok: false, retryable: true, error: `Red: ${(e as Error).name}`, response: null };
  }

  const data = (await res.json().catch(() => null)) as
    | { messages?: { id?: string }[]; error?: { code?: number; message?: string; error_subcode?: number } }
    | null;
  const id = data?.messages?.[0]?.id;
  if (res.ok && id) return { ok: true, messageId: id, response: { messages: data?.messages } };

  const err = data?.error;
  // 429 / 5xx / límites de tasa de Meta → reintentar; lo demás es permanente (número inválido, plantilla, etc.)
  const retryable = res.status === 429 || res.status >= 500 || [4, 80007, 130429, 131016].includes(err?.code ?? -1);
  return {
    ok: false,
    retryable,
    error: `HTTP ${res.status}${err?.code ? ` · código ${err.code}` : ""}${err?.message ? ` · ${err.message.slice(0, 200)}` : ""}`,
    response: err ? { error: { code: err.code, subcode: err.error_subcode, message: err.message?.slice(0, 300) } } : null,
  };
}
