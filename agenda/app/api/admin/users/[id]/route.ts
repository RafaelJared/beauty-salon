import { NextRequest } from "next/server";
import { hashPassword, requireStaff, revokeAllSessions } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { email as cleanEmail, isUuid, strongPassword, text } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Editar acceso: nombre, rol, activo, restablecer contraseña o la verificación en dos pasos */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Usuario no encontrado.", 404);
  const b = await readJson(req, 2_000);
  const cols: Record<string, unknown> = {};
  let revoke = false;
  if (b?.display_name !== undefined) { const d = text(b.display_name, 80); if (!d) return jsonError("Nombre inválido.", 400); cols.display_name = d; }
  if (b?.active !== undefined) { if (typeof b.active !== "boolean") return jsonError("Valor inválido.", 400); cols.active = b.active; if (!b.active) revoke = true; }
  if (b?.role !== undefined) {
    if (!["admin", "professional"].includes(b.role as string)) return jsonError("Rol inválido.", 400);
    cols.role = b.role;
    if (b.role === "admin") cols.professional_id = null;
  }
  if (b?.professional_id !== undefined) { if (b.professional_id !== null && !isUuid(b.professional_id)) return jsonError("Profesional inválido.", 400); cols.professional_id = b.professional_id; }
  if (b?.password !== undefined) {
    if (!strongPassword(b.password)) return jsonError("La contraseña debe tener al menos 12 caracteres y no solo números.", 400);
    cols.password_hash = hashPassword(b.password); cols.failed_attempts = 0; cols.locked_until = null; revoke = true;
  }
  if (b?.email !== undefined) {
    if (b.email === null || b.email === "") cols.email = null;
    else { const m = cleanEmail(b.email); if (!m) return jsonError("Correo inválido.", 400); cols.email = m; }
  }
  if (b?.reset_mfa === true) { cols.totp_enabled = false; cols.totp_secret_enc = null; revoke = true; }
  const onlyRevoke = b?.revoke_sessions === true && !Object.keys(cols).length;
  if (b?.revoke_sessions === true) revoke = true;
  if (!Object.keys(cols).length && !onlyRevoke) return jsonError("Nada que actualizar.", 400);
  if (id === auth.staff.id && (cols.active === false || cols.role === "professional")) {
    return jsonError("No puedes quitarte tu propio acceso de administrador.", 400);
  }
  try {
    const sql = db();
    const ok = await sql.begin(async (tx) => {
      const r = onlyRevoke
        ? await tx`SELECT id FROM staff_users WHERE id = ${id}`
        : await tx`UPDATE staff_users SET ${tx(cols as Record<string, string>)}, updated_at = NOW() WHERE id = ${id} RETURNING id`;
      if (r.length && b?.reset_mfa === true) await tx`DELETE FROM staff_recovery_codes WHERE user_id = ${id}`;
      if (!r.length) return false;
      const [{ n }] = await tx<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM staff_users WHERE role = 'admin' AND active`;
      if (n === 0) throw Object.assign(new Error("LAST_ADMIN"), { code: "LAST_ADMIN" });
      return true;
    });
    if (!ok) return jsonError("Usuario no encontrado.", 404);
    if (revoke) await revokeAllSessions(id);
    auditLog("user_updated", req, { user: auth.staff.username, target: id, fields: Object.keys(cols).filter((k) => k !== "password_hash") });
    return json({ ok: true });
  } catch (e) {
    if ((e as { code?: string }).code === "LAST_ADMIN") return jsonError("Debe quedar al menos un administrador activo.", 400);
    return serverError("admin/users/[id]", e);
  }
}
