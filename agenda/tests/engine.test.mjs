// Pruebas del motor de agenda contra PostgreSQL real.
// Ejecutar:  cd agenda && npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createDb, futureWeekday, sv, one, errorOf } from "./db-helpers.mjs";

let db, ana, bea, svc, day, day2;
const BOOK = `SELECT * FROM book_appointment($1::uuid, $2::timestamptz, $3, $4, $5::uuid, $6::int, $7, 'web', 'prueba', NULL, NULL, FALSE, TRUE)`;
const book = (service, start, opts = {}) =>
  one(db, BOOK, [service, start, opts.name ?? "Cliente Prueba", opts.phone ?? "7000-0001",
                 opts.professional ?? null, opts.duration ?? null, opts.key ?? null]);
const bookAdmin = (service, start, opts = {}) =>
  one(db, `SELECT * FROM book_appointment($1::uuid, $2::timestamptz, $3, $4, $5::uuid, $6::int, NULL, 'admin', 'admin', NULL, NULL, TRUE, TRUE)`,
      [service, start, opts.name ?? "Cliente Admin", opts.phone ?? "7000-0099", opts.professional ?? null, opts.duration ?? null]);

before(async () => {
  db = await createDb();
  day = futureWeekday(3, 1);   // un lunes futuro
  day2 = futureWeekday(3, 2);  // un martes futuro

  // Servicios por slug (vienen de la migración, alineados al sitio)
  const rows = (await db.query(`SELECT id, slug FROM services WHERE slug IS NOT NULL`)).rows;
  svc = Object.fromEntries(rows.map((r) => [r.slug, r.id]));

  // Dos profesionales: Ana (todo, 9–18) y Bea (sin uñas, turno partido con descanso 13–14)
  ana = (await one(db, `INSERT INTO professionals (name) VALUES ('Ana') RETURNING id`)).id;
  bea = (await one(db, `INSERT INTO professionals (name) VALUES ('Bea') RETURNING id`)).id;
  await db.query(`INSERT INTO professional_services SELECT $1, id FROM services WHERE slug IS NOT NULL`, [ana]);
  await db.query(`INSERT INTO professional_services SELECT $1, id FROM services WHERE slug IS NOT NULL AND slug <> 'esmaltado-de-unas'`, [bea]);
  for (let wd = 1; wd <= 6; wd++) {
    await db.query(`INSERT INTO professional_hours (professional_id, weekday, start_time, end_time) VALUES ($1, $2, '09:00', '18:00')`, [ana, wd]);
    await db.query(`INSERT INTO professional_hours (professional_id, weekday, start_time, end_time) VALUES ($1, $2, '09:00', '13:00'), ($1, $2, '14:00', '18:00')`, [bea, wd]);
  }
  // El administrador fija la duración predeterminada del tinte: 2 h 30 min
  await db.query(`UPDATE services SET duration_default_minutes = 150 WHERE slug = 'tinte-de-cabello'`);
});

test("catálogo: 8 servicios del sitio, sin duplicados y con sus precios", async () => {
  const r = await db.query(`SELECT name, price, duration_min_minutes AS mn, duration_max_minutes AS mx
                            FROM services WHERE active ORDER BY sort_order`);
  assert.deepEqual(r.rows.map((x) => x.name), [
    "Tinte de Cabello", "Alisado Permanente", "Diseño de Color", "Rituales SOS",
    "Secado/Planchado", "Ondas Perfectas", "Esmaltado de Uñas", "Corte de Cabello"]);
  assert.equal(r.rows[0].price, "Desde $49.90");
  assert.deepEqual([r.rows[2].mn, r.rows[2].mx], [180, 240]);
  const dup = await one(db, `SELECT COUNT(*)::int AS n FROM services GROUP BY name ORDER BY n DESC LIMIT 1`);
  assert.equal(dup.n, 1);
});

