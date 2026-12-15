# Agenda inteligente — AURÉ Beauty Lounge

**Fecha:** 3 de diciembre de 2026 · **Rama:** `agenda-sistema` (parte de `seguridad-auditoria`)

> Este documento describe lo implementado, cómo se probó y qué falta configurar.
> Nada de lo descrito está en producción hasta unir la rama y completar la §9.

---

## 1. Diagnóstico inicial

- El sitio (Next.js 16 en Vercel) **no guardaba reservas**: el formulario solo armaba un mensaje de WhatsApp con 14 horarios fijos, sin comprobar disponibilidad ni duración.
- Existían tablas `appointments` y `services` (migración 001) pero sin profesionales, duraciones, horarios ni historial. El panel `/admin` era el de la auditoría de seguridad.
- **El proyecto de Supabase ya no existe** (su dirección no resuelve). Hace falta crear uno nuevo (ver §9).
- No había Docker ni PostgreSQL en el equipo: las pruebas usan **PGlite** (PostgreSQL 17 real, en memoria).

## 2. Arquitectura

```
 Clienta ──► Sitio público (aurebeautylounge.sivariasv.com, Next.js)
               │  /api/reservas/*  (valida, limita, firma con HMAC)
               ▼
            Agenda (agenda.aurebeautylounge.sivariasv.com, Next.js, proyecto Vercel aparte)
               │  /api/v1/*      API firmada para el sitio
               │  /api/admin/*   Panel (sesión del personal)
               │  /api/cron/notifications   cola de avisos
               ▼
            PostgreSQL (Supabase)  ◄── fuente única de verdad
               · book_appointment() + restricción EXCLUDE = sin cruces aunque reserven a la vez
               ▼
            WhatsApp Business Platform (Cloud API de Meta), plantillas aprobadas
```

- **El sitio no decide disponibilidad**: pide días y horas a la agenda, y al confirmar la agenda vuelve a comprobar todo dentro de una transacción.
- **Bloqueo inmediato y sin webhooks asíncronos**: la reserva se guarda en la misma solicitud. Si dos clientas piden el mismo hueco, la base solo acepta una por profesional (probado).
- **Sincronización**: el sitio no guarda copia de la agenda, así que toda consulta posterior refleja al instante reservas, cancelaciones y cambios. No hacen falta webhooks de sincronización.
- **Autenticación entre servicios**: HMAC-SHA256 sobre método, ruta canónica, cuerpo, marca de tiempo (±5 min) y nonce de un solo uso (protección contra repetición).
- **Dos sitios independientes**: dos proyectos de Vercel separados (sitio y agenda) sobre el mismo repositorio. La agenda no depende del sitio: si el sitio público cae, el personal sigue trabajando.
- **Si la agenda o la base no responden**: el sitio muestra un error controlado («Las reservas en línea no están disponibles en este momento… No se registró ninguna cita») con botón de reintento y enlace a WhatsApp. **Nunca confirma una cita que no quedó guardada**. Solo si la agenda no está configurada (`AGENDA_API_URL` vacío) el sitio usa el flujo anterior por WhatsApp.
- **La API pública no devuelve datos de clientas**: disponibilidad solo trae horas; la consulta por código exige además el teléfono y responde 404 si no coinciden.
- **El sitio no conoce la agenda en el navegador**: ninguna página, menú, pie, sitemap ni archivo JavaScript público menciona la dirección de la agenda; solo el servidor del sitio la usa (`AGENDA_API_URL`, variable privada).

## 3. Funcionalidades implementadas

