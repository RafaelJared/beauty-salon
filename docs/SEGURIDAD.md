# Informe de seguridad — AURÉ Beauty Lounge

> **Actualización:** la administración pasó a la aplicación de agenda (`agenda/`).
> El panel `/admin` y las APIs de citas del sitio se eliminaron; el sitio ya no
> accede a la base de datos. Quedaron resueltos el límite de solicitudes global
> (en la base), las sesiones revocables y la verificación en dos pasos.
> Detalle y pruebas: docs/AGENDA.md.

**Fecha:** 3 de diciembre de 2026 · **Rama:** `seguridad-auditoria` · **Alcance:** código del repositorio y respuestas públicas del sitio en producción.

> Este informe no certifica que el sitio esté libre de vulnerabilidades. Describe
> lo que se revisó, lo que se corrigió, cómo se probó y lo que queda pendiente.
> La seguridad es un proceso continuo.

---

## 1. Diagnóstico inicial

**Tecnología:** Next.js 16 (App Router, Turbopack) · React 18 · TypeScript · Tailwind · Supabase (PostgreSQL) mediante `@supabase/supabase-js` · alojado en **Vercel**.

**Puntos de entrada encontrados:**

| Punto | Tipo | Antes |
|---|---|---|
| `/agendar`, formulario de contacto | Formularios en el navegador → WhatsApp | No envían datos al servidor |
| `GET /api/appointments` | API | **Pública**, devolvía todas las citas con nombre y teléfono |
| `POST /api/appointments` | API | Pública, sin validación ni límites (no la usa la página) |
| `PATCH /api/appointments/[id]` | API | **Pública**, cambiaba el estado de cualquier cita |
| `GET/POST /api/services` | API | POST **público**: cualquiera podía crear servicios |
| `GET /api/instagram` | API | Pública (solo lectura de Instagram) |
| `/admin` | Panel | **PIN `1234` en el código del navegador**, validado solo en el cliente |

**Ya estaba bien (verificado en producción):** HTTPS con redirección 308 desde HTTP, HSTS, TLS 1.2 y 1.3 (TLS 1.0/1.1 rechazados), `.env`, `.git` y archivos de configuración no accesibles, ningún secreto real en el repositorio ni en su historial (los valores del README son de ejemplo), React escapa el contenido (no hay `dangerouslySetInnerHTML`, `eval` ni `innerHTML`).

## 2. Vulnerabilidades encontradas

| # | Severidad | Hallazgo | OWASP Top 10:2025 |
|---|---|---|---|
| 1 | **Crítica** | Panel `/admin` protegido por PIN `1234` escrito en el JavaScript público; la verificación era solo en el navegador | A07 Fallas de autenticación · A01 Control de acceso |
| 2 | **Crítica** | `GET /api/appointments` sin autenticación exponía datos personales (nombre, teléfono, servicio, fecha) usando la clave de servicio que salta RLS | A01 Control de acceso |
| 3 | Alta | `PATCH /api/appointments/[id]` sin autenticación (confirmar/cancelar citas ajenas) | A01 |
| 4 | Alta | `POST /api/services` sin autenticación | A01 |
| 5 | Alta | Política RLS `"Anyone can book"`: con la clave anónima (pública) se podían insertar citas directamente en Supabase sin pasar por el sitio | A01 · A02 Configuración |
| 6 | Alta | `package-lock.json` del repositorio **vacío**: cada despliegue instalaba versiones distintas y `npm audit` no revisaba nada | A03 Cadena de suministro |
| 7 | Media | Errores internos devueltos al cliente (`TypeError: fetch failed`, mensajes de la BD) | A10 Manejo de excepciones · A02 |
| 8 | Media | Sin validación de entradas ni límites de tamaño en las APIs | A05 Inyección · A06 Diseño inseguro |
| 9 | Media | Sin límite de solicitudes (fuerza bruta, spam de reservas) | A06 · A07 |
| 10 | Media | Faltaban `Content-Security-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` | A02 |
| 11 | Media | Sin protección CSRF en operaciones administrativas | A01 |
| 12 | Baja | Enlaces e imágenes del feed externo (Behold) usados sin validar (posible `javascript:` si el feed fuera alterado) | A05 · A08 Integridad |
| 13 | Baja | `route-fixed.ts`: copia sin protección del PATCH (no activa, pero riesgosa) y `lib/supabase.ts` con cliente de servicio sin usar | A02 |
| 14 | Baja | Sin registro de eventos de seguridad | A09 Registro y alertas |
| 15 | Baja | Dependencias sin usar (`@supabase/ssr`, `react-hook-form`) | A03 |

## 3. Vulnerabilidades corregidas