test("1–2. Tinte con duración predeterminada 2h30: termina 11:30 y bloquea el intervalo", async () => {
  const a = await book(svc["tinte-de-cabello"], sv(day, "09:00"), { professional: ana });
  assert.equal(a.status, "confirmed");
  assert.equal(a.duration_minutes, 150);
  assert.equal(new Date(a.ends_at).toISOString(), sv(day, "11:30"));
  assert.match(a.booking_code, /^[0-9A-F]{10}$/);
  // Ana no tiene horarios libres entre 9:00 y 11:00 para un corte de 1 hora
  const slots = (await db.query(`SELECT starts_at FROM available_slots($1, $2::date, $3)`,
    [svc["corte-de-cabello"], day, ana])).rows.map((r) => new Date(r.starts_at).toISOString());
  for (const t of ["09:00", "09:30", "10:00", "10:30", "11:00"]) assert.ok(!slots.includes(sv(day, t)), `${t} debería estar ocupado`);
  assert.ok(slots.includes(sv(day, "11:30")), "11:30 debería estar libre (empieza justo al terminar)");
});

test("3–4. Reserva superpuesta con el mismo profesional: rechazada", async () => {
  const err = await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(day, "10:00"), "Otra", "7000-0002", ana, null, null]);
  assert.match(err, /NO_AVAILABILITY/);
});

test("5/12. Mismo horario con otro profesional disponible: se asigna a Bea (atención simultánea)", async () => {
  const a = await book(svc["tinte-de-cabello"], sv(day, "09:00"), { phone: "7000-0003" });
  assert.equal(a.professional_id, bea);
  const err = await errorOf(db, BOOK, [svc["tinte-de-cabello"], sv(day, "09:00"), "Tercera", "7000-0004", null, null, null]);
  assert.match(err, /NO_AVAILABILITY/, "sin profesionales libres no se confirma");
});

test("cita contigua: puede empezar exactamente cuando termina la anterior (11:30)", async () => {
  const a = await book(svc["corte-de-cabello"], sv(day, "11:30"), { professional: ana, phone: "7000-0005" });
  assert.equal(new Date(a.starts_at).toISOString(), sv(day, "11:30"));
});

test("6–7. Cambiar la duración del servicio no altera citas anteriores", async () => {
  await db.query(`UPDATE services SET duration_default_minutes = 180 WHERE slug = 'tinte-de-cabello'`);
  const r = await db.query(`SELECT duration_minutes FROM appointments WHERE service = 'Tinte de Cabello'`);
  assert.ok(r.rows.length >= 2);
  for (const x of r.rows) assert.equal(x.duration_minutes, 150);
  const nueva = await book(svc["tinte-de-cabello"], sv(day2, "09:00"), { phone: "7000-0006" });
  assert.equal(nueva.duration_minutes, 180);
});

test("8–9. Asignación equilibrada entre dos profesionales disponibles", async () => {
  const d = futureWeekday(10, 3);
  const a1 = await book(svc["corte-de-cabello"], sv(d, "09:00"), { phone: "7000-0010" });
  const a2 = await book(svc["corte-de-cabello"], sv(d, "15:00"), { phone: "7000-0011" });
  assert.notEqual(a1.professional_id, a2.professional_id, "la segunda cita va a quien tiene menos");
});

test("10. Profesional no autorizado para el servicio: rechazado", async () => {
  await db.query(`UPDATE services SET duration_default_minutes = 60 WHERE slug = 'esmaltado-de-unas'`);
  const err = await errorOf(db, BOOK, [svc["esmaltado-de-unas"], sv(day2, "15:00"), "Uñas", "7000-0012", bea, null, null]);
  assert.match(err, /NO_AVAILABILITY/);
  const ok = await book(svc["esmaltado-de-unas"], sv(day2, "15:00"), { phone: "7000-0012" });
  assert.equal(ok.professional_id, ana);
});

test("11. Descanso y horario individual: Bea no atiende 13:00–14:00 ni el corte termina después de su turno", async () => {
  const d = futureWeekday(12, 4);
  let err = await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(d, "12:30"), "D", "7000-0013", bea, null, null]);
  assert.match(err, /NO_AVAILABILITY/, "12:30–13:30 cruza su descanso");
  const ok = await book(svc["corte-de-cabello"], sv(d, "12:00"), { professional: bea, phone: "7000-0013" });
  assert.equal(new Date(ok.ends_at).toISOString(), sv(d, "13:00"));
  err = await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(d, "17:30"), "D", "7000-0014", null, null, null]);
  assert.match(err, /NO_AVAILABILITY/, "terminaría 18:30, después del cierre");
});