| Área | Qué hace |
|---|---|
| Catálogo | Los 8 servicios del sitio quedan en la base con su precio y descripción (sin duplicar). Duración **mínima, máxima y predeterminada** por servicio, más tiempo de preparación. La predeterminada debe estar dentro del rango (lo valida la base). Sin predeterminada no hay reserva en línea: el sitio ofrece WhatsApp para ese servicio. |
| Duración propia por cita | Cada cita guarda nombre del servicio, precio, duración, preparación, inicio, fin y profesional. Cambiar el catálogo no altera citas pasadas (probado). |
| Profesionales | Alta, edición, activar/desactivar, color, servicios autorizados, turnos por día (varios turnos = descansos fijos). |
| Bloqueos | Bloqueos manuales, descansos, vacaciones y feriados por profesional o para todo el salón. Avisa si ya hay citas en ese intervalo. |
| Horario del negocio | Días laborables y horas (por defecto Lun–Sáb 9:00–18:00, como en el sitio), intervalo entre horarios, anticipación mínima y días máximos para reservar. |
| Motor de disponibilidad | En la base: horario del negocio, turno de la profesional, bloqueos, citas existentes y preparación. Regla `inicio_nuevo < fin_existente Y fin_nuevo > inicio_existente` con intervalos `[inicio, fin)`: una cita puede empezar cuando termina otra. |
| Asignación | Automática y equilibrada (primero quien tiene menos citas ese día). Sin profesional libre, no se confirma. |
| Reserva en línea | Servicio → días disponibles → horas libres (con hora de fin) → datos → resumen (servicio, precio, fecha, inicio, duración, fin) → confirmación al instante con código. Protegida contra doble envío (clave idempotente) y reservas simultáneas. |
| Agenda (panel) | Vista diaria por profesional, semanal y mensual, navegación, filtro por profesional, canceladas opcionales, panel de horarios libres, actualización cada minuto. |
| Citas | Crear manual, buscar (nombre, teléfono, código), filtrar (servicio, profesional, estado, fechas), reprogramar, cambiar duración o profesional, cancelar (libera el horario), completada, no asistió. Historial de cada cambio con autor y fecha. |
| Clientes | Ficha única por teléfono (normalizado: «7123-4567» y «+503 7123 4567» son la misma), historial, conteo de cancelaciones e inasistencias, consentimiento de WhatsApp, notas internas, bloquear reservas en línea. |
| Avisos | Confirmación, recordatorio 24 h, recordatorio 2 h, cancelación y reprogramación. Cola persistente en la base, sin duplicados, reintentos con espera creciente, validación de vigencia antes de enviar, registro del resultado real. **Solo con consentimiento expreso** de la clienta. |
| Personal | Roles **administración** y **profesional** (solo sus citas; puede marcarlas completadas o no asistió). Contraseñas scrypt, bloqueo tras 5 intentos, límite por IP, sesiones revocables, cierre de sesión efectivo, verificación en dos pasos (TOTP) opcional (obligatoria para administración si `ADMIN_MFA_REQUIRED=true`), códigos de recuperación, cierre por inactividad y registro de accesos (ver §9 bis). |

### Solicitudes del sitio web

Cada reserva del sitio entra como **solicitud** (estado `pending`) y aparta la hora de inmediato: cada hora tiene tantos lugares como profesionales disponibles. En el panel aparece en «Solicitudes por confirmar»; la administración o la profesional asignada la **confirma** o la **rechaza** (rechazar libera la hora). Si se cruza con otra cita o un bloqueo, el servidor responde 409 `CONFLICT` y el panel muestra una ventana de aviso antes de permitir «Confirmar de todos modos». Los avisos por WhatsApp se programan al confirmar. No requiere migración SQL.

Mientras no haya reserva en línea (sin profesionales o servicio sin duración), el formulario por WhatsApp del sitio también envía la solicitud a la agenda (`/api/reservas/solicitud` → `/api/v1/requests`, firmada). Entra pendiente y **sin profesional asignada** (no aparta lugar); aparece en «Solicitudes por confirmar» y en la columna «Sin asignar» del día.

## 4. Cambios en la base de datos

Migración **`supabase/migrations/003_agenda.sql`** (no borra datos):

- **Nuevas tablas:** `agenda_settings`, `professionals`, `professional_services`, `business_hours`, `professional_hours`, `blocked_times`, `customers`, `appointment_history`, `notifications`, `staff_users` (con `email` opcional y único), `staff_sessions` (con `last_seen_at` y `user_agent`), `staff_access_log`, `staff_recovery_codes`, `rate_limits`, `integration_nonces`.
- **`services`:** columnas `slug`, `price_amount`, `duration_min/max/default_minutes`, `buffer_minutes`. Se alinea con el sitio: «Planchado» pasa a «Secado/Planchado» y «Pintado de Uñas» a «Esmaltado de Uñas», y se crean «Diseño de Color» y «Rituales SOS». Servicios antiguos sin equivalente se **desactivan**, no se borran.
- **`appointments`:** columnas para cliente, profesional, servicio, precio, duración, preparación, inicio, fin, código, clave idempotente, origen y cancelación. Estados: pendiente, confirmada, cancelada, completada, no asistió. Las citas antiguas quedan como `legacy`.
- **Restricción `appointments_no_overlap` (EXCLUDE con btree_gist):** imposible que una profesional tenga dos citas activas que se crucen, aunque lleguen a la vez.
- Se elimina el índice `uniq_active_slot` de la 002, que impedía que **dos profesionales** atendieran a la misma hora.
- **Funciones:** `available_slots`, `free_professionals`, `book_appointment`, `reschedule_appointment`, `cancel_appointment`, `set_appointment_status`, `schedule_notifications`, `claim_due_notifications`, `hit_rate_limit`, `normalize_phone`.
- **Permisos:** RLS activado y forzado. Los roles públicos (`anon`, `authenticated`) no leen ni ejecutan nada de la agenda. La app usa el rol **`agenda_app`** (mínimo privilegio, no el dueño de la base).

