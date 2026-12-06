# Privacidad y datos personales — AURÉ Beauty Lounge

> **Actualización (agenda en línea):** con la agenda activa, las reservas **sí se guardan**
> en la base de datos (Supabase): nombre, teléfono, servicio, fecha, hora, profesional y,
> si la clienta lo acepta con la casilla, su consentimiento para avisos por WhatsApp
> (con fecha). Los avisos solo se envían con ese consentimiento. Ver docs/AGENDA.md.

> **Estado: borrador técnico para revisión legal.** Este documento describe qué
> datos maneja el sitio según su código al 3 de diciembre de 2026. **No es una
> opinión jurídica** ni certifica el cumplimiento de ninguna ley. Antes de
> publicar un aviso de privacidad, un abogado en El Salvador debe revisar el
> texto contra la Ley para la Protección de Datos Personales vigente, sus
> reglamentos, reformas y fechas de entrada en vigor.

## 1. Inventario de datos (verificado en el código)

| Dónde | Datos | ¿Los guarda el sitio? | Quién los recibe | Finalidad |
|---|---|---|---|---|
| Formulario **Agendar cita** (`/agendar`) | Nombre, teléfono, servicio, fecha, hora | **No.** Se arma un mensaje en el navegador y la persona lo envía desde su WhatsApp | WhatsApp / Meta y el salón | Solicitar y confirmar una cita |
| Formulario **Contáctanos** (inicio) | Nombre, email, mensaje | **No.** Igual que arriba, vía WhatsApp | WhatsApp / Meta y el salón | Responder consultas |
| Botones de WhatsApp | Lo que la persona escriba | No | WhatsApp / Meta | Contacto |
| `POST /api/appointments` | Nombre, teléfono, servicio, fecha, hora | **Sí, en Supabase**, si se usa. Hoy la página pública **no** llama a esta ruta | Supabase (proveedor de base de datos) | Agenda interna |
| Panel `/admin` | Lectura de las citas guardadas | — | Solo personal con contraseña | Gestión de citas |
| Registros de seguridad (Vercel) | Huella de IP (hash SHA-256 truncado), ruta, hora, tipo de evento | Sí, en los logs de Vercel, según su política de retención | Vercel | Detectar abuso y accesos indebidos |
| Hosting (Vercel) | IP, navegador, páginas visitadas (logs técnicos) | Lo gestiona Vercel | Vercel | Servir el sitio |
| Galería (Behold / Instagram) | IP del visitante al cargar imágenes | No | Behold, Meta (CDN de Instagram) | Mostrar publicaciones |
| Mapa (`/ubicacion`, Contacto) | IP y cookies de Google dentro del mapa | No | Google | Mostrar la ubicación |

**Cookies del sitio:** el sitio no usa cookies de analítica ni de publicidad.
La única cookie propia es `aure_admin_session`, estrictamente necesaria, y solo
existe para quien inicia sesión en `/admin`. Los mapas de Google pueden fijar
cookies propias dentro del recuadro del mapa.

> Nota: la huella de IP de los registros es un dato **seudonimizado**, no anónimo.

## 2. Puntos a decidir con asesoría legal

1. **Responsable del tratamiento:** razón social, dirección y contacto oficial del salón.
2. **Base legal** de cada tratamiento (consentimiento, ejecución de la cita, interés legítimo…).
3. **Transferencias internacionales:** Vercel, Supabase, Meta, Google y Behold procesan datos fuera de El Salvador. Revisar si la ley exige requisitos adicionales.
4. **Plazo de conservación** de las citas en Supabase (propuesta técnica: borrar o anonimizar citas pasadas después de 12 meses).
5. **Derechos de las personas** (acceso, rectificación, cancelación/supresión, oposición y los que reconozca la ley vigente): canal para pedirlos y plazo de respuesta.
6. **Consentimiento en formularios:** si el abogado lo indica, añadir una casilla o texto con enlace al aviso antes de "Confirmar por WhatsApp".
7. **Menores de edad:** criterio si una persona menor solicita una cita.

## 3. Procedimientos técnicos propuestos

- **Acceso / rectificación:** desde `/admin` (lectura) o directamente en Supabase.
- **Supresión:** borrar la fila en Supabase → Table editor → `appointments`. Los chats de WhatsApp se borran desde la app del salón.
- **Conservación:** consulta SQL periódica (ejemplo, revisar antes de usar):
  ```sql
  -- Anonimiza citas de hace más de 12 meses (no las borra)
  UPDATE appointments
     SET name = 'Eliminado', phone = '00000000', notes = NULL
   WHERE date < now() - interval '12 months';
  ```
- **Incidentes:** si se sospecha acceso indebido, rotar `SUPABASE_SERVICE_ROLE_KEY` y `ADMIN_SESSION_SECRET`, revisar los logs `type=security` en Vercel y evaluar con asesoría legal si hay obligación de notificar.

## 4. Borrador de aviso de privacidad (NO publicar sin revisión legal)

> **Aviso de privacidad — AURÉ Beauty Lounge**
>
> [Razón social], con domicilio en Ave. Jerusalén, calle la mascota, sunset
> plaza #14, San Salvador, es responsable de los datos personales que nos
> compartes.
>
> **Qué datos usamos:** nombre, teléfono o email, el servicio, la fecha y la
> hora que eliges, y el contenido de tus mensajes.
>
> **Para qué:** agendar y confirmar tu cita y responder tus consultas.
>
> **Cómo los recibimos:** los formularios de este sitio no guardan tus datos;
> preparan un mensaje que tú envías desde WhatsApp. WhatsApp (Meta) procesa ese
> mensaje según sus propias políticas.
>
> **Con quién se comparten:** proveedores que hacen funcionar el sitio
> (Vercel, hosting; Google, mapas; Meta/Instagram, galería y WhatsApp).
> [Completar con Supabase si se activa la agenda interna.]
>
> **Cuánto tiempo:** [plazo definido con asesoría legal].
>
> **Tus derechos:** puedes solicitar acceso, corrección o eliminación de tus
> datos escribiendo a [correo o WhatsApp oficial]. Responderemos en [plazo].
>
> **Cambios:** publicaremos aquí cualquier cambio a este aviso.
> Última actualización: [fecha].