test("bloqueo de vacaciones y día no laborable", async () => {
  const d = futureWeekday(14, 5);
  await db.query(`INSERT INTO blocked_times (professional_id, kind, starts_at, ends_at, reason)
                  VALUES ($1, 'vacation', $2, $3, 'Vacaciones')`, [ana, sv(d, "00:00"), sv(d, "23:59")]);
  const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { phone: "7000-0015" });
  assert.equal(a.professional_id, bea, "Ana está de vacaciones");
  const domingo = futureWeekday(3, 0);
  const slots = await db.query(`SELECT * FROM available_slots($1, $2::date)`, [svc["corte-de-cabello"], domingo]);
  assert.equal(slots.rows.length, 0, "domingo cerrado");
});

test("13–14. Cancelar libera el horario", async () => {
  const d = futureWeekday(16, 1);
  const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { professional: ana, phone: "7000-0016" });
  assert.match(await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(d, "10:00"), "X", "7000-0017", ana, null, null]), /NO_AVAILABILITY/);
  await db.query(`SELECT cancel_appointment($1, 'Prueba', 'admin')`, [a.id]);
  const b = await book(svc["corte-de-cabello"], sv(d, "10:00"), { professional: ana, phone: "7000-0017" });
  assert.equal(b.professional_id, ana);
});

test("15–17. Reprogramar y cambiar duración individual: valida, libera el anterior y guarda historial", async () => {
  const d = futureWeekday(18, 2);
  const a = await book(svc["corte-de-cabello"], sv(d, "09:00"), { professional: ana, phone: "7000-0018" });
  const r = await one(db, `SELECT * FROM reschedule_appointment($1, $2, 90, NULL, 'admin:prueba')`, [a.id, sv(d, "14:00")]);
  assert.equal(new Date(r.starts_at).toISOString(), sv(d, "14:00"));
  assert.equal(r.duration_minutes, 90);
  assert.equal(new Date(r.ends_at).toISOString(), sv(d, "15:30"));
  const libre = await book(svc["corte-de-cabello"], sv(d, "09:00"), { professional: ana, phone: "7000-0019" });
  assert.ok(libre.id, "las 9:00 quedaron libres");
  const err = await errorOf(db, `SELECT reschedule_appointment($1, $2, NULL, NULL, 'admin')`, [a.id, sv(d, "09:00")]);
  assert.match(err, /NO_AVAILABILITY/, "no puede moverse encima de otra cita");
  const h = await db.query(`SELECT action, actor FROM appointment_history WHERE appointment_id = $1 ORDER BY id`, [a.id]);
  assert.deepEqual(h.rows.map((x) => x.action), ["created", "rescheduled"]);
  assert.equal(h.rows[1].actor, "admin:prueba");
});

test("marcar completada y no asistió", async () => {
  const d = futureWeekday(20, 3);
  const a = await book(svc["corte-de-cabello"], sv(d, "09:00"), { phone: "7000-0020" });
  const c = await one(db, `SELECT * FROM set_appointment_status($1, 'completed', 'admin')`, [a.id]);
  assert.equal(c.status, "completed");
  const b = await book(svc["corte-de-cabello"], sv(d, "11:00"), { phone: "7000-0021" });
  assert.equal((await one(db, `SELECT * FROM set_appointment_status($1, 'no_show', 'admin')`, [b.id])).status, "no_show");
  assert.match(await errorOf(db, `SELECT set_appointment_status($1, 'hacked', 'admin')`, [a.id]), /INVALID_STATUS/);
});

test("19–21. Notificaciones: confirmación + 24 h + 2 h al reservar", async () => {
  const d = futureWeekday(22, 4);
  const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { phone: "7000-0022" });
  const n = await db.query(`SELECT kind, status, scheduled_for, recipient FROM notifications WHERE appointment_id = $1 ORDER BY scheduled_for`, [a.id]);
  assert.deepEqual(n.rows.map((x) => x.kind), ["confirmation", "reminder_24h", "reminder_2h"]);
  assert.equal(new Date(n.rows[1].scheduled_for).toISOString(), new Date(Date.parse(sv(d, "10:00")) - 24 * 3600_000).toISOString());
  assert.equal(new Date(n.rows[2].scheduled_for).toISOString(), new Date(Date.parse(sv(d, "10:00")) - 2 * 3600_000).toISOString());
  assert.equal(n.rows[0].recipient, "50370000022");
});