Duraciones predeterminadas iniciales: solo los servicios de duración fija (Secado/Planchado 45 min, Ondas 1 h, Corte 1 h). **Tinte, Alisado, Diseño de Color, Rituales SOS y Esmaltado quedan sin predeterminada a propósito**: tú decides el tiempo en «Servicios». Mientras tanto, el sitio los ofrece por WhatsApp.

## 5. Archivos creados

- **Agenda (`agenda/`):** `package.json`, `next.config.js`, `tailwind.config.ts`, `tsconfig.json`, `.env.example`; `lib/` (db, auth, http, validate, time, ratelimit, integration, catalog, appointments, services, professionals, whatsapp, notifications); `app/api/` (31 rutas: v1, admin, auth, cron, webhooks); `app/login`, `app/(panel)/` (agenda, citas, clientes, servicios, profesionales, horarios, avisos, usuarios, cuenta); `components/`; `scripts/local-db.mjs`, `scripts/create-staff-user.mjs`; `tests/engine.test.mjs`, `tests/e2e.test.mjs`, `tests/db-helpers.mjs`, `tests/socket-probe.mjs`.
- **Sitio:** `lib/agenda.ts`, `lib/reservas.ts`, `app/api/reservas/` (5 rutas), `components/sections/BookingWhatsApp.tsx` (el flujo anterior, como respaldo).
- **Base:** `supabase/migrations/003_agenda.sql`.
- **Docs:** este archivo.

## 6. Archivos modificados o eliminados

- **Modificados:** `components/sections/Booking.tsx` (flujo en línea con error controlado), `components/ui/MapFloat.tsx` y `next.config.js` (sin referencias a `/admin`), `lib/security/request.ts`, `.env.example`, `tsconfig.json` (excluye `agenda/`), `package.json` y `package-lock.json`, `.github/workflows/security.yml`, `.github/dependabot.yml`, `.claude/launch.json`.
- **Eliminados del sitio** (la administración pasó a la agenda): `app/admin/*` (sin redirección: `/admin` responde 404), `app/api/admin/*`, `app/api/appointments/*`, `app/api/services/*`, `lib/security/auth.ts`, `lib/security/supabaseServer.ts`, `scripts/hash-admin-password.mjs`.
- **Diseño público:** sin cambios de colores, tipografías ni tarjetas. El paso «Datos» del formulario agrega el resumen completo y la casilla de consentimiento.

## 7. Dependencias nuevas

- **Agenda:** `postgres` (cliente PostgreSQL, consultas parametrizadas), `next`, `react`, `lucide-react`, `tailwindcss` (las mismas versiones que el sitio). Solo para pruebas: `@electric-sql/pglite` 0.3.2 y `@electric-sql/pglite-socket` 0.0.7 (la 0.3.5 tiene un fallo al lanzar errores desde funciones).
- **Sitio:** se **quita** `@supabase/supabase-js` (ya no accede a la base).
- `npm audit`: **0 vulnerabilidades** en el sitio y en la agenda (incluidas las herramientas de desarrollo de la agenda).

## 8. Variables de entorno

**Proyecto «agenda» en Vercel** (ver `agenda/.env.example`):

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión a Supabase con el rol `agenda_app` («Transaction pooler», puerto 6543) |
| `AGENDA_API_SECRET` | Secreto compartido con el sitio (mín. 32 caracteres, aleatorio) |
| `TOTP_ENCRYPTION_KEY` | 32 bytes en base64 para cifrar la verificación en dos pasos |
| `CRON_SECRET` | Protege el proceso de avisos |
| `ADMIN_MFA_REQUIRED` | Opcional. `true` obliga a administración a usar verificación en dos pasos |
| `WHATSAPP_*` | Ver §10. Vacías = los avisos quedan en cola |