| # | Corrección |
|---|---|
| 1 | Contraseña verificada **en el servidor** contra un hash **scrypt** (parámetros OWASP: N=2¹⁵, r=8, p=3) guardado en una variable de entorno. Comparación en tiempo constante. Sin contraseña por defecto: si no se configura, el panel queda bloqueado. |
| 1 | Sesión en cookie **firmada (HMAC-SHA256)**, `HttpOnly`, `Secure`, `SameSite=Strict`, 8 h de duración, nueva en cada inicio de sesión (evita *session fixation*), borrada al cerrar sesión. |
| 2–4 | `requireAdmin()` en el servidor para listar citas, cambiar estados y crear servicios. |
| 5 | Migración `002_security_hardening.sql` (**pendiente de ejecutar**, ver §7). |
| 6 | Lockfile regenerado con las 469 versiones exactas. |
| 7 | Mensajes genéricos al cliente; en los logs solo el tipo de error. |
| 8 | Validación del lado del servidor: tipos, longitudes, formatos (teléfono, fecha futura, hora, UUID, estado permitido), cuerpo JSON ≤ 2–10 KB, eliminación de caracteres de control. Las consultas usan el cliente de Supabase (parametrizado, sin SQL concatenado). |
| 9 | Límite por IP: login 5 intentos / 15 min; reservas 5 / 10 min (respuesta 429 con `Retry-After`). |
| 10 | Cabeceras completas en `next.config.js` (ver §6). |
| 11 | Verificación de `Origin` en toda operación que modifica datos + cookie `SameSite=Strict`. |
| 12 | Solo se aceptan URLs `https` de dominios de Instagram/Behold. |
| 13 | Archivos eliminados. |
| 14 | Registro estructurado (`type: "security"`) de: login correcto/fallido/bloqueado, accesos denegados, CSRF rechazado, acciones administrativas. Sin contraseñas, tokens ni IP completa (huella SHA-256 truncada). |
| 15 | Dependencias eliminadas. |
| — | Formularios públicos: `maxLength`, recorte de espacios y validación de email en el navegador. |
| — | `/admin` y `/api/*` con `noindex` y `Cache-Control: no-store`. |

## 4. Archivos modificados

**Nuevos:** `lib/security/auth.ts`, `lib/security/request.ts`, `lib/security/rateLimit.ts`, `lib/security/validate.ts`, `lib/security/supabaseServer.ts`, `app/api/admin/login/route.ts`, `app/api/admin/logout/route.ts`, `app/api/admin/session/route.ts`, `app/admin/layout.tsx`, `scripts/hash-admin-password.mjs`, `supabase/migrations/002_security_hardening.sql`, `.env.example`, `.github/workflows/security.yml`, `.github/dependabot.yml`, `docs/SEGURIDAD.md`, `docs/PRIVACIDAD.md`.

**Modificados:** `next.config.js`, `app/admin/page.tsx`, `app/api/appointments/route.ts`, `app/api/appointments/[id]/route.ts`, `app/api/services/route.ts`, `components/sections/Gallery.tsx`, `components/sections/Contact.tsx`, `components/sections/Booking.tsx`, `package.json`, `package-lock.json`.

**Eliminados:** `app/api/appointments/[id]/route-fixed.ts`, `lib/supabase.ts`.

**Diseño:** sin cambios visuales en el sitio público. En `/admin` solo cambió el texto "PIN" por "contraseña".

## 5. Nuevas dependencias

**Ninguna.** Todo usa `crypto` de Node.js y las APIs de Next.js. Se eliminaron 2.

## 6. Protecciones implementadas — cabeceras HTTP

| Cabecera | Valor |
|---|---|
| `Content-Security-Policy` | `default-src 'self'`; scripts solo propios; imágenes de Instagram/Behold/Supabase; `connect-src` solo propio + feed de Behold; `frame-src` solo Google Maps; `frame-ancestors 'none'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `upgrade-insecure-requests` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | cámara, micrófono, geolocalización, pagos, USB, sensores y `browsing-topics` deshabilitados |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-origin` en `/api/*` |
| `X-Powered-By` | eliminado (`poweredByHeader: false`) |

**Excepción justificada en CSP:** `script-src 'unsafe-inline'` y `style-src 'unsafe-inline'`. Next.js inserta scripts en línea para hidratar las páginas estáticas; usar *nonces* obliga a renderizar cada página en cada visita (se pierde la caché de Vercel). El riesgo es bajo porque el sitio no inserta HTML de usuarios. `'unsafe-eval'` **no** se usa en producción.

## 7. Configuraciones que debes hacer en el hosting

**Vercel → Project → Settings → Environment Variables (Production):**

