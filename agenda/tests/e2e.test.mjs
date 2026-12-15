// Pruebas de punta a punta contra la app de agenda en ejecución + base local.
//   1) npm run db:local      2) npm run dev      3) AGENDA_E2E_URL=http://localhost:3200 npm test
// Lee los secretos de prueba de agenda/.env.local y la contraseña de agenda/.local-db/credenciales.txt.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.AGENDA_E2E_URL;
const here = path.dirname(fileURLToPath(import.meta.url));
const skip = !BASE && "define AGENDA_E2E_URL para ejecutar las pruebas de punta a punta";

const env = Object.fromEntries((() => { try { return readFileSync(path.join(here, "../.env.local"), "utf8"); } catch { return ""; } })()
  .split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const creds = (() => { try { return readFileSync(path.join(here, "../.local-db/credenciales.txt"), "utf8"); } catch { return ""; } })();
const ADMIN_PW = creds.match(/contraseña: (.+)/)?.[1]?.trim();
let ADMIN_TOTP = null; // secreto de la verificación en dos pasos del admin de prueba (se activa en before)

// Preparación de escenarios en la base local (simular inactividad, etc.) por el canal de
// control de scripts/local-db.mjs: la base de pruebas solo admite una conexión, que usa la app.
const CONTROL = `http://127.0.0.1:${Number(new URL(env.DATABASE_URL ?? "postgres://x@127.0.0.1:54330/p").port) + 1}`;
async function dbq(sqlText, params = []) {
  const token = readFileSync(path.join(here, "../.local-db/control-token"), "utf8").trim();
  const r = await fetch(CONTROL, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ sql: sqlText, params }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
  return d.rows;
}
/** El límite de 10 inicios de sesión por IP cada 15 min se comparte entre todas las pruebas (misma IP):
 *  se reinicia antes de cada inicio de sesión para que una prueba no afecte a la siguiente. */
const resetLoginLimit = () => dbq(`DELETE FROM rate_limits WHERE key LIKE 'login-ip:%'`);

// ── Cliente firmado (como el sitio público) ──
async function signed(method, rawPath, body, opts = {}) {
  // Igual que el sitio: se firma la ruta ya normalizada por el analizador de URL
  const u = new URL(rawPath, BASE); const sp = new URLSearchParams(u.search); sp.sort();
  const pathQ = u.pathname + (sp.toString() ? `?${sp}` : "");
  const ts = String(opts.ts ?? Math.floor(Date.now() / 1000));
  const nonce = opts.nonce ?? randomBytes(16).toString("hex");
  const raw = body === undefined ? "" : JSON.stringify(body);
  const bodyHash = createHash("sha256").update(raw).digest("hex");
  const sig = opts.sig ?? createHmac("sha256", opts.secret ?? env.AGENDA_API_SECRET).update(`${ts}.${nonce}.${method}.${pathQ}.${bodyHash}`).digest("hex");
  const res = await fetch(BASE + rawPath, { method, body: raw || undefined, headers: {
    "Content-Type": "application/json", "X-Aure-Timestamp": ts, "X-Aure-Nonce": nonce, "X-Aure-Signature": sig,
    "X-Aure-Client": opts.client ?? createHash("sha256").update("e2e-" + (opts.clientSeed ?? "a")).digest("hex").slice(0, 32) } });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

// ── Sesión del panel ──
class Session {
  cookie = "";
  async req(method, p, body, origin = BASE) {
    const res = await fetch(BASE + p, { method, redirect: "manual", body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json", Origin: origin, Cookie: this.cookie } });
    const set = res.headers.get("set-cookie");
    if (set) { this.cookie = set.split(";")[0]; this.lastSetCookie = set; }
    return { status: res.status, data: await res.json().catch(() => ({})), headers: res.headers };
  }
  async login(username, password, code, { keepLimit = false } = {}) {
    if (!keepLimit) await resetLoginLimit();
    return this.req("POST", "/api/auth/login", { username, password, ...(code ? { code } : {}) });
  }
  /** Admin de prueba: contraseña + código de la app */
  async loginAdmin() {
    const r = await this.login("admin.local", ADMIN_PW);
    if (r.data.mfa_required) return this.login("admin.local", ADMIN_PW, totp(ADMIN_TOTP));
    return r;
  }
}

/** Próximo día laborable (lunes a sábado) a `n` días o más, AAAA-MM-DD en El Salvador */
function nextWorkday(n, weekday) {
  const d = new Date(Date.now() - 6 * 3600_000); d.setUTCDate(d.getUTCDate() + n);
  while (weekday !== undefined ? d.getUTCDay() !== weekday : d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const at = (date, hhmm) => new Date(`${date}T${hhmm}:00-06:00`).toISOString();
const key = () => randomBytes(16).toString("hex");

const admin = new Session();
let pros = [];

before(async () => {
  if (skip) return;
  assert.ok(ADMIN_PW, "falta .local-db/credenciales.txt (ejecuta npm run db:local)");
  const r = await admin.login("admin.local", ADMIN_PW);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(!r.data.mfa_required, "la base local debe ser nueva: reinicia npm run db:local antes de las pruebas");
  // Administración sin verificación en dos pasos: no ve nada hasta activarla
  const blocked = await admin.req("GET", "/api/admin/professionals");
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.code, "MFA_SETUP_REQUIRED");
  const me = await admin.req("GET", "/api/auth/me");
  assert.equal(me.data.mfa_setup_required, true);
  const setup = await admin.req("GET", "/api/auth/mfa");
  ADMIN_TOTP = setup.data.secret;
  const on = await admin.req("POST", "/api/auth/mfa", { code: totp(ADMIN_TOTP) });
  assert.equal(on.status, 200);
  assert.equal(on.data.recovery_codes.length, 10);
  globalThis.__adminRecovery = on.data.recovery_codes;
  pros = (await admin.req("GET", "/api/admin/professionals")).data.professionals;
});

test("API firmada: catálogo con los 8 servicios y cuáles se reservan en línea", { skip }, async () => {
  const r = await signed("GET", "/api/v1/services");
  assert.equal(r.status, 200);
  assert.equal(r.data.services.length, 8);
  const tinte = r.data.services.find((s) => s.slug === "tinte-de-cabello");
  assert.equal(tinte.price, "Desde $49.90");
  assert.equal(tinte.bookable, true);
  assert.equal(r.data.services.find((s) => s.slug === "diseno-de-color").bookable, false, "sin duración predeterminada");
});

test("seguridad: sin firma, firma falsa, vencida o repetida → rechazada", { skip }, async () => {
  assert.equal((await fetch(BASE + "/api/v1/services")).status, 401);
  assert.equal((await signed("GET", "/api/v1/services", undefined, { sig: "a".repeat(64) })).status, 401);
  assert.equal((await signed("GET", "/api/v1/services", undefined, { secret: "x".repeat(40) })).status, 401);
  assert.equal((await signed("GET", "/api/v1/services", undefined, { ts: Math.floor(Date.now() / 1000) - 900 })).status, 401);
  const nonce = randomBytes(16).toString("hex");
  assert.equal((await signed("GET", "/api/v1/services", undefined, { nonce })).status, 200);
  assert.equal((await signed("GET", "/api/v1/services", undefined, { nonce })).status, 409, "repetición bloqueada");
});

test("reserva completa: disponibilidad real → confirmar → bloqueo del horario", { skip }, async () => {
  const day = nextWorkday(4, 2);
  const dates = await signed("GET", `/api/v1/availability/dates?service=tinte-de-cabello&from=${day}&days=7`);
  assert.equal(dates.status, 200);
  assert.ok(dates.data.dates.find((d) => d.date === day).available);

  const av = await signed("GET", `/api/v1/availability?service=tinte-de-cabello&date=${day}`);
  assert.equal(av.data.duration_minutes, 150);
  const nine = av.data.slots.find((s) => s.starts_at === at(day, "09:00"));
  assert.ok(nine, "9:00 disponible");
  assert.equal(nine.ends_at, at(day, "11:30"), "9:00 + 2 h 30 min");
  assert.equal(nine.professionals, 2);

  const k = key();
  const b = await signed("POST", "/api/v1/bookings", { service: "tinte-de-cabello", starts_at: at(day, "09:00"),
    name: "Prueba E2E", phone: "7111-2222", idempotency_key: k, whatsapp_consent: true });
  assert.equal(b.status, 201, JSON.stringify(b.data));
  assert.equal(b.data.booking.status, "pending", "entra como solicitud");
  assert.equal(b.data.booking.ends_at, at(day, "11:30"));
  assert.match(b.data.booking.code, /^[0-9A-F]{10}$/);

  // Doble envío del mismo formulario → misma reserva
  const again = await signed("POST", "/api/v1/bookings", { service: "tinte-de-cabello", starts_at: at(day, "09:00"),
    name: "Prueba E2E", phone: "7111-2222", idempotency_key: k, whatsapp_consent: true });
  assert.equal(again.data.booking.code, b.data.booking.code);

  // Ahora 9:00 tiene una profesional menos
  const av2 = await signed("GET", `/api/v1/availability?service=tinte-de-cabello&date=${day}`);
  assert.equal(av2.data.slots.find((s) => s.starts_at === at(day, "09:00")).professionals, 1);

  // Consultar la reserva: solo con código + teléfono correcto (sin IDOR)
  const ok = await signed("GET", `/api/v1/bookings/${b.data.booking.code}?phone=71112222`);
  assert.equal(ok.status, 200);
  const wrong = await signed("GET", `/api/v1/bookings/${b.data.booking.code}?phone=79999999`);
  assert.equal(wrong.status, 404, "otro teléfono no puede ver la cita");
});

test("dos clientas al mismo tiempo por el último lugar: solo una confirma", { skip }, async () => {
  const day = nextWorkday(5, 3);
  const body = (n) => ({ service: "corte-de-cabello", starts_at: at(day, "10:00"), name: `Concurrente ${n}`, phone: `7333-000${n}`, idempotency_key: key(), whatsapp_consent: false });
  const results = await Promise.all([1, 2, 3].map((n) => signed("POST", "/api/v1/bookings", body(n), { clientSeed: `c${n}` })));
  const ok = results.filter((r) => r.status === 201).length, conflict = results.filter((r) => r.status === 409).length;
  assert.equal(ok, 2, "dos profesionales libres = dos reservas");
  assert.equal(conflict, 1, "la tercera se rechaza");
  const pids = new Set();
  const cal = await admin.req("GET", `/api/admin/calendar?from=${day}&to=${day}`);
  for (const a of cal.data.appointments.filter((x) => x.starts_at === at(day, "10:00") && x.status === "pending")) pids.add(a.professional_id);
  assert.equal(pids.size, 2, "repartidas entre las dos profesionales");
});

test("solicitudes: confirmar avisa si choca; rechazar libera la hora; doble envío no la reabre", { skip }, async () => {
  const day = nextWorkday(12, 2);
  const book = (n, k = key()) => signed("POST", "/api/v1/bookings", { service: "corte-de-cabello", starts_at: at(day, "10:00"),
    name: `Solicitud ${n}`, phone: `7444-000${n}`, idempotency_key: k, whatsapp_consent: true }, { clientSeed: `sol${n}` });
  const ids = async () => (await admin.req("GET", `/api/admin/calendar?from=${day}&to=${day}`)).data.appointments;
  const patch = (id, body) => admin.req("PATCH", `/api/admin/appointments/${id}`, body);
  const k1 = key();
  assert.equal((await book(1, k1)).data.booking.status, "pending");
  const first = (await ids()).find((a) => a.customer_name === "Solicitud 1");
  assert.equal((await admin.req("GET", `/api/admin/appointments/${first.id}`)).data.notifications.length, 0, "sin avisos antes de confirmar");
  assert.equal((await patch(first.id, { action: "status", status: "confirmed" })).status, 400, "no se salta el aviso de choque");

  // Sin choque: confirma directo y entonces programa los avisos
  assert.equal((await patch(first.id, { action: "confirm" })).status, 200);
  const d1 = (await admin.req("GET", `/api/admin/appointments/${first.id}`)).data;
  assert.equal(d1.appointment.status, "confirmed");
  assert.ok(d1.notifications.some((n) => n.kind === "confirmation"));
  assert.equal((await patch(first.id, { action: "confirm" })).status, 409, "ya atendida");
  assert.equal((await book(1, k1)).data.booking.status, "confirmed", "el doble envío no la vuelve pendiente");

  // Segunda a la misma hora (la otra profesional): avisa antes de confirmar
  assert.equal((await book(2)).status, 201);
  const second = (await ids()).find((a) => a.customer_name === "Solicitud 2");
  const warn = await patch(second.id, { action: "confirm" });
  assert.equal(warn.status, 409);
  assert.equal(warn.data.code, "CONFLICT");
  assert.equal(warn.data.conflicts[0].label, "Solicitud 1");
  assert.equal(warn.data.conflicts[0].same_professional, false);
  assert.equal((await admin.req("GET", `/api/admin/appointments/${second.id}`)).data.appointment.status, "pending", "sigue sin confirmar");

  // Cupo lleno con 2 profesionales; al rechazar vuelve a haber lugar
  assert.equal((await book(3)).status, 409);
  assert.equal((await patch(second.id, { action: "reject", reason: "Prueba" })).status, 200);
  assert.equal((await patch(second.id, { action: "reject" })).status, 409);
  assert.equal((await book(4)).status, 201);
  const fourth = (await ids()).find((a) => a.customer_name === "Solicitud 4");
  assert.equal((await patch(fourth.id, { action: "confirm", force: true })).status, 200, "confirmar de todos modos");
});

test("solicitud por WhatsApp: llega sin profesional, pendiente, y se confirma o rechaza en el panel", { skip }, async () => {
  const day = nextWorkday(14, 4);
  const send = (n, hhmm, k = key()) => signed("POST", "/api/v1/requests", { service: "Diseño de Color", starts_at: at(day, hhmm),
    name: `WA ${n}`, phone: `7666-000${n}`, idempotency_key: k }, { clientSeed: `wa${n}` });
  const k = key();
  const r = await send(1, "09:30", k);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.request.status, "pending");
  assert.equal((await send(1, "09:30", k)).data.request.code, r.data.request.code, "doble envío: una sola solicitud");
  assert.equal((await send(2, "10:00")).status, 201);
  assert.equal((await signed("POST", "/api/v1/requests", { service: "No existe", starts_at: at(day, "09:00"), name: "X", phone: "7666-0009", idempotency_key: key() })).status, 404);
  const pend = (await admin.req("GET", `/api/admin/appointments?status=pending&from=${day}&to=${day}`)).data.appointments.filter((a) => a.customer_name.startsWith("WA "));
  assert.equal(pend.length, 2);
  assert.ok(pend.every((a) => a.professional_id === null));
  const [one, two] = pend.sort((x, y) => x.starts_at.localeCompare(y.starts_at));
  assert.equal((await admin.req("PATCH", `/api/admin/appointments/${one.id}`, { action: "confirm" })).status, 409, "se cruza con la otra solicitud");
  assert.equal((await admin.req("PATCH", `/api/admin/appointments/${two.id}`, { action: "reject" })).status, 200);
  assert.equal((await admin.req("PATCH", `/api/admin/appointments/${one.id}`, { action: "confirm" })).status, 200);
});

test("validación del servidor e inyección: datos inválidos, SQL y HTML", { skip }, async () => {
  const day = nextWorkday(6, 4);
  const bad = await signed("POST", "/api/v1/bookings", { service: "tinte-de-cabello", starts_at: at(day, "09:00"), name: "", phone: "abc", idempotency_key: key() });
  assert.equal(bad.status, 400);
  const sqli = await signed("GET", `/api/v1/availability?service=${encodeURIComponent("x' OR '1'='1")}&date=${day}`);
  assert.equal(sqli.status, 400);
  const xss = await signed("POST", "/api/v1/bookings", { service: "corte-de-cabello", starts_at: at(day, "15:00"),
    name: "<img src=x onerror=alert(1)>", phone: "7444-5555", idempotency_key: key(), whatsapp_consent: false });
  assert.equal(xss.status, 201, "se guarda como texto");
  const found = await admin.req("GET", `/api/admin/appointments?q=${encodeURIComponent("onerror")}&from=${day}&to=${day}`);
  assert.equal(found.data.appointments[0].customer_name, "<img src=x onerror=alert(1)>", "se devuelve como dato JSON; React lo muestra como texto");
  const q = await admin.req("GET", `/api/admin/appointments?q=${encodeURIComponent("'; DROP TABLE appointments; --")}`);
  assert.equal(q.status, 200);
  assert.ok((await admin.req("GET", "/api/admin/appointments")).data.appointments.length > 0, "la tabla sigue ahí");
});

test("sesión: cookie segura, sin sesión 401, cerrar sesión invalida el token", { skip }, async () => {
  const s = new Session();
  const r = await s.loginAdmin();
  assert.equal(r.status, 200);
  assert.match(s.lastSetCookie, /HttpOnly/i);
  assert.match(s.lastSetCookie, /SameSite=strict/i);
  assert.equal((await s.req("GET", "/api/admin/calendar?from=2030-01-01&to=2030-01-01")).status, 200);
  const stolen = s.cookie;
  await s.req("POST", "/api/auth/logout");
  const reuse = await fetch(BASE + "/api/admin/appointments", { headers: { Cookie: stolen } });
  assert.equal(reuse.status, 401, "el token anterior ya no sirve");
  assert.equal((await fetch(BASE + "/api/admin/appointments")).status, 401);
});

test("CSRF: acciones desde otro origen rechazadas", { skip }, async () => {
  const r = await admin.req("POST", "/api/admin/blocks", { kind: "block", starts_at: at(nextWorkday(9), "09:00"), ends_at: at(nextWorkday(9), "10:00") }, "https://evil.example");
  assert.equal(r.status, 403);
});

test("fuerza bruta: 5 contraseñas erróneas bloquean la cuenta", { skip }, async () => {
  const u = `victima.${Date.now() % 100000}`;
  assert.equal((await admin.req("POST", "/api/admin/users", { username: u, display_name: "Víctima", role: "admin", password: "clave-segura-12345" })).status, 201);
  const s = new Session();
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await s.login(u, "incorrecta-" + i)).status);
  assert.deepEqual(codes.slice(0, 5), [401, 401, 401, 401, 401]);
  assert.equal(codes[5], 423, "bloqueada");
  assert.equal((await s.login(u, "clave-segura-12345")).status, 423, "ni con la correcta mientras dura el bloqueo");
});

test("roles: una profesional solo ve sus citas y no administra", { skip }, async () => {
  const [ana] = pros.filter((p) => p.name.startsWith("Ana"));
  const u = `ana.${Date.now() % 100000}`;
  assert.equal((await admin.req("POST", "/api/admin/users", { username: u, display_name: "Ana", role: "professional", professional_id: ana.id, password: "clave-ana-123456" })).status, 201);
  const s = new Session();
  assert.equal((await s.login(u, "clave-ana-123456")).status, 200);
  const day = nextWorkday(5, 3);
  const mine = (await s.req("GET", `/api/admin/calendar?from=${day}&to=${day}`)).data.appointments;
  assert.ok(mine.length > 0 && mine.every((a) => a.professional_id === ana.id), "solo las de Ana");
  for (const [m, p, b] of [["GET", "/api/admin/customers"], ["GET", "/api/admin/users"], ["POST", "/api/admin/services", { name: "X" }],
    ["PATCH", `/api/admin/professionals/${ana.id}`, { active: false }], ["GET", "/api/admin/notifications"]]) {
    assert.equal((await s.req(m, p, b)).status, 403, `${m} ${p}`);
  }
  const other = (await admin.req("GET", `/api/admin/calendar?from=${day}&to=${day}`)).data.appointments.find((a) => a.professional_id !== ana.id);
  assert.equal((await s.req("GET", `/api/admin/appointments/${other.id}`)).status, 404, "no ve citas ajenas");
  assert.equal((await s.req("PATCH", `/api/admin/appointments/${other.id}`, { action: "status", status: "completed" })).status, 404);
  const own = mine[0];
  assert.equal((await s.req("PATCH", `/api/admin/appointments/${own.id}`, { action: "cancel" })).status, 403, "cancelar es de administración");
  assert.equal((await s.req("PATCH", `/api/admin/appointments/${own.id}`, { action: "status", status: "completed" })).status, 200);
});

test("administración: reprogramar, cambiar duración y profesional, cancelar libera, historial", { skip }, async () => {
  const day = nextWorkday(8, 5);
  const services = (await admin.req("GET", "/api/admin/services")).data.services;
  const corte = services.find((s) => s.slug === "corte-de-cabello");
  const [ana, bea] = [pros.find((p) => p.name.startsWith("Ana")), pros.find((p) => p.name.startsWith("Bea"))];
  const c = await admin.req("POST", "/api/admin/appointments", { service_id: corte.id, starts_at: at(day, "09:00"), professional_id: ana.id,
    name: "Manual", phone: "7555-6666", whatsapp_consent: true });
  assert.equal(c.status, 201, JSON.stringify(c.data));
  const id = c.data.id;
  const r = await admin.req("PATCH", `/api/admin/appointments/${id}`, { action: "reschedule", starts_at: at(day, "15:00"), duration_minutes: 90, professional_id: bea.id });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.appointment.duration_minutes, 90);
  assert.equal(r.data.appointment.professional_id, bea.id);
  const d = await admin.req("GET", `/api/admin/appointments/${id}`);
  assert.deepEqual(d.data.history.map((h) => h.action), ["created", "rescheduled"]);
  assert.ok(d.data.history[1].actor.startsWith("admin:"));
  assert.ok(d.data.notifications.some((n) => n.kind === "reschedule" && n.status === "pending"));
  // Cancelar libera el horario de Bea a las 15:00
  assert.equal((await admin.req("PATCH", `/api/admin/appointments/${id}`, { action: "cancel", reason: "Prueba" })).status, 200);
  const slots = (await admin.req("GET", `/api/admin/availability?service=${corte.id}&date=${day}&professional=${bea.id}`)).data.slots;
  assert.ok(slots.some((s) => s.starts_at === at(day, "15:00")), "15:00 libre otra vez");
  const n = (await admin.req("GET", `/api/admin/appointments/${id}`)).data.notifications;
  assert.ok(!n.some((x) => x.kind.startsWith("reminder") && x.status === "pending"), "sin recordatorios pendientes");
});

test("catálogo: duración predeterminada fuera de rango rechazada; cambiarla no altera citas", { skip }, async () => {
  const s = (await admin.req("GET", "/api/admin/services")).data.services.find((x) => x.slug === "tinte-de-cabello");
  assert.equal((await admin.req("PATCH", `/api/admin/services/${s.id}`, { duration_default_minutes: 200 })).status, 400);
  const before = (await admin.req("GET", "/api/admin/appointments?q=Prueba%20E2E")).data.appointments[0];
  assert.equal((await admin.req("PATCH", `/api/admin/services/${s.id}`, { duration_default_minutes: 165 })).status, 200);
  const after = (await admin.req("GET", "/api/admin/appointments?q=Prueba%20E2E")).data.appointments[0];
  assert.equal(after.duration_minutes, before.duration_minutes);
  assert.equal(after.duration_minutes, 150);
  await admin.req("PATCH", `/api/admin/services/${s.id}`, { duration_default_minutes: 150 });
});

test("bloqueo con citas existentes avisa antes de crearse", { skip }, async () => {
  const day = nextWorkday(4, 2);
  const r = await admin.req("POST", "/api/admin/blocks", { kind: "holiday", starts_at: at(day, "00:00"), ends_at: at(day, "23:59") });
  assert.equal(r.status, 409);
  assert.ok(r.data.conflicts.length >= 1);
});

test("avisos: sin WhatsApp configurado quedan en cola, nada se marca enviado", { skip }, async () => {
  const cron = await fetch(BASE + "/api/cron/notifications", { headers: { Authorization: `Bearer ${env.CRON_SECRET}` } });
  const r = await cron.json();
  assert.equal(cron.status, 200);
  assert.equal(r.configured, false);
  assert.equal(r.sent, 0);
  assert.ok(r.due >= 1, "hay confirmaciones vencidas esperando");
  assert.equal((await fetch(BASE + "/api/cron/notifications")).status, 401, "sin secreto no corre");
  const n = (await admin.req("GET", "/api/admin/notifications")).data;
  assert.ok(!n.notifications.some((x) => x.status === "sent"));
});

test("cabeceras de seguridad en la agenda", { skip }, async () => {
  const res = await fetch(BASE + "/login");
  for (const h of ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy", "x-robots-tag"]) {
    assert.ok(res.headers.get(h), `falta ${h}`);
  }
  assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(res.headers.get("x-powered-by"), null);
});

// TOTP (RFC 6238) para la prueba de verificación en dos pasos
function totp(secretB32, t = Date.now()) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, val = 0; const out = [];
  for (const c of secretB32) { val = (val << 5) | A.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(t / 30_000)));
  const h = createHmac("sha1", Buffer.from(out)).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000).padStart(6, "0");
}