**Proyecto del sitio en Vercel:** `AGENDA_API_URL=https://agenda.aurebeautylounge.sivariasv.com`, `AGENDA_API_SECRET` (el **mismo** valor). Ninguna variable `NEXT_PUBLIC_*` apunta a la agenda (así su dirección no llega al navegador). Las variables `ADMIN_*` de la auditoría anterior ya no se usan.

Generar secretos (en tu computadora):
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## 9. Instrucciones para desplegar en producción

1. **Supabase:** crea un proyecto (región cercana, p. ej. `us-east-1`). En **SQL Editor** ejecuta en orden `001_initial.sql`, `002_security_hardening.sql` y `003_agenda.sql`.
2. **Contraseña del rol de la app** (SQL Editor, con una contraseña larga y aleatoria):
   ```sql
   ALTER ROLE agenda_app WITH LOGIN PASSWORD 'pega-aquí-una-contraseña-aleatoria';
   ```
   `DATABASE_URL` queda: `postgres://agenda_app.<ref-del-proyecto>:<contraseña>@aws-0-<región>.pooler.supabase.com:6543/postgres`
3. **Vercel, segundo proyecto:** «Add New → Project» con el **mismo repositorio** y **Root Directory = `agenda`**. Carga las variables de §8.
4. **Dominio y DNS:** en Vercel (proyecto agenda) → Settings → Domains → agrega `agenda.aurebeautylounge.sivariasv.com`. En la zona DNS de **`sivariasv.com`** (donde ya está `aurebeautylounge`) crea:

   | Tipo | Nombre (host) | Valor | TTL |
   |---|---|---|---|
   | CNAME | `agenda.aurebeautylounge` | `cname.vercel-dns.com` (o el valor exacto que muestre Vercel) | Automático / 3600 |

   No toques los registros existentes del sitio público. Si Vercel pide verificar el dominio con un registro TXT `_vercel`, agrégalo también.
   **HTTPS:** Vercel emite y renueva el certificado solo en cuanto el CNAME resuelve; redirige HTTP→HTTPS. La agenda envía además HSTS. Comprueba con `curl -I https://agenda.aurebeautylounge.sivariasv.com/login` (debe responder 200 y `x-robots-tag: noindex`).
5. **Primer administrador** (no hay usuario ni contraseña predeterminados; la base se crea sin cuentas): en tu computadora, dentro de `agenda/`, ejecuta `npm run create-admin`. Pide usuario, nombre, correo (opcional) y contraseña (oculta, mínimo 12 caracteres) y **solo imprime** un `INSERT` con el hash scrypt. Pégalo en Supabase → SQL Editor. Luego entra en `https://agenda.aurebeautylounge.sivariasv.com`: la verificación en dos pasos es opcional y se activa en «Mi cuenta» (muestra **una sola vez** 10 códigos de recuperación).
6. **Configura:** profesionales (servicios y turnos), duraciones predeterminadas que faltan y bloqueos. Crea las cuentas del personal desde «Usuarios» (cada quien su cuenta; nunca compartidas).
7. **Sitio:** carga `AGENDA_API_URL` y `AGENDA_API_SECRET` (variables de servidor, sin `NEXT_PUBLIC_`), y vuelve a desplegar. El formulario pasa solo al modo en línea.
8. **Avisos programados** (cada 5 min). En Vercel Hobby los cron solo pueden ser diarios, así que usa Supabase (SQL Editor):
   ```sql
   CREATE EXTENSION IF NOT EXISTS pg_cron;
   CREATE EXTENSION IF NOT EXISTS pg_net;
   SELECT vault.create_secret('<CRON_SECRET>', 'agenda_cron_secret');
   SELECT cron.schedule('agenda-avisos', '*/5 * * * *', $$
     SELECT net.http_post(
       url := 'https://agenda.aurebeautylounge.sivariasv.com/api/cron/notifications',
       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
         'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'agenda_cron_secret')),
       body := '{}'::jsonb);
   $$);
   ```
9. **Firewall de Vercel** (recomendado): límite global para `POST /api/reservas` y `POST /api/auth/login`.

## 9 bis. Acceso privado a la agenda