test("22–23. Cancelar antes del recordatorio: no queda ningún recordatorio pendiente", async () => {
  const d = futureWeekday(24, 5);
  const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { phone: "7000-0023" });
  await db.query(`SELECT cancel_appointment($1, NULL, 'admin')`, [a.id]);
  const n = await db.query(`SELECT kind, status FROM notifications WHERE appointment_id = $1 ORDER BY created_at, kind`, [a.id]);
  const pend = n.rows.filter((x) => x.status === "pending").map((x) => x.kind);
  assert.deepEqual(pend, ["cancellation"], "solo queda pendiente el aviso de cancelación");
  for (const r of n.rows.filter((x) => x.kind.startsWith("reminder"))) assert.equal(r.status, "cancelled");
});

test("24–25. Reprogramar actualiza los recordatorios", async () => {
  const d = futureWeekday(26, 1);
  const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { phone: "7000-0024" });
  await db.query(`SELECT reschedule_appointment($1, $2, NULL, NULL, 'admin')`, [a.id, sv(d, "15:00")]);
  const pend = (await db.query(`SELECT kind, scheduled_for FROM notifications WHERE appointment_id = $1 AND status = 'pending' ORDER BY scheduled_for`, [a.id])).rows;
  // La confirmación aún no enviada se anula; queda el aviso de cambio y los nuevos recordatorios
  assert.deepEqual(pend.map((x) => x.kind), ["reschedule", "reminder_24h", "reminder_2h"]);
  const old = await one(db, `SELECT COUNT(*)::int AS n FROM notifications WHERE appointment_id = $1 AND status = 'cancelled' AND kind IN ('reminder_24h','reminder_2h')`, [a.id]);
  assert.equal(old.n, 2, "los recordatorios del horario anterior quedan cancelados");
  const r24 = pend.find((x) => x.kind === "reminder_24h");
  assert.equal(new Date(r24.scheduled_for).toISOString(), new Date(Date.parse(sv(d, "15:00")) - 24 * 3600_000).toISOString());
  assert.ok(pend.some((x) => x.kind === "reschedule"));
});

test("sin consentimiento de WhatsApp no se programa ningún aviso", async () => {
  const d = futureWeekday(23, 4);
  const a = await one(db, `SELECT * FROM book_appointment($1::uuid, $2::timestamptz, 'Sin Avisos', '7000-0040', NULL, NULL, NULL, 'web', 'prueba')`,
    [svc["corte-de-cabello"], sv(d, "11:00")]);
  const n = await one(db, `SELECT COUNT(*)::int AS n FROM notifications WHERE appointment_id = $1`, [a.id]);
  assert.equal(n.n, 0);
  const c = await one(db, `SELECT notify_whatsapp, whatsapp_consent_at FROM customers WHERE id = $1`, [a.customer_id]);
  assert.equal(c.notify_whatsapp, false);
  assert.equal(c.whatsapp_consent_at, null);
});

test("26. Sin envíos duplicados: un aviso vencido solo se toma una vez", async () => {
  const before = (await db.query(`SELECT * FROM claim_due_notifications(500)`)).rows;
  assert.ok(before.length > 0);
  assert.ok(before.every((x) => x.status === "sending" && x.attempts === 1));
  const again = (await db.query(`SELECT * FROM claim_due_notifications(500)`)).rows;
  assert.equal(again.length, 0, "la segunda toma no repite los mismos avisos");
  const future = await one(db, `SELECT COUNT(*)::int AS n FROM notifications WHERE status='sending' AND scheduled_for > NOW()`);
  assert.equal(future.n, 0, "los recordatorios futuros no se toman antes de tiempo");
});

test("doble envío del formulario (misma clave): una sola cita", async () => {
  const d = futureWeekday(28, 2);
  const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { phone: "7000-0025", key: "form-abc-123" });
  const b = await book(svc["corte-de-cabello"], sv(d, "10:00"), { phone: "7000-0025", key: "form-abc-123" });
  assert.equal(a.id, b.id);
  const n = await one(db, `SELECT COUNT(*)::int AS n FROM appointments WHERE idempotency_key = 'form-abc-123'`);
  assert.equal(n.n, 1);
});