test("verificación en dos pasos: activar, exigir código, rechazar código falso", { skip }, async () => {
  const u = `mfa.${Date.now() % 100000}`, pw = "clave-mfa-123456";
  assert.equal((await admin.req("POST", "/api/admin/users", { username: u, display_name: "MFA", role: "admin", password: pw })).status, 201);
  const s = new Session();
  assert.equal((await s.login(u, pw)).status, 200);
  const setup = await s.req("GET", "/api/auth/mfa");
  assert.equal(setup.status, 200);
  assert.match(setup.data.secret, /^[A-Z2-7]{32}$/);
  assert.equal((await s.req("POST", "/api/auth/mfa", { code: "000000" })).status, 400, "código falso no activa");
  assert.equal((await s.req("POST", "/api/auth/mfa", { code: totp(setup.data.secret) })).status, 200);
  await s.req("POST", "/api/auth/logout");

  const s2 = new Session();
  const step1 = await s2.login(u, pw);
  assert.equal(step1.status, 200);
  assert.equal(step1.data.mfa_required, true, "con contraseña sola no entra");
  assert.equal((await s2.req("GET", "/api/admin/appointments")).status, 401, "sin código no hay sesión");
  assert.equal((await s2.login(u, pw, "123456")).status, 401, "código incorrecto");
  const ok = await s2.login(u, pw, totp(setup.data.secret));
  assert.equal(ok.status, 200);
  assert.equal((await s2.req("GET", "/api/admin/appointments")).status, 200);
});

