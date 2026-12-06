// Base de datos PostgreSQL LOCAL para desarrollo y pruebas (sin Supabase ni Docker).
//
//   npm run db:local              → en memoria, puerto 54329
//   npm run db:local -- --persist → guarda los datos en agenda/.local-db/
//
// Aplica las migraciones 001 → 003, crea 2 profesionales de ejemplo y un usuario
// administrador de prueba. La contraseña de prueba se escribe en
// agenda/.local-db/credenciales.txt (carpeta ignorada por git). SOLO para uso local.
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const localDir = path.resolve(here, "../.local-db");
const persist = process.argv.includes("--persist");
const port = Number(process.env.LOCAL_DB_PORT ?? 54330);
mkdirSync(localDir, { recursive: true });

const dataDir = persist ? path.join(localDir, "data") : undefined;
const fresh = !dataDir || !existsSync(path.join(dataDir, "PG_VERSION"));
const db = await PGlite.create({ dataDir, extensions: { btree_gist } });

if (fresh) {
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'anon'::text $$;`);
  for (const f of ["001_initial.sql", "002_security_hardening.sql", "003_agenda.sql"]) {
    await db.exec(readFileSync(path.join(root, "supabase/migrations", f), "utf8"));
    console.log(`✔ migración ${f}`);
  }

  // Datos de ejemplo (solo local)
  const ana = (await db.query(`INSERT INTO professionals (name, color) VALUES ('Ana Demo', '#B99B7D') RETURNING id`)).rows[0].id;
  const bea = (await db.query(`INSERT INTO professionals (name, color) VALUES ('Bea Demo', '#7A8F6B') RETURNING id`)).rows[0].id;
  await db.query(`INSERT INTO professional_services SELECT $1, id FROM services WHERE slug IS NOT NULL`, [ana]);
  await db.query(`INSERT INTO professional_services SELECT $1, id FROM services WHERE slug IS NOT NULL AND slug <> 'esmaltado-de-unas'`, [bea]);
  for (let wd = 1; wd <= 6; wd++) {
    await db.query(`INSERT INTO professional_hours (professional_id, weekday, start_time, end_time) VALUES ($1, $2, '09:00', '18:00')`, [ana, wd]);
    await db.query(`INSERT INTO professional_hours (professional_id, weekday, start_time, end_time) VALUES ($1, $2, '09:00', '13:00'), ($1, $2, '14:00', '18:00')`, [bea, wd]);
  }
  await db.query(`UPDATE services SET duration_default_minutes = 150 WHERE slug = 'tinte-de-cabello'`);

  const password = `local-${randomBytes(9).toString("base64url")}`;
  const N = 2 ** 15, r = 8, p = 3, salt = randomBytes(16);
  const hash = ["scrypt", N, r, p, salt.toString("base64"),
    scryptSync(password, salt, 64, { N, r, p, maxmem: 128 * 1024 * 1024 }).toString("base64")].join(":");
  await db.query(`INSERT INTO staff_users (username, display_name, password_hash, role) VALUES ('admin.local', 'Administración (local)', $1, 'admin')`, [hash]);
  writeFileSync(path.join(localDir, "credenciales.txt"),
    `SOLO PRUEBAS LOCALES — no usar en producción\nusuario: admin.local\ncontraseña: ${password}\n`);
  console.log(`✔ datos de ejemplo creados · credenciales en ${path.relative(process.cwd(), path.join(localDir, "credenciales.txt"))}`);
}

const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1" });
await server.start();
console.log(`PostgreSQL local escuchando en postgres://postgres@127.0.0.1:${port}/postgres`);

// Canal de control SOLO para las pruebas locales: el servidor de sockets de PGlite
// acepta una conexión a la vez (la usa la app), así que las pruebas preparan sus
// escenarios por aquí. Solo escucha en 127.0.0.1 y exige un token aleatorio
// guardado en .local-db/control-token (ignorado por git).
const controlToken = randomBytes(24).toString("hex");
writeFileSync(path.join(localDir, "control-token"), controlToken);
const control = createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (req.method !== "POST" || req.headers.authorization !== `Bearer ${controlToken}`) return send(401, { error: "no autorizado" });
  let body = "";
  for await (const chunk of req) { body += chunk; if (body.length > 20_000) return send(413, { error: "grande" }); }
  try {
    const { sql, params } = JSON.parse(body);
    const r = await db.query(sql, params ?? []);
    send(200, { rows: r.rows });
  } catch (e) {
    send(400, { error: e.message });
  }
});
const controlPort = port + 1;
control.listen(controlPort, "127.0.0.1", () => console.log(`Canal de control de pruebas en 127.0.0.1:${controlPort}`));
const stop = async () => { control.close(); await server.stop(); await db.close(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