test("14. Cliente único por teléfono aunque cambie el formato; conserva su historial", async () => {
  const d = futureWeekday(30, 3);
  const a = await book(svc["corte-de-cabello"], sv(d, "09:00"), { phone: "7123-4567", name: "María" });
  const b = await book(svc["corte-de-cabello"], sv(d, "15:00"), { phone: "+503 7123 4567", name: "Maria L." });
  assert.equal(a.customer_id, b.customer_id);
  const c = await one(db, `SELECT name, phone_normalized FROM customers WHERE id = $1`, [a.customer_id]);
  assert.equal(c.phone_normalized, "50371234567");
  assert.equal(c.name, "María", "no se sobrescribe el nombre registrado");
  const hist = await one(db, `SELECT COUNT(*)::int AS n FROM appointments WHERE customer_id = $1`, [a.customer_id]);
  assert.equal(hist.n, 2);
});

test("servicio sin duración predeterminada: no se reserva automáticamente", async () => {
  const err = await errorOf(db, BOOK, [svc["diseno-de-color"], sv(day2, "10:00"), "X", "7000-0026", null, null, null]);
  assert.match(err, /SERVICE_DURATION_NOT_SET/);
  const slots = await db.query(`SELECT * FROM available_slots($1, $2::date)`, [svc["diseno-de-color"], day2]);
  assert.equal(slots.rows.length, 0);
});

test("la predeterminada debe estar entre mínimo y máximo", async () => {
  const err = await errorOf(db, `UPDATE services SET duration_default_minutes = 300 WHERE slug = 'diseno-de-color'`);
  assert.match(err, /services_durations_valid/);
  await db.query(`UPDATE services SET duration_default_minutes = 210 WHERE slug = 'diseno-de-color'`);
  const a = await book(svc["diseno-de-color"], sv(futureWeekday(32, 4), "09:00"), { phone: "7000-0027" });
  assert.equal(new Date(a.ends_at).toISOString(), sv(futureWeekday(32, 4), "12:30"), "9:00 + 3h30 = 12:30");
});

test("validaciones del servidor: pasado, fuera de cuadrícula, teléfono, duración pública", async () => {
  const ayer = new Date(Date.now() - 86400_000).toISOString();
  assert.match(await errorOf(db, BOOK, [svc["corte-de-cabello"], ayer, "X", "7000-0028", null, null, null]), /SLOT_IN_PAST/);
  assert.match(await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(day2, "10:10"), "X", "7000-0028", null, null, null]), /SLOT_NOT_ON_GRID/);
  assert.match(await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(day2, "16:00"), "X", "abc", null, null, null]), /INVALID_PHONE/);
  assert.match(await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(day2, "16:00"), "X", "7000-0028", null, 15, null]), /INVALID_DURATION/,
    "el cliente no puede elegir una duración menor");
  const lejos = new Date(Date.now() + 400 * 86400_000).toISOString().slice(0, 10);
  assert.match(await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(lejos, "10:00"), "X", "7000-0028", null, null, null]), /SLOT_TOO_FAR/);
});

test("el administrador puede crear citas manuales con duración propia", async () => {
  const d = futureWeekday(34, 5);
  const a = await bookAdmin(svc["corte-de-cabello"], sv(d, "10:15"), { duration: 75, professional: bea });
  assert.equal(a.source, "admin");
  assert.equal(a.duration_minutes, 75);
});

test("profesional inactivo no recibe citas", async () => {
  const d = futureWeekday(36, 1);
  await db.query(`UPDATE professionals SET active = FALSE WHERE id = $1`, [bea]);
  const err = await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(d, "10:00"), "X", "7000-0029", bea, null, null]);
  assert.match(err, /NO_AVAILABILITY/);
  await db.query(`UPDATE professionals SET active = TRUE WHERE id = $1`, [bea]);
});

test("concurrencia: la base rechaza cualquier cruce aunque se salte la función (restricción EXCLUDE)", async () => {
  const d = futureWeekday(38, 2);
  const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { professional: ana, phone: "7000-0030" });
  const err = await errorOf(db, `
    INSERT INTO appointments (name, phone, service, status, professional_id, service_id, duration_minutes,
                              buffer_minutes, starts_at, ends_at, blocked_until)
    VALUES ('Intrusa', '70000031', 'Corte de Cabello', 'confirmed', $1, $2, 60, 0, $3, $4, $4)`,
    [ana, svc["corte-de-cabello"], sv(d, "10:30"), sv(d, "11:30")]);
  assert.match(err, /appointments_no_overlap/);
  assert.ok(a.id);
});