test("acceso privado: la administración exige verificación en dos pasos y no puede desactivarla", { skip }, async () => {
  const s = new Session();
  const r = await s.login("admin.local", ADMIN_PW);
  assert.equal(r.data.mfa_required, true, "con contraseña sola no entra");
  assert.equal((await s.req("GET", "/api/admin/calendar?from=2030-01-01&to=2030-01-01")).status, 401);
  assert.equal((await s.loginAdmin()).status, 200);
  assert.equal((await s.req("DELETE", "/api/auth/mfa", { password: ADMIN_PW })).status, 400, "obligatoria para administración");
});

test("acceso con correo electrónico en lugar del usuario", { skip }, async () => {
  const u = `correo.${Date.now() % 100000}`, mail = `${u}@ejemplo.test`, pw = "clave-correo-12345";
  const [pro] = pros;
  assert.equal((await admin.req("POST", "/api/admin/users", { username: u, display_name: "Correo", email: mail, role: "professional", professional_id: pro.id, password: pw })).status, 201);
  const s = new Session();
  assert.equal((await s.login(mail.toUpperCase(), pw)).status, 200, "el correo no distingue mayúsculas");
  assert.equal((await s.req("GET", "/api/auth/me")).data.user.username, u);
  assert.equal((await s.login("noexiste@ejemplo.test", pw)).status, 401);
});

