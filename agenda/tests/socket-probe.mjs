// Verifica que el driver `postgres` funcione contra la base local (incluye errores de funciones)
import postgres from "postgres";
const sql = postgres(`postgres://postgres@127.0.0.1:${process.env.LOCAL_DB_PORT ?? 54330}/postgres`, { max: 1, prepare: false, ssl: false, onnotice: () => {} });
const [s] = await sql`SELECT COUNT(*)::int AS n FROM services WHERE active`;
console.log("servicios activos:", s.n);
const [svc] = await sql`SELECT id FROM services WHERE slug = 'diseno-de-color'`;
try { await sql`SELECT * FROM book_appointment(${svc.id}, ${new Date(Date.now() + 5 * 86400_000)}, 'X', '7000-0000')`; console.log("ERROR: no falló"); }
catch (e) { console.log("error esperado:", e.code, e.message); }
const [ok] = await sql`SELECT 1 AS uno`;
console.log("conexión sigue viva:", ok.uno === 1);
await sql.end();
