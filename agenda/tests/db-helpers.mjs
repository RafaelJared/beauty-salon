// Base de datos PostgreSQL real (PGlite, en memoria) con las migraciones
// del proyecto aplicadas, para probar el motor de agenda sin servicios externos.
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migration = (f) => readFileSync(path.join(root, "supabase/migrations", f), "utf8");

/** Crea una base nueva con 001 → 002 → 003 (como en Supabase) */
export async function createDb() {
  const db = new PGlite({ extensions: { btree_gist } });
  // Lo que Supabase ya trae: roles y auth.role()
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'anon'::text $$;
  `);
  for (const f of ["001_initial.sql", "002_security_hardening.sql", "003_agenda.sql"]) {
    await db.exec(migration(f));
  }
  return db;
}

/** Próximo día (lunes a sábado) al menos `minDays` días en el futuro, en hora de El Salvador */
export function futureWeekday(minDays = 3, weekday = 1) {
  const now = new Date(Date.now() - 6 * 3600_000); // UTC-6, sin horario de verano
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + minDays));
  while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-07" + "09:00" (hora local de El Salvador) → ISO en UTC */
export const sv = (date, hhmm) => new Date(`${date}T${hhmm}:00-06:00`).toISOString();

export async function one(db, sql, params = []) {
  const r = await db.query(sql, params);
  return r.rows[0];
}

/** Literal SQL seguro (solo para pruebas con valores controlados) */
const lit = (v) => (v === null || v === undefined ? "NULL"
  : typeof v === "number" || typeof v === "boolean" ? String(v)
  : `'${String(v).replace(/'/g, "''")}'`);

/**
 * Ejecuta y devuelve el mensaje de error de la base (o null si no falló).
 * PGlite pierde la conexión si una función lanza un error dentro del protocolo
 * extendido (consultas con parámetros); por eso los casos de error se envían
 * como consulta simple con los valores escapados. En PostgreSQL real no pasa.
 */
export async function errorOf(db, sql, params = []) {
  const inlined = sql.replace(/\$(\d+)/g, (_, i) => lit(params[Number(i) - 1]));
  try {
    await db.exec(inlined);
    return null;
  } catch (e) {
    return e.message;
  }
}