La dirección de la agenda **no es un mecanismo de seguridad**: aunque alguien la conozca, la protección viene de los controles siguientes.

| Control | Cómo funciona |
|---|---|
| Sin enlaces públicos | El sitio no tiene botones, menús, pie, sitemap ni código JavaScript con la dirección de la agenda. `/admin` en el sitio responde 404. |
| Sin indexación | `robots.txt` con `Disallow: /`, cabecera `X-Robots-Tag: noindex, nofollow` y `<meta name="robots" content="noindex">` en todas las páginas de la agenda. No tiene sitemap. |
| Inicio de sesión | Usuario **o** correo + contraseña (scrypt, mínimo 12 caracteres). Mensaje de error genérico (no revela si la cuenta existe). |
| Verificación en dos pasos | TOTP (Google/Microsoft Authenticator). **Opcional por decisión del negocio (dic 2026)**: hoy se entra solo con usuario y contraseña. Con `ADMIN_MFA_REQUIRED=true` pasa a ser obligatoria para administración: hasta activarla, la API responde 403 a todo salvo la configuración. El secreto se guarda cifrado (AES-256-GCM). |
| Recuperación de acceso | 10 códigos de recuperación de un solo uso (se guardan con hash). Se pueden regenerar con un código vigente de la app. Si alguien pierde todo: otro administrador usa «Restablecer verificación en dos pasos» en «Usuarios»; si es el único administrador, `npm run create-admin` + SQL en Supabase. |
| Fuerza bruta | Cuenta bloqueada 15 min tras 5 contraseñas o códigos erróneos; máximo 10 intentos por IP cada 15 min (guardado en la base, válido entre instancias). |
| Sesiones | Cookie `__Host-agenda_session`: HttpOnly, Secure, SameSite=Strict, solo este dominio. Token aleatorio guardado con hash. Expira a las 12 h y tras **30 min sin actividad** (lo comprueba el servidor). |
| Revocación | «Mi cuenta» lista las sesiones abiertas y permite cerrar una o todas las demás. Un administrador puede cerrar las sesiones de otra persona. Cambiar la contraseña cierra las demás sesiones. |
| Registro de accesos | Inicios correctos y fallidos, bloqueos, límite por IP, códigos de recuperación usados, cierres de sesión, expiraciones, revocaciones y cambios de seguridad. Visible en «Usuarios» (administración). La IP se guarda con hash. |
| CSRF / CORS | Las acciones exigen el mismo origen; la agenda no habilita CORS para otros dominios. La API del sitio (`/api/v1/*`) no usa cookies: exige firma HMAC. |
| Credenciales separadas | El sitio público solo tiene `AGENDA_API_SECRET` (en el servidor). Nunca recibe contraseñas ni sesiones del personal. |

### Cloudflare Zero Trust (evaluación, opcional)

Agrega una segunda barrera antes de la pantalla de inicio de sesión (correo con código o Google del personal). Requisitos y cuidados:

- El DNS de `sivariasv.com` tiene que estar en Cloudflare (hoy no se verificó dónde está) y el registro `agenda.aurebeautylounge` con proxy activado.
- Crear una aplicación **Access** para `agenda.aurebeautylounge.sivariasv.com` con política «Allow» solo para los correos del personal.
- **Excluir** (política *Bypass* o *Service Auth*) las rutas que llaman servidores, o se rompen las reservas: `/api/v1/*` (sitio → agenda, ya protegida con HMAC), `/api/cron/notifications` (Supabase pg_cron, protegida con `CRON_SECRET`) y `/api/webhooks/whatsapp` (Meta, protegida con firma).
- Con Vercel detrás de Cloudflare, usa SSL «Full (strict)».

Recomendación: conviene más mientras la verificación en dos pasos no sea obligatoria, sobre todo si el DNS ya está o pasa a Cloudflare. No está configurado ni probado.

## 10. Configuración pendiente de WhatsApp

Sin esto la agenda funciona completa, pero **no envía mensajes** (quedan en cola, visibles en «Avisos WhatsApp»).

