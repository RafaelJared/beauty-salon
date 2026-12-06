import { NextRequest } from "next/server";
import { hashPassword, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLog, json, jsonError, readJson, serverError } from "@/lib/http";
import { email as cleanEmail, isUsername, isUuid, strongPassword, text } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  try {
    const users = await db()`
      SELECT u.id, u.username, u.display_name, u.email, u.role, u.professional_id, p.name AS professional_name,
             u.active, u.totp_enabled, u.last_login_at, u.locked_until
      FROM staff_users u LEFT JOIN professionals p ON p.id = u.professional_id ORDER BY u.role, u.username`;
    return json({ users });
  } catch (e) {
    return serverError("admin/users GET", e);
  }
}

/** Crear acceso para el personal (administrador o profesional vinculado a su ficha) */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, ["admin"]);
  if ("error" in auth) return auth.error;
  const b = await readJson(req, 2_000);
  const username = typeof b?.username === "string" ? b.username.trim().toLowerCase() : "";
  const display = text(b?.display_name, 80), role = b?.role, pro = b?.professional_id ?? null;
  if (!isUsername(username)) return jsonError("Usuario: 3–40 letras minúsculas, números, punto, guion.", 400);
  if (!display || !["admin", "professional"].includes(role as string)) return jsonError("Datos inválidos.", 400);
  if (role === "professional" && !isUuid(pro)) return jsonError("Un usuario profesional debe estar vinculado a su ficha.", 400);
  if (!strongPassword(b?.password)) return jsonError("La contraseña debe tener al menos 12 caracteres y no solo números.", 400);
  const mail = b?.email ? cleanEmail(b.email) : null;
  if (b?.email && !mail) return jsonError("Correo inválido.", 400);
  try {
    const [u] = await db()<{ id: string }[]>`
      INSERT INTO staff_users (username, display_name, email, password_hash, role, professional_id)
      VALUES (${username}, ${display}, ${mail}, ${hashPassword(b!.password as string)}, ${role as string}, ${role === "professional" ? (pro as string) : null})
      RETURNING id`;
    auditLog("user_created", req, { user: auth.staff.username, created: username, role });
    return json({ id: u.id }, 201);
  } catch (e) {
    return serverError("admin/users POST", e);
  }
}
