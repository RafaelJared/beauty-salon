import { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, serverError } from "@/lib/http";
import { isUuid } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Bloqueo no encontrado.", 404);
  try {
    const rows = await db()`DELETE FROM blocked_times WHERE id = ${id} RETURNING id`;
    if (!rows.length) return jsonError("Bloqueo no encontrado.", 404);
    auditLog("block_deleted", req, { user: auth.staff.username, block: id });
    return json({ ok: true });
  } catch (e) {
    return serverError("admin/blocks/[id]", e);
  }
}
