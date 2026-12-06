import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { parseServiceInput } from "@/lib/services";
import { isUuid } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Editar servicio: duraciones, preparación, estado, etc. Las citas ya creadas
 * guardan su propia duración y precio, así que no cambian.
 * (La base valida además que la predeterminada esté entre mínimo y máximo.)
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Servicio no encontrado.", 404);
  const parsed = parseServiceInput(await readJson(req, 4_000), false);
  if ("error" in parsed) return jsonError(parsed.error, 400);
  const v = parsed.value;
  const cols: Record<string, unknown> = { ...v };
  if ("duration_text" in cols) { cols.duration = cols.duration_text; delete cols.duration_text; }
  delete cols.slug;
  if (Object.keys(cols).length === 0) return jsonError("Nada que actualizar.", 400);
  try {
    const sql = db();
    const rows = await sql`UPDATE services SET ${sql(cols as Record<string, string>)}, updated_at = NOW() WHERE id = ${id} RETURNING id`;
    if (!rows.length) return jsonError("Servicio no encontrado.", 404);
    auditLog("service_updated", req, { user: auth.staff.username, service: id, fields: Object.keys(cols) });
    return json({ ok: true });
  } catch (e) {
    return serverError("admin/services/[id]", e);
  }
}