1. Cuenta de **Meta Business** verificada y app con el producto **WhatsApp** (Cloud API). Registra el número del salón (no puede estar en uso en la app normal de WhatsApp al mismo tiempo).
2. **Token permanente** de un usuario del sistema con permiso `whatsapp_business_messaging` → `WHATSAPP_ACCESS_TOKEN`. El **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID`.
3. **Cinco plantillas** de categoría **Utilidad** en español (`es`), cada una con 4 variables en este orden: `{{1}}` nombre, `{{2}}` servicio, `{{3}}` fecha, `{{4}}` hora. Textos sugeridos:
   - **Confirmación:** «Hola {{1}}, tu cita en AURÉ Beauty Lounge quedó confirmada. Servicio: {{2}}. Fecha: {{3}}. Hora: {{4}}. ¡Te esperamos!»
   - **Recordatorio 24 h:** «Hola {{1}}, esperamos que estés muy bien. Te recordamos tu cita en AURÉ Beauty Lounge mañana. Servicio: {{2}}. Fecha: {{3}}. Hora: {{4}}. ¡Será un gusto atenderte!»
   - **Recordatorio 2 h:** «Hola {{1}}, tu cita de {{2}} en AURÉ Beauty Lounge es hoy a las {{4}} ({{3}}). ¡Te esperamos!»
   - **Cancelación:** «Hola {{1}}, tu cita de {{2}} del {{3}} a las {{4}} en AURÉ Beauty Lounge fue cancelada. Si quieres agendar otra, escríbenos.»
   - **Reprogramación:** «Hola {{1}}, tu cita de {{2}} en AURÉ Beauty Lounge cambió a: {{3}} a las {{4}}. ¡Te esperamos!»

   Pon los nombres aprobados en `WHATSAPP_TEMPLATE_CONFIRMATION`, `_REMINDER_24H`, `_REMINDER_2H`, `_CANCELLATION` y `_RESCHEDULE`.
4. **Opcional, para ver entregas y lecturas:** webhook `https://agenda.aurebeautylounge.sivariasv.com/api/webhooks/whatsapp`, con `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (16+ caracteres) y `WHATSAPP_APP_SECRET`.
5. Revisa con Meta los límites de envío y las políticas vigentes de mensajes de utilidad. Las reglas y precios de Meta cambian, así que consulta su documentación al configurar.

## 11. Resultados de las pruebas

**Motor (31 pruebas, PostgreSQL 17 real con las 3 migraciones)** — `cd agenda && node --test tests/engine.test.mjs`: **31/31**.

**Punta a punta (22 pruebas, agenda en ejecución + base local nueva)** — `AGENDA_E2E_URL=http://localhost:3200 npm test`: **22/22**.

**Navegador:** reserva real desde el sitio en tamaño de celular (Tinte, 9:00–11:30). Aparece en la agenda con su historial y sus 3 avisos programados. Vistas día, semana y mes en escritorio y celular sin desbordes. Entrada con correo → pantalla obligatoria de verificación en dos pasos → activación con código → 10 códigos de recuperación mostrados una vez → «Mi cuenta» con sesiones abiertas (celular).

**Sitio público revisado:** `/`, `/servicios`, `/agendar`, `/ubicacion` y todos los archivos JavaScript de `/agendar` sin ninguna mención a la agenda ni a sus variables; `/admin` y `/api/admin/login` → 404.