1. Ejecuta en tu computadora: `node scripts/hash-admin-password.mjs` (contraseña de 12+ caracteres).
2. Crea `ADMIN_PASSWORD_HASH` y `ADMIN_SESSION_SECRET` con los valores que imprime.
3. Vuelve a desplegar. Sin estas variables, `/admin` responde "no configurado" (bloqueado).

**Vercel → Firewall:**

- Regla de *Rate Limiting* global para `POST /api/admin/login` (p. ej. 10/min por IP) y `POST /api/appointments` (p. ej. 20/min). El límite en memoria del código es solo por instancia.
- Considerar bloquear `/admin` por país o IP si el personal siempre accede desde El Salvador.
- Activar *Attack Challenge Mode* solo durante un ataque.
- *Deployment Protection* para las vistas previas (preview deployments).

**Supabase:**

1. El proyecto **no responde desde producción** (`fetch failed`): revisa si está pausado.
2. Haz un respaldo (Database → Backups) y ejecuta `supabase/migrations/002_security_hardening.sql` en el SQL Editor.
3. Verifica que tu plan incluya respaldos diarios y prueba restaurar uno en un proyecto aparte.

**Cuentas:** activa MFA en GitHub, Vercel, Supabase y Meta. Ahí está el mayor riesgo real si una cuenta es comprometida.

## 8. Pendientes de DNS, CDN, WAF o servidor

- **DNS:** registro `CAA` en `sivariasv.com` limitando qué autoridades pueden emitir certificados (según lo que use Vercel). Se configura en el proveedor DNS.
- **HSTS preload:** solo se puede hacer desde el dominio raíz `sivariasv.com`, y afecta a todos sus subdominios. Requiere decisión del dueño del dominio.
- **WAF/DDoS:** Vercel incluye mitigación DDoS en su red; las reglas personalizadas se configuran en su Firewall (ver §7).
- **CORS:** Vercel añade `Access-Control-Allow-Origin: *` a las páginas estáticas. Las APIs no aceptan solicitudes de otros orígenes para cambios (verificación de `Origin`) y la cookie es `SameSite=Strict`.

## 9. Pruebas ejecutadas y resultados

Ejecutadas contra la compilación de producción en `localhost` con una contraseña de prueba temporal (eliminada al terminar). **No** se ejecutaron pruebas activas contra el sitio en producción. Allí solo se hicieron solicitudes de lectura normales.

| Prueba | Resultado |
|---|---|
| `tsc --noEmit` | Sin errores |
| `next build` | Compila: 13 rutas |
| `npm audit --omit=dev` (producción) | 0 vulnerabilidades |
| `npm audit` (incluye herramientas de desarrollo) | 6 altas, solo en `eslint-config-next@14` (ver §10) |
| Cabeceras en `/` y `/api/*` | Todas presentes con los valores de §6 |
| `GET /api/appointments` sin sesión | 401 |
| `PATCH /api/appointments/[id]` sin sesión | 401 |
| `POST /api/services` sin sesión | 401 |
| Cookie de sesión falsificada | 401 |
| Login con PIN antiguo `1234` | 401 "Contraseña incorrecta" |
| Login correcto | 200 · cookie `HttpOnly; Secure; SameSite=strict; Max-Age=28800` |
| Cookie accesible desde JavaScript | No (HttpOnly) |
| Login desde otro origen (CSRF) | 403 |
| PATCH con sesión desde otro origen / sin `Origin` | 403 / 403 |
| PATCH con id `../../etc` | 404 |
| PATCH con estado no permitido | 400 |
| `?date=1' OR '1'='1` | 400 |
| Servicio con nombre de 200 caracteres `<script>` | 400 |
| Reserva con datos inválidos / cuerpo de 50 KB | 400 / 400 |
| 7 reservas seguidas desde la misma IP | 5 × 400, luego 429 |
| 7 logins fallidos desde la misma IP | 5 × 401, luego 429 |
| Logout → API | 401 |
| Panel en el navegador: login, recarga, logout | Funciona |
| CSP: galería, feed, videos, mapa | Cargan sin violaciones de política |

**No ejecutado:** OWASP ZAP u otro escáner dinámico (no está instalado en este equipo). Se recomienda un escaneo pasivo con ZAP contra una vista previa de Vercel, no contra producción.

## 10. Vulnerabilidades que continúan pendientes