test("códigos de recuperación: entran una sola vez", { skip }, async () => {
  const [code] = globalThis.__adminRecovery;
  const s = new Session();
  assert.equal((await s.login("admin.local", ADMIN_PW)).data.mfa_required, true);
  assert.equal((await s.login("admin.local", ADMIN_PW, code)).status, 200, "el código de recuperación sirve");
  const again = new Session();
  assert.equal((await again.login("admin.local", ADMIN_PW, code)).status, 401, "el mismo código ya no sirve");
  assert.equal((await s.req("GET", "/api/auth/recovery-codes")).data.remaining, 9);
});

test("inactividad: una sesión sin uso por más de 30 min se cierra en el servidor", { skip }, async () => {
  const s = new Session();
  assert.equal((await s.loginAdmin()).status, 200);
  assert.equal((await s.req("GET", "/api/admin/appointments")).status, 200);
  const token = decodeURIComponent(s.cookie.split("=")[1]);
  const hash = createHash("sha256").update(token).digest("hex");
  await dbq(`UPDATE staff_sessions SET last_seen_at = NOW() - INTERVAL '31 minutes' WHERE token_hash = $1`, [hash]);
  assert.equal((await s.req("GET", "/api/admin/appointments")).status, 401, "expirada por inactividad");
  const [row] = await dbq(`SELECT revoked_at FROM staff_sessions WHERE token_hash = $1`, [hash]);
  assert.ok(row.revoked_at, "quedó revocada en la base");
});