| # | Escenario pedido | Resultado |
|---|---|---|
| 1–3 | Reserva con predeterminada 2 h 30; fin 11:30; bloquea el intervalo | ✔ motor + punta a punta + navegador |
| 4 | Superpuesta con la misma profesional → rechazada | ✔ |
| 5, 12 | Otra profesional a la misma hora (atención simultánea) | ✔ |
| 6–7 | Cambiar la duración del servicio no altera citas anteriores | ✔ |
| 8–9 | Dos disponibles → asignación automática equilibrada | ✔ |
| 10 | Profesional no autorizada → rechazada | ✔ |
| 11 | Descansos y horarios individuales | ✔ |
| — | Cita contigua (empieza al terminar la anterior) y preparación | ✔ |
| 13–14 | Cancelar libera el horario | ✔ |
| 15–16 | Reprogramar y cambiar duración individual | ✔ |
| 17 | Historial de cambios con autor | ✔ |
| 18 | Permisos administración / profesional | ✔ |
| 19–21 | Confirmación + 24 h + 2 h programadas con la hora correcta | ✔ |
| 22–23 | Cancelada antes del recordatorio → no se envía | ✔ |
| 24–25 | Reprogramar actualiza los recordatorios | ✔ |
| 26 | Sin envíos duplicados | ✔ |
| — | Sin consentimiento → ningún aviso | ✔ |
| — | 3 reservas simultáneas por 2 lugares → 2 confirmadas, 1 rechazada | ✔ |
| — | Doble envío del formulario → una sola cita | ✔ |
| 27 | Información de otra clienta (código con otro teléfono) | ✔ 404 |
| 28–29 | Autorización y validaciones del servidor | ✔ |
| 30 | Inyección SQL y XSS (se guarda y muestra como texto) | ✔ |
| 31 | Cookie HttpOnly, SameSite=Strict, Secure en producción; cierre de sesión invalida el token | ✔ |
| 32 | Cabeceras (CSP, frame-ancestors, nosniff, Referrer, Permissions, noindex) | ✔ |
| 33 | Dependencias | ✔ 0 vulnerabilidades |
| 34 | Secretos expuestos | ✔ ninguno en el código; los de prueba están en archivos ignorados por git |
| — | Firma inválida, vencida o repetida | ✔ 401 / 409 |
| — | Fuerza bruta: bloqueo tras 5 intentos | ✔ |
| — | Verificación en dos pasos: activar, exigir código, rechazar código falso | ✔ |
| — | Con `ADMIN_MFA_REQUIRED=true`: administración sin verificación en dos pasos → 403 hasta activarla; no puede desactivarla | ✔ |
| — | Entrada con correo en lugar de usuario | ✔ |
| — | Código de recuperación sirve una sola vez | ✔ |
| — | Sesión sin uso 31 min → cerrada y revocada en la base | ✔ |
| — | «Cerrar las demás sesiones» deja fuera a otros dispositivos | ✔ |
| — | Registro de accesos (éxito, fallo, MFA, código de recuperación, expiración, revocación, salida) | ✔ |
| — | Más de 10 intentos por IP en 15 min → 429 | ✔ |
| — | Sitio público sin referencias a la agenda; `/admin` → 404 | ✔ |
| — | Rol `agenda_app` opera con RLS forzado; `anon` sin acceso | ✔ |

**No probado** (requiere servicios externos): envío real por WhatsApp, Supabase real con su *pooler*, el programador pg_cron, el dominio, el certificado HTTPS, la cookie `__Host-` en producción y Cloudflare Zero Trust. Ninguno se simuló. **Hasta desplegar y repetir estas comprobaciones en `https://agenda.aurebeautylounge.sivariasv.com`, la protección en producción no está verificada.**

## 12. Vulnerabilidades corregidas en esta etapa

- Límite de solicitudes **global**, guardado en la base (antes solo por instancia).
- Sesiones **revocables** en el servidor (antes un token robado valía 8 h).
- **Verificación en dos pasos** para el personal.
- Repetición de solicitudes entre servicios bloqueada (nonce) y firmas con vencimiento.
- La clave de servicio de Supabase ya no se usa: el rol de la app tiene solo los permisos necesarios.

## 13. Vulnerabilidades y temas pendientes

| Pendiente | Riesgo | Nota |
|---|---|---|
| `'unsafe-inline'` en la CSP | Bajo | Limitación de Next.js en páginas estáticas (ver docs/SEGURIDAD.md §6) |
| Recuperación de contraseña por correo | Bajo | No hay servicio de correo (se evita enviar enlaces de restablecimiento sin uno confiable). Hay códigos de recuperación para la verificación; un administrador restablece contraseñas desde «Usuarios»; el último administrador usa `npm run create-admin` |
| La clienta no puede cancelar o reprogramar en línea | Funcional | Hoy lo pide por WhatsApp con su código. Se puede agregar con verificación por código de WhatsApp |
| Recursos compartidos (sillas, lavacabezas) | Funcional | No modelados. Si se necesitan, se agregan como «recursos» en el motor |
| React 18 en Next 16 | Bajo | Next 17 exigirá React 19 |

## 14. Recomendaciones

1. Configura la duración predeterminada de Tinte, Alisado, Diseño de Color, Rituales SOS y Esmaltado para habilitar su reserva en línea.
2. Pide también la verificación en dos pasos a las profesionales (para ellas es opcional).
3. Revisa cada semana «Avisos WhatsApp» (fallidos) y los logs `type=audit` en Vercel.
4. Antes de publicar, actualiza el aviso de privacidad (docs/PRIVACIDAD.md): ahora el sitio **sí guarda** datos de las reservas.

## 15. Respaldo y recuperación

