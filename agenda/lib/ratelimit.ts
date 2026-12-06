// Límite de solicitudes guardado en la base: vale para todas las instancias del servidor.
import { db } from "./db";

export async function allow(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const sql = db();
  const [r] = await sql<{ ok: boolean }[]>`SELECT hit_rate_limit(${key}, ${limit}, ${windowSeconds}) AS ok`;
  // Limpieza ocasional de contadores vencidos
  if (Math.random() < 0.01) {
    await sql`DELETE FROM rate_limits WHERE window_start < NOW() - INTERVAL '1 day'`.catch(() => {});
  }
  return r.ok;
}