test("revocar sesiones: cerrar las demás deja fuera a los otros dispositivos", { skip }, async () => {
  const a = new Session(), b = new Session();
  assert.equal((await a.loginAdmin()).status, 200);
  assert.equal((await b.loginAdmin()).status, 200);
  const list = await a.req("GET", "/api/auth/sessions");
  assert.ok(list.data.sessions.length >= 2 && list.data.sessions.some((x) => x.current));
  assert.ok((await a.req("DELETE", "/api/auth/sessions", { others: true })).data.revoked >= 1);
  assert.equal((await b.req("GET", "/api/admin/appointments")).status, 401, "el otro dispositivo quedó fuera");
  assert.equal((await a.req("GET", "/api/admin/appointments")).status, 200, "la actual sigue");
});

test("registro de accesos: inicios, fallos, expiraciones y códigos quedan registrados", { skip }, async () => {
  // sesión propia: la prueba anterior cerró las demás sesiones de la administración
  const s = new Session();
  assert.equal((await s.loginAdmin()).status, 200);
  const log = (await s.req("GET", "/api/admin/access-log")).data.log.map((l) => l.event);
  for (const e of ["login_success", "login_failed", "mfa_enabled", "recovery_code_used", "session_expired", "sessions_revoked", "logout"]) {
    assert.ok(log.includes(e), `falta ${e}`);
  }
});

test("límite por IP: más de 10 intentos en 15 min → 429", { skip }, async () => {
  await resetLoginLimit();
  const s = new Session();
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await s.login(`nadie${i}`, "x".repeat(12), undefined, { keepLimit: true })).status);
  assert.equal(codes[10], 429);
  await resetLoginLimit();
});