- **Respaldos:** Supabase hace respaldos diarios según el plan (el plan Pro incluye 7 días y recuperación a un punto en el tiempo como complemento). Para más control, exporta semanalmente:
  ```powershell
  pg_dump "<DATABASE_URL del rol postgres>" --format=custom --file=aure-agenda-AAAA-MM-DD.dump
  ```
  Guarda los archivos cifrados (p. ej. en una carpeta privada con verificación en dos pasos), nunca en el repositorio.
- **Recuperación:** crea un proyecto nuevo y ejecuta `pg_restore --clean --if-exists -d "<nueva DATABASE_URL>" archivo.dump`. Luego actualiza `DATABASE_URL` en Vercel y prueba entrar a la agenda.
- **Simulacro:** restaura un respaldo en un proyecto de prueba al menos una vez por trimestre.
- **Ante un incidente:** cambia la contraseña de `agenda_app`, `AGENDA_API_SECRET` (en ambos proyectos) y `CRON_SECRET`. Para cerrar todas las sesiones: `UPDATE staff_sessions SET revoked_at = NOW() WHERE revoked_at IS NULL;`. Después revisa `appointment_history` y los logs de auditoría.

## 16. Tabla de cumplimiento

| Requisito | Estado |
|---|---|
| Catálogo conectado; botones «Agendar» llevan al servicio correcto | Implementado y probado |
| Duraciones mínima, máxima y predeterminada configurables | Implementado y probado |
| Reservas usan la predeterminada; cada cita conserva la suya | Implementado y probado |
| Agenda persistente en base de datos (día, semana, mes) | Implementado y probado |
| Varias profesionales, horarios, descansos, vacaciones, servicios autorizados | Implementado y probado |
| Sin reservas superpuestas, incluso simultáneas | Implementado y probado |
| Reserva automática sin intervención del personal | Implementado y probado |
| Cancelar y reprogramar actualizan la disponibilidad | Implementado y probado |
| Historial de modificaciones con autor | Implementado y probado |
| Clientes sin duplicados por teléfono, con historial | Implementado y probado |
| Recordatorios programados y registrados (cola persistente) | Implementado y probado |
| Envío real por WhatsApp | Implementado, pendiente de validación externa (credenciales y plantillas de Meta) |
| Aplicación independiente en subdominio propio (dos proyectos Vercel) | Implementado, pendiente de validación externa (Vercel y DNS) |
| API segura entre sitio y agenda (firma, repetición, límites) | Implementado y probado |
| Roles y permisos (administración / profesional) | Implementado y probado |
| Contraseñas seguras, bloqueo, sesiones revocables, cookies seguras | Implementado y probado |
| Verificación en dos pasos (opcional; obligatoria con `ADMIN_MFA_REQUIRED=true`) | Implementado y probado en local (códigos TOTP estándar calculados en la prueba; falta probarlo con una app autenticadora real) |
| Códigos de recuperación de acceso | Implementado y probado en local |
| Cierre por inactividad, revocación de sesiones, registro de accesos | Implementado y probado en local |
| Límite de intentos por cuenta e IP | Implementado y probado en local |
| Sin enlaces a la agenda en el sitio público; `/admin` eliminado | Implementado y probado en local |
| noindex / robots / sin sitemap en la agenda | Implementado y probado en local |
| Primer administrador sin credenciales predeterminadas | Implementado (script + SQL); el flujo en Supabase real está pendiente |
| HTTPS, DNS y dominio de la agenda | Documentado (§9); pendiente de configurar y validar |
| Cloudflare Zero Trust | Evaluado (§9 bis); no configurado |
| Error controlado si la agenda no responde (sin confirmar citas no guardadas) | Implementado y probado en local |
| Recuperación de contraseña por correo | Pendiente (ver §13) |
| Protección contra SQL Injection, XSS, CSRF, IDOR | Implementado y probado |
| Cabeceras HTTP de seguridad | Implementado y probado (en local; en producción tras desplegar) |
| Mínimo privilegio en la base (RLS + rol `agenda_app`) | Implementado y probado (PGlite); pendiente de validación en Supabase |
| Respaldos | Pendiente (configuración del plan de Supabase, §15) |
| Diseño original del sitio conservado | Implementado y probado (sin cambios de colores, tipografías ni tarjetas) |
| Privacidad y consentimiento | Consentimiento expreso implementado y probado; aviso legal **pendiente de revisión legal** |
| Recursos compartidos | No aplicable por ahora (no configurado) |