test("tiempo de preparación/limpieza separa citas consecutivas", async () => {
  const d = futureWeekday(40, 3);
  await db.query(`UPDATE services SET buffer_minutes = 15 WHERE slug = 'ondas-perfectas'`);
  const a = await book(svc["ondas-perfectas"], sv(d, "09:00"), { professional: ana, phone: "7000-0032" });
  assert.equal(new Date(a.blocked_until).toISOString(), sv(d, "10:15"));
  const err = await errorOf(db, BOOK, [svc["corte-de-cabello"], sv(d, "10:00"), "X", "7000-0033", ana, null, null]);
  assert.match(err, /NO_AVAILABILITY/, "10:00 cae en la limpieza");
  await db.query(`UPDATE services SET buffer_minutes = 0 WHERE slug = 'ondas-perfectas'`);
});

test("límite de solicitudes compartido", async () => {
  const res = [];
  for (let i = 0; i < 4; i++) res.push((await one(db, `SELECT hit_rate_limit('t:1', 3, 60) AS ok`)).ok);
  assert.deepEqual(res, [true, true, true, false]);
});

test("permisos: el rol público no puede leer citas ni clientes", async () => {
  for (const t of ["appointments", "customers", "staff_users", "notifications"]) {
    const r = await one(db, `SELECT has_table_privilege('anon', $1, 'SELECT') AS can`, [t]);
    assert.equal(r.can, false, `anon no debe leer ${t}`);
  }
  const r = await one(db, `SELECT has_function_privilege('anon', 'book_appointment(uuid,timestamptz,text,text,uuid,integer,text,text,text,text,text,boolean,boolean)', 'EXECUTE') AS can`);
  assert.equal(r.can, false);
});

test("rol agenda_app (mínimo privilegio, RLS forzado): puede operar toda la agenda", async () => {
  const d = futureWeekday(42, 4);
  await db.exec(`SET ROLE agenda_app`);
  try {
    const a = await book(svc["corte-de-cabello"], sv(d, "10:00"), { phone: "7000-0050" });
    assert.equal(a.status, "confirmed");
    const r = await one(db, `SELECT * FROM reschedule_appointment($1, $2, NULL, NULL, 'admin')`, [a.id, sv(d, "11:00")]);
    assert.equal(new Date(r.starts_at).toISOString(), sv(d, "11:00"));
    await db.query(`SELECT cancel_appointment($1, NULL, 'admin')`, [a.id]);
    const slots = await db.query(`SELECT * FROM available_slots($1, $2::date)`, [svc["corte-de-cabello"], d]);
    assert.ok(slots.rows.length > 0);
    assert.ok((await db.query(`SELECT * FROM claim_due_notifications(5)`)).rows.length >= 0);
    assert.equal((await one(db, `SELECT hit_rate_limit('rol:1', 5, 60) AS ok`)).ok, true);
    await db.query(`INSERT INTO staff_sessions (user_id, token_hash, expires_at)
                    SELECT id, md5(random()::text), NOW() + INTERVAL '1 hour' FROM staff_users LIMIT 1`);
    await db.query(`INSERT INTO integration_nonces (nonce) VALUES (md5(random()::text))`);
    const c = await one(db, `SELECT COUNT(*)::int AS n FROM customers`);
    assert.ok(c.n > 0, "lee clientes con RLS forzado");
  } finally {
    await db.exec(`RESET ROLE`);
  }
});

test("rol anon no puede ejecutar el motor ni leer datos aunque RLS esté activo", async () => {
  await db.exec(`SET ROLE anon`);
  try {
    assert.match(await errorOf(db, `SELECT * FROM appointments LIMIT 1`), /permission denied/);
    assert.match(await errorOf(db, `SELECT * FROM customers LIMIT 1`), /permission denied/);
    assert.match(await errorOf(db, `SELECT cancel_appointment(gen_random_uuid(), NULL, 'x')`), /permission denied/);
  } finally {
    await db.exec(`RESET ROLE`);
  }
});