| Pendiente | Riesgo | Por qué no se corrigió |
|---|---|---|
| Migración SQL `002` sin ejecutar | Alto mientras no se ejecute (inserciones directas con la clave anónima) | Requiere acceso a Supabase y un respaldo previo |
| Variables `ADMIN_*` sin cargar en Vercel | Panel bloqueado (no inseguro) | Requiere tu acceso a Vercel |
| Límite de solicitudes por instancia, no global | Medio | Requiere el Firewall de Vercel o un almacén compartido (Redis) |
| Sin revocación individual de sesiones | Bajo: una cookie robada vale hasta 8 h | Mitigación: cambiar `ADMIN_SESSION_SECRET` cierra todas las sesiones |
| Sin MFA en el panel | Medio | Una sola cuenta; MFA requiere un diseño adicional (TOTP) |
| `'unsafe-inline'` en CSP | Bajo | Ver §6 |
| `eslint-config-next@14` (6 altas, solo desarrollo) | Bajo: no llega al sitio publicado | Requiere actualización mayor a ESLint 9 |
| React 18 en Next.js 16 | Bajo hoy | Next 17 exigirá React 19; planificar la actualización |

## 11. Recomendaciones adicionales

1. **Fuentes:** el sitio publicado **no carga** Cormorant Garamond ni Inter. El `@import` de Google Fonts en `globals.css` se descarta al compilar, así que se usa una fuente de respaldo. No es un problema de seguridad; migrar a `next/font` lo corregiría y además evitaría pedir recursos a Google.
2. Revisar los logs `type=security` en Vercel una vez por semana, o configurar un *Log Drain* con alertas.
3. Rotar `SUPABASE_SERVICE_ROLE_KEY` si alguna vez se compartió fuera de Vercel.
4. Mantener Dependabot y el flujo `Seguridad` de GitHub Actions activos y revisar sus avisos.
5. Completar la revisión legal de `docs/PRIVACIDAD.md` antes de publicar un aviso de privacidad.

## 12. Nivel de cumplimiento verificable — OWASP ASVS 5.0

No se evaluó requisito por requisito. Esta es una estimación por capítulo, limitada a lo que se puede verificar desde el código y las pruebas de §9:

| Capítulo ASVS 5.0 | Estado |
|---|---|
| V1 Codificación y saneamiento | Parcial: React escapa la salida; no hay HTML de usuarios |
| V2 Validación y lógica de negocio | Parcial: validación en servidor en todas las APIs; límites por instancia |
| V3 Seguridad del frontend web | Parcial: CSP, cabeceras y cookies; `unsafe-inline` documentado |
| V4 API y servicios web | Parcial: autorización, validación y CSRF en APIs |
| V5 Manejo de archivos | No aplica (no hay subida de archivos) |
| V6 Autenticación | Parcial: hash scrypt, fuerza bruta limitada; sin MFA |
| V7 Gestión de sesiones | Parcial: cookie segura con expiración; sin revocación individual |
| V8 Autorización | Implementado para las rutas existentes (un solo rol: administrador) |
| V11 Criptografía | Parcial: algoritmos estándar de Node.js; gestión de secretos en Vercel |
| V12 Comunicación segura | Implementado por Vercel (TLS 1.2/1.3, HSTS) y verificado |
| V13 Configuración | Parcial: lockfile, dependencias, cabeceras; pendiente migración SQL |
| V14 Protección de datos | Parcial: datos personales fuera del alcance público; pendiente política de conservación |
| V16 Registro y errores | Parcial: eventos registrados; sin alertas automáticas |

### Resumen

| Requisito | Estado | Evidencia |
|---|---|---|
| HTTPS | Implementado | Producción: 308 HTTP→HTTPS, TLS 1.0/1.1 rechazados, 1.2/1.3 aceptados |
| Protección XSS | Implementado | React escapa la salida; CSP; URLs del feed validadas (`Gallery.tsx`) |
| SQL Injection | Implementado | Cliente parametrizado de Supabase; validación de entradas; prueba `' OR '1'='1` → 400 |
| CSRF | Implementado | Verificación de `Origin` + `SameSite=Strict`; pruebas → 403 |
| Autenticación | Implementado (requiere configurar variables en Vercel) | `lib/security/auth.ts`; pruebas de login, cookie y fuerza bruta |
| Control de acceso | Implementado | `requireAdmin()`; pruebas sin sesión → 401 |
| Seguridad de base de datos | Pendiente | Migración `002` escrita, sin ejecutar; proyecto Supabase inaccesible |
| Cabeceras HTTP | Implementado (en la rama; se verá en producción tras desplegar) | `curl -I` contra la compilación de producción local |
| Protección de archivos | No aplica | No existe subida de archivos |
| Dependencias | Implementado (producción) / Pendiente (desarrollo) | `npm audit`: 0 en producción; 6 altas en herramientas de desarrollo |
| Privacidad | Revisión legal | `docs/PRIVACIDAD.md` (borrador) |
