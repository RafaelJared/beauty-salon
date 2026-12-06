-- ═══════════════════════════════════════════════════════════════════
--  003 — Agenda inteligente: profesionales, horarios, clientes, citas
--        con duración propia, historial, notificaciones y personal.
--
--  Ejecutar DESPUÉS de 001 y 002, en Supabase → SQL Editor.
--  No borra datos: solo agrega tablas/columnas y ajusta restricciones.
--  Zona horaria del negocio: America/El_Salvador (configurable).
-- ═══════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Rol de la aplicación de agenda (mínimo privilegio). Se crea sin login;
-- para usarlo: ALTER ROLE agenda_app WITH LOGIN PASSWORD '…' (ver docs/AGENDA.md)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agenda_app') THEN
    CREATE ROLE agenda_app NOLOGIN;
  END IF;
END $$;

-- ─── Configuración general ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS agenda_settings (
  id                 BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  timezone           TEXT    NOT NULL DEFAULT 'America/El_Salvador',
  slot_step_minutes  INTEGER NOT NULL DEFAULT 30  CHECK (slot_step_minutes BETWEEN 5 AND 120),
  min_lead_minutes   INTEGER NOT NULL DEFAULT 60  CHECK (min_lead_minutes BETWEEN 0 AND 10080),
  max_days_ahead     INTEGER NOT NULL DEFAULT 60  CHECK (max_days_ahead BETWEEN 1 AND 365),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO agenda_settings DEFAULT VALUES ON CONFLICT DO NOTHING;

-- ─── Servicios: duraciones configurables (se conserva el catálogo) ──
ALTER TABLE services ADD COLUMN IF NOT EXISTS slug                     TEXT;
ALTER TABLE services ADD COLUMN IF NOT EXISTS price_amount             NUMERIC(10,2);
ALTER TABLE services ADD COLUMN IF NOT EXISTS duration_min_minutes     INTEGER;
ALTER TABLE services ADD COLUMN IF NOT EXISTS duration_max_minutes     INTEGER;
ALTER TABLE services ADD COLUMN IF NOT EXISTS duration_default_minutes INTEGER;
ALTER TABLE services ADD COLUMN IF NOT EXISTS buffer_minutes           INTEGER NOT NULL DEFAULT 0;
ALTER TABLE services ADD COLUMN IF NOT EXISTS updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Alinear la base con el catálogo publicado en el sitio (sin duplicar):
-- 1) filas antiguas con otro nombre se renombran; 2) las que faltan se crean.
UPDATE services SET name = 'Secado/Planchado'  WHERE name = 'Planchado'       AND NOT EXISTS (SELECT 1 FROM services WHERE name = 'Secado/Planchado');
UPDATE services SET name = 'Esmaltado de Uñas' WHERE name = 'Pintado de Uñas' AND NOT EXISTS (SELECT 1 FROM services WHERE name = 'Esmaltado de Uñas');

WITH catalog(name, slug, description, price, price_amount, dmin, dmax, ddef, popular, sort_order, dur_text) AS (VALUES
  ('Tinte de Cabello',   'tinte-de-cabello',   'Coloración profesional con marcas premium. Tinte completo y técnicas de fantasía.', 'Desde $49.90', 49.90, 120, 180, NULL::int, TRUE, 1, '2–3 horas'),
  ('Alisado Permanente', 'alisado-permanente', 'Alisado keratina, japonés y nanoplastia. Hasta 6 meses de duración con cabello liso y brillante.', 'Desde $89.90', 89.90, 180, 240, NULL, TRUE, 2, '3–4 horas'),
  ('Diseño de Color',    'diseno-de-color',    'Mechas tradicionales, baby lights y balayage. Iluminación y dimensión personalizada.', 'Desde $99.90', 99.90, 180, 240, NULL, TRUE, 3, '3–4 horas'),
  ('Rituales SOS',       'rituales-sos',       'Nutrición, reparación, hidratación o fortalecimiento para cabellos dañados y/o procedados químicamente, incluye estilizado.', 'Desde $45.90', 45.90, 60, 120, NULL, FALSE, 4, '1–2 horas'),
  ('Secado/Planchado',   'secado-planchado',   'Secado o Planchado profesional, con finalizado profesional y duradero, incluye protector térmico y gotas selladoras.', 'Desde $15.90', 15.90, 45, 45, 45, FALSE, 5, '45 min'),
  ('Ondas Perfectas',    'ondas-perfectas',    'Ondas románticas, surferas o clásicas. Usamos técnica de ondas con pinza y difusor.', 'Desde $15.90', 15.90, 60, 60, 60, FALSE, 6, '1 hora'),
  ('Esmaltado de Uñas',  'esmaltado-de-unas',  'Manicure express o pedicure express de gel permanente. Diseños personalizados y nail art.', '$15.90', 15.90, 45, 90, NULL, FALSE, 7, '45 min–1.5h'),
  ('Corte de Cabello',   'corte-de-cabello',   'Corte personalizado según tu estructura facial y estilo de vida.', '$15.90', 15.90, 60, 60, 60, FALSE, 8, '1 hora')
),
upd AS (
  UPDATE services s SET
    slug = c.slug, description = c.description, price = c.price, price_amount = c.price_amount,
    duration_min_minutes = COALESCE(s.duration_min_minutes, c.dmin),
    duration_max_minutes = COALESCE(s.duration_max_minutes, c.dmax),
    duration_default_minutes = COALESCE(s.duration_default_minutes, c.ddef),
    duration = c.dur_text,
    popular = c.popular, sort_order = c.sort_order, updated_at = NOW()
  FROM catalog c WHERE s.name = c.name
  RETURNING s.name
)
INSERT INTO services (name, slug, description, price, price_amount, duration,
                      duration_min_minutes, duration_max_minutes, duration_default_minutes,
                      popular, active, sort_order)
SELECT c.name, c.slug, c.description, c.price, c.price_amount,
       c.dur_text,
       c.dmin, c.dmax, c.ddef, c.popular, TRUE, c.sort_order
FROM catalog c
WHERE NOT EXISTS (SELECT 1 FROM services s WHERE s.name = c.name)
  AND c.name NOT IN (SELECT name FROM upd);

-- Servicios antiguos sin equivalente en el sitio: se desactivan (no se borran)
UPDATE services SET active = FALSE, updated_at = NOW() WHERE slug IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_services_slug ON services (slug);
ALTER TABLE services DROP CONSTRAINT IF EXISTS services_durations_valid;
ALTER TABLE services ADD CONSTRAINT services_durations_valid CHECK (
  (duration_min_minutes IS NULL OR duration_min_minutes BETWEEN 5 AND 720)
  AND (duration_max_minutes IS NULL OR duration_max_minutes BETWEEN 5 AND 720)
  AND (duration_min_minutes IS NULL OR duration_max_minutes IS NULL OR duration_min_minutes <= duration_max_minutes)
  AND (duration_default_minutes IS NULL OR (
        duration_default_minutes >= COALESCE(duration_min_minutes, 5)
    AND duration_default_minutes <= COALESCE(duration_max_minutes, 720)))
  AND buffer_minutes BETWEEN 0 AND 120
  AND (price_amount IS NULL OR price_amount >= 0)
);

-- ─── Profesionales ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS professionals (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  phone       TEXT CHECK (phone IS NULL OR phone ~ '^[+0-9 ()-]{8,25}$'),
  email       TEXT CHECK (email IS NULL OR (char_length(email) <= 120 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  color       TEXT NOT NULL DEFAULT '#B99B7D' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS professional_services (
  professional_id UUID NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  service_id      UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  PRIMARY KEY (professional_id, service_id)
);

-- Horario del negocio por día de la semana (0 = domingo … 6 = sábado)
CREATE TABLE IF NOT EXISTS business_hours (
  weekday    SMALLINT PRIMARY KEY CHECK (weekday BETWEEN 0 AND 6),
  is_open    BOOLEAN NOT NULL DEFAULT TRUE,
  open_time  TIME,
  close_time TIME,
  CHECK (NOT is_open OR (open_time IS NOT NULL AND close_time IS NOT NULL AND open_time < close_time))
);
-- Horario publicado: Lun – Sáb 9:00 AM – 6:00 PM
INSERT INTO business_hours (weekday, is_open, open_time, close_time) VALUES
  (0, FALSE, NULL, NULL),
  (1, TRUE, '09:00', '18:00'), (2, TRUE, '09:00', '18:00'), (3, TRUE, '09:00', '18:00'),
  (4, TRUE, '09:00', '18:00'), (5, TRUE, '09:00', '18:00'), (6, TRUE, '09:00', '18:00')
ON CONFLICT (weekday) DO NOTHING;

-- Turnos de cada profesional (varios por día = descansos entre turnos)
CREATE TABLE IF NOT EXISTS professional_hours (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id UUID NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  weekday         SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  CHECK (start_time < end_time),
  EXCLUDE USING gist (
    professional_id WITH =, weekday WITH =,
    tsrange('2000-01-01'::date + start_time, '2000-01-01'::date + end_time, '[)') WITH &&
  )
);

-- Bloqueos: descansos, vacaciones, feriados o bloqueos manuales.
-- professional_id NULL = aplica a todo el salón.
CREATE TABLE IF NOT EXISTS blocked_times (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id UUID REFERENCES professionals(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL DEFAULT 'block' CHECK (kind IN ('block', 'break', 'vacation', 'holiday')),
  starts_at       TIMESTAMPTZ NOT NULL,
  ends_at         TIMESTAMPTZ NOT NULL,
  reason          TEXT CHECK (reason IS NULL OR char_length(reason) <= 200),
  created_by      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_blocked_times_range ON blocked_times USING gist (professional_id, tstzrange(starts_at, ends_at, '[)'));

-- ─── Clientes ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customers (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  phone                TEXT NOT NULL CHECK (phone ~ '^[+0-9 ()-]{8,25}$'),
  phone_normalized     TEXT NOT NULL UNIQUE CHECK (phone_normalized ~ '^[0-9]{8,15}$'),
  email                TEXT CHECK (email IS NULL OR (char_length(email) <= 120 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  notify_whatsapp      BOOLEAN NOT NULL DEFAULT FALSE,   -- solo con consentimiento
  whatsapp_consent_at  TIMESTAMPTZ,
  status               TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  notes                TEXT CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers (lower(name));

-- Teléfono normalizado: solo dígitos; números locales de 8 dígitos → 503XXXXXXXX
CREATE OR REPLACE FUNCTION normalize_phone(p TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN d IS NULL OR length(d) < 8 OR length(d) > 15 THEN NULL
    WHEN length(d) = 8 THEN '503' || d
    ELSE d END
  FROM (SELECT NULLIF(regexp_replace(COALESCE(p, ''), '\D', '', 'g'), '') AS d) x
$$;

-- ─── Citas: cada una guarda su propia duración, precio y horario ────
ALTER TABLE appointments ALTER COLUMN date DROP NOT NULL;
ALTER TABLE appointments ALTER COLUMN time DROP NOT NULL;
DROP INDEX IF EXISTS uniq_active_slot;              -- de 002: impedía 2 profesionales a la misma hora
ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_status_check;

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS customer_id      UUID REFERENCES customers(id) ON DELETE RESTRICT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS professional_id  UUID REFERENCES professionals(id) ON DELETE RESTRICT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS service_id       UUID REFERENCES services(id) ON DELETE SET NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS price_snapshot   TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS price_amount     NUMERIC(10,2);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS duration_minutes INTEGER;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS buffer_minutes   INTEGER NOT NULL DEFAULT 0;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS starts_at        TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS ends_at          TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS blocked_until    TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS source           TEXT NOT NULL DEFAULT 'web';
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booking_code     TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS idempotency_key  TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS cancelled_at     TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS cancel_reason    TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE appointments ADD CONSTRAINT appointments_status_check
  CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed', 'no_show'));
ALTER TABLE appointments ADD CONSTRAINT appointments_source_check CHECK (source IN ('web', 'admin', 'legacy'));
ALTER TABLE appointments ADD CONSTRAINT appointments_times_valid CHECK (
  starts_at IS NULL OR (
    ends_at > starts_at
    AND blocked_until >= ends_at
    AND duration_minutes BETWEEN 5 AND 720
    AND ends_at = starts_at + make_interval(mins => duration_minutes)
    AND blocked_until = ends_at + make_interval(mins => buffer_minutes)
  )
);
ALTER TABLE appointments ADD CONSTRAINT appointments_cancel_reason_len CHECK (cancel_reason IS NULL OR char_length(cancel_reason) <= 300);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_appointments_booking_code ON appointments (booking_code);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_appointments_idempotency ON appointments (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_appointments_starts ON appointments (starts_at);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON appointments (customer_id);
CREATE INDEX IF NOT EXISTS idx_appointments_professional ON appointments (professional_id, starts_at);

-- Regla de oro: un profesional no puede tener dos citas activas que se crucen.
-- Intervalo [inicio, fin + preparación): una cita puede empezar justo cuando termina otra.
-- Lo garantiza la base de datos, incluso con reservas simultáneas.
ALTER TABLE appointments ADD CONSTRAINT appointments_no_overlap EXCLUDE USING gist (
  professional_id WITH =,
  tstzrange(starts_at, blocked_until, '[)') WITH &&
) WHERE (status IN ('pending', 'confirmed') AND professional_id IS NOT NULL AND starts_at IS NOT NULL);

-- Citas antiguas (antes de la agenda) quedan marcadas como 'legacy'
UPDATE appointments SET source = 'legacy' WHERE starts_at IS NULL AND source = 'web';

-- ─── Historial de cambios ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS appointment_history (
  id              BIGSERIAL PRIMARY KEY,
  appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  actor           TEXT NOT NULL,
  action          TEXT NOT NULL,
  details         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_history_appointment ON appointment_history (appointment_id, created_at);

-- ─── Notificaciones (cola persistente) ──────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id       UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  kind                 TEXT NOT NULL CHECK (kind IN ('confirmation', 'reminder_24h', 'reminder_2h', 'cancellation', 'reschedule')),
  channel              TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp')),
  recipient            TEXT NOT NULL CHECK (recipient ~ '^[0-9]{8,15}$'),
  scheduled_for        TIMESTAMPTZ NOT NULL,
  status               TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'cancelled')),
  attempts             INTEGER NOT NULL DEFAULT 0,
  last_attempt_at      TIMESTAMPTZ,
  sent_at              TIMESTAMPTZ,
  provider_message_id  TEXT,
  provider_response    JSONB,
  last_error           TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (appointment_id, kind, scheduled_for)
);
CREATE INDEX IF NOT EXISTS idx_notifications_due ON notifications (status, scheduled_for);

-- ─── Personal (acceso a la agenda) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS staff_users (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username         TEXT NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9._-]{3,40}$'),
  display_name     TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 80),
  email            TEXT UNIQUE CHECK (email IS NULL OR (char_length(email) <= 120 AND email = lower(email) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  password_hash    TEXT NOT NULL,
  role             TEXT NOT NULL CHECK (role IN ('admin', 'professional')),
  professional_id  UUID REFERENCES professionals(id) ON DELETE SET NULL,
  active           BOOLEAN NOT NULL DEFAULT TRUE,
  totp_secret_enc  TEXT,                       -- secreto TOTP cifrado (AES-256-GCM) por la app
  totp_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
  failed_attempts  INTEGER NOT NULL DEFAULT 0,
  locked_until     TIMESTAMPTZ,
  last_login_at    TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (role = 'admin' OR professional_id IS NOT NULL)
);

-- Sesiones revocables (se guarda solo el hash del token)
CREATE TABLE IF NOT EXISTS staff_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),   -- para cerrar sesiones inactivas
  revoked_at  TIMESTAMPTZ,
  ip_hash     TEXT,
  user_agent  TEXT CHECK (user_agent IS NULL OR char_length(user_agent) <= 200)
);
CREATE INDEX IF NOT EXISTS idx_staff_sessions_user ON staff_sessions (user_id);

-- Registro persistente de accesos al panel (sin contraseñas ni tokens)
CREATE TABLE IF NOT EXISTS staff_access_log (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES staff_users(id) ON DELETE SET NULL,
  username    TEXT,
  event       TEXT NOT NULL CHECK (event IN ('login_success', 'login_failed', 'login_locked', 'login_rate_limited',
                'mfa_failed', 'recovery_code_used', 'logout', 'session_expired', 'sessions_revoked',
                'password_changed', 'mfa_enabled', 'mfa_disabled', 'recovery_codes_generated')),
  ip_hash     TEXT,
  user_agent  TEXT CHECK (user_agent IS NULL OR char_length(user_agent) <= 200),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_access_log_created ON staff_access_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_access_log_user ON staff_access_log (user_id, created_at DESC);

-- Códigos de recuperación de un solo uso (por si se pierde el teléfono con la app de códigos)
CREATE TABLE IF NOT EXISTS staff_recovery_codes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,           -- HMAC-SHA256 del código; el código nunca se guarda
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, code_hash)
);

-- Límite de solicitudes compartido entre todas las instancias del servidor
CREATE TABLE IF NOT EXISTS rate_limits (
  key           TEXT PRIMARY KEY,
  count         INTEGER NOT NULL,
  window_start  TIMESTAMPTZ NOT NULL
);

-- Protección contra repetición de solicitudes firmadas (sitio → agenda)
CREATE TABLE IF NOT EXISTS integration_nonces (
  nonce        TEXT PRIMARY KEY,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══ Funciones del motor de agenda ══════════════════════════════════

CREATE OR REPLACE FUNCTION hit_rate_limit(p_key TEXT, p_limit INTEGER, p_window_seconds INTEGER)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE v_count INTEGER;
BEGIN
  INSERT INTO rate_limits AS r (key, count, window_start) VALUES (p_key, 1, NOW())
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN r.window_start < NOW() - make_interval(secs => p_window_seconds) THEN 1 ELSE r.count + 1 END,
    window_start = CASE WHEN r.window_start < NOW() - make_interval(secs => p_window_seconds) THEN NOW() ELSE r.window_start END
  RETURNING count INTO v_count;
  RETURN v_count <= p_limit;
END $$;

-- Profesionales libres para un intervalo exacto (hora de inicio + duración + preparación).
-- Comprueba: activo, autorizado para el servicio, horario del negocio,
-- turno del profesional, bloqueos/descansos/vacaciones y citas existentes.
CREATE OR REPLACE FUNCTION free_professionals(
  p_service_id UUID, p_starts_at TIMESTAMPTZ, p_duration_minutes INTEGER, p_buffer_minutes INTEGER,
  p_professional_id UUID DEFAULT NULL, p_ignore_appointment UUID DEFAULT NULL
) RETURNS SETOF UUID LANGUAGE sql STABLE AS $$
  WITH s AS (SELECT timezone FROM agenda_settings WHERE id),
  t AS (
    SELECT (p_starts_at AT TIME ZONE s.timezone) AS local_start,
           (p_starts_at AT TIME ZONE s.timezone) + make_interval(mins => p_duration_minutes) AS local_end,
           tstzrange(p_starts_at, p_starts_at + make_interval(mins => p_duration_minutes + p_buffer_minutes), '[)') AS busy
    FROM s
  )
  SELECT p.id
  FROM professionals p
  JOIN professional_services ps ON ps.professional_id = p.id AND ps.service_id = p_service_id
  CROSS JOIN t
  WHERE p.active
    AND (p_professional_id IS NULL OR p.id = p_professional_id)
    AND EXISTS (
      SELECT 1 FROM business_hours bh
      WHERE bh.is_open AND bh.weekday = EXTRACT(DOW FROM t.local_start)::int
        AND t.local_start >= t.local_start::date + bh.open_time
        AND t.local_end   <= t.local_start::date + bh.close_time)
    AND EXISTS (
      SELECT 1 FROM professional_hours ph
      WHERE ph.professional_id = p.id AND ph.weekday = EXTRACT(DOW FROM t.local_start)::int
        AND t.local_start >= t.local_start::date + ph.start_time
        AND t.local_end   <= t.local_start::date + ph.end_time)
    AND NOT EXISTS (
      SELECT 1 FROM blocked_times b
      WHERE (b.professional_id = p.id OR b.professional_id IS NULL)
        AND tstzrange(b.starts_at, b.ends_at, '[)') && t.busy)
    AND NOT EXISTS (
      SELECT 1 FROM appointments a
      WHERE a.professional_id = p.id
        AND a.status IN ('pending', 'confirmed')
        AND a.starts_at IS NOT NULL
        AND (p_ignore_appointment IS NULL OR a.id <> p_ignore_appointment)
        AND tstzrange(a.starts_at, a.blocked_until, '[)') && t.busy)
$$;

-- Horarios disponibles de un día para un servicio (cuadrícula según agenda_settings)
CREATE OR REPLACE FUNCTION available_slots(
  p_service_id UUID, p_date DATE,
  p_professional_id UUID DEFAULT NULL, p_duration_minutes INTEGER DEFAULT NULL,
  p_ignore_appointment UUID DEFAULT NULL, p_admin BOOLEAN DEFAULT FALSE
) RETURNS TABLE (starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ, professional_ids UUID[])
LANGUAGE sql STABLE AS $$
  WITH s AS (SELECT * FROM agenda_settings WHERE id),
  svc AS (
    SELECT COALESCE(p_duration_minutes, duration_default_minutes) AS dur, buffer_minutes AS buf
    FROM services
    WHERE id = p_service_id AND active AND COALESCE(p_duration_minutes, duration_default_minutes) IS NOT NULL
  ),
  bh AS (
    SELECT open_time, close_time FROM business_hours
    WHERE weekday = EXTRACT(DOW FROM p_date)::int AND is_open
  ),
  grid AS (
    SELECT (g AT TIME ZONE s.timezone) AS st, svc.dur, svc.buf
    FROM s, svc, bh,
         generate_series(p_date + bh.open_time,
                         p_date + bh.close_time - make_interval(mins => svc.dur),
                         make_interval(mins => s.slot_step_minutes)) AS g
    WHERE p_admin OR (
      (g AT TIME ZONE s.timezone) >= NOW() + make_interval(mins => s.min_lead_minutes)
      AND p_date <= (NOW() AT TIME ZONE s.timezone)::date + s.max_days_ahead)
  )
  SELECT grid.st, grid.st + make_interval(mins => grid.dur),
         ARRAY(SELECT f FROM free_professionals(p_service_id, grid.st, grid.dur, grid.buf,
                                                p_professional_id, p_ignore_appointment) f ORDER BY f)
  FROM grid
  WHERE EXISTS (SELECT 1 FROM free_professionals(p_service_id, grid.st, grid.dur, grid.buf,
                                                 p_professional_id, p_ignore_appointment))
  ORDER BY grid.st
$$;

-- Programa (o reprograma) las notificaciones de una cita.
-- p_event: 'created' | 'rescheduled' | 'cancelled'
CREATE OR REPLACE FUNCTION schedule_notifications(p_appointment_id UUID, p_event TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
  a appointments;
  c customers;
BEGIN
  SELECT * INTO a FROM appointments WHERE id = p_appointment_id;
  IF NOT FOUND OR a.starts_at IS NULL THEN RETURN; END IF;

  -- Toda reprogramación o cancelación anula lo que estaba pendiente
  IF p_event IN ('rescheduled', 'cancelled') THEN
    UPDATE notifications SET status = 'cancelled', updated_at = NOW()
    WHERE appointment_id = a.id AND status = 'pending';
  END IF;

  SELECT * INTO c FROM customers WHERE id = a.customer_id;
  IF NOT FOUND OR NOT c.notify_whatsapp OR c.status <> 'active' THEN RETURN; END IF;

  IF p_event = 'cancelled' THEN
    INSERT INTO notifications (appointment_id, kind, recipient, scheduled_for)
    VALUES (a.id, 'cancellation', c.phone_normalized, NOW())
    ON CONFLICT DO NOTHING;
    RETURN;
  END IF;

  INSERT INTO notifications (appointment_id, kind, recipient, scheduled_for)
  VALUES (a.id, CASE WHEN p_event = 'created' THEN 'confirmation' ELSE 'reschedule' END, c.phone_normalized, NOW())
  ON CONFLICT DO NOTHING;

  -- Recordatorios solo si todavía están en el futuro
  IF a.starts_at - INTERVAL '24 hours' > NOW() + INTERVAL '5 minutes' THEN
    INSERT INTO notifications (appointment_id, kind, recipient, scheduled_for)
    VALUES (a.id, 'reminder_24h', c.phone_normalized, a.starts_at - INTERVAL '24 hours')
    ON CONFLICT DO NOTHING;
  END IF;
  IF a.starts_at - INTERVAL '2 hours' > NOW() + INTERVAL '5 minutes' THEN
    INSERT INTO notifications (appointment_id, kind, recipient, scheduled_for)
    VALUES (a.id, 'reminder_2h', c.phone_normalized, a.starts_at - INTERVAL '2 hours')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- Crea una reserva de forma atómica. Devuelve la cita creada.
-- Errores (SQLSTATE P0001, mensaje): SERVICE_UNAVAILABLE, SERVICE_DURATION_NOT_SET,
-- INVALID_DURATION, INVALID_PHONE, INVALID_NAME, SLOT_IN_PAST, SLOT_TOO_FAR,
-- SLOT_NOT_ON_GRID, NO_AVAILABILITY
CREATE OR REPLACE FUNCTION book_appointment(
  p_service_id UUID, p_starts_at TIMESTAMPTZ, p_customer_name TEXT, p_customer_phone TEXT,
  p_professional_id UUID DEFAULT NULL, p_duration_minutes INTEGER DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL, p_source TEXT DEFAULT 'web', p_actor TEXT DEFAULT 'cliente-web',
  p_customer_email TEXT DEFAULT NULL, p_notes TEXT DEFAULT NULL, p_admin BOOLEAN DEFAULT FALSE,
  p_whatsapp_consent BOOLEAN DEFAULT FALSE
) RETURNS appointments LANGUAGE plpgsql AS $$
DECLARE
  v_existing appointments;
  v_svc services;
  v_s agenda_settings;
  v_local TIMESTAMP;
  v_date DATE;
  v_dur INTEGER;
  v_phone TEXT;
  v_customer UUID;
  v_pid UUID;
  v_appt appointments;
  v_open TIME;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing FROM appointments WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN RETURN v_existing; END IF;
  END IF;

  SELECT * INTO v_svc FROM services WHERE id = p_service_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_UNAVAILABLE'; END IF;

  IF p_duration_minutes IS NOT NULL AND NOT p_admin THEN
    RAISE EXCEPTION 'INVALID_DURATION';            -- el público siempre usa la predeterminada
  END IF;
  v_dur := COALESCE(p_duration_minutes, v_svc.duration_default_minutes);
  IF v_dur IS NULL THEN RAISE EXCEPTION 'SERVICE_DURATION_NOT_SET'; END IF;
  IF v_dur < 5 OR v_dur > 720 THEN RAISE EXCEPTION 'INVALID_DURATION'; END IF;

  IF p_customer_name IS NULL OR char_length(btrim(p_customer_name)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'INVALID_NAME';
  END IF;
  v_phone := normalize_phone(p_customer_phone);
  IF v_phone IS NULL THEN RAISE EXCEPTION 'INVALID_PHONE'; END IF;

  SELECT * INTO v_s FROM agenda_settings WHERE id;
  v_local := p_starts_at AT TIME ZONE v_s.timezone;
  v_date := v_local::date;

  IF NOT p_admin THEN
    IF p_starts_at < NOW() + make_interval(mins => v_s.min_lead_minutes) THEN RAISE EXCEPTION 'SLOT_IN_PAST'; END IF;
    IF v_date > (NOW() AT TIME ZONE v_s.timezone)::date + v_s.max_days_ahead THEN RAISE EXCEPTION 'SLOT_TOO_FAR'; END IF;
    SELECT open_time INTO v_open FROM business_hours WHERE weekday = EXTRACT(DOW FROM v_date)::int AND is_open;
    IF v_open IS NULL
       OR (EXTRACT(EPOCH FROM (v_local - (v_date + v_open)))::int / 60) % v_s.slot_step_minutes <> 0
       OR EXTRACT(SECOND FROM v_local) <> 0 THEN
      RAISE EXCEPTION 'SLOT_NOT_ON_GRID';
    END IF;
  END IF;

  INSERT INTO customers AS cu (name, phone, phone_normalized, email)
  VALUES (btrim(p_customer_name), btrim(p_customer_phone), v_phone, NULLIF(btrim(COALESCE(p_customer_email, '')), ''))
  ON CONFLICT (phone_normalized) DO UPDATE SET updated_at = NOW(), email = COALESCE(cu.email, EXCLUDED.email)
  RETURNING id INTO v_customer;

  -- Consentimiento expreso para avisos por WhatsApp (se guarda la fecha)
  IF p_whatsapp_consent THEN
    UPDATE customers SET notify_whatsapp = TRUE, whatsapp_consent_at = COALESCE(whatsapp_consent_at, NOW()), updated_at = NOW()
    WHERE id = v_customer;
  END IF;

  -- Asignación equilibrada: primero quien tiene menos citas activas ese día
  FOR v_pid IN
    SELECT f.pid FROM free_professionals(p_service_id, p_starts_at, v_dur, v_svc.buffer_minutes, p_professional_id, NULL) AS f(pid)
    ORDER BY (SELECT COUNT(*) FROM appointments a
              WHERE a.professional_id = f.pid AND a.status IN ('pending', 'confirmed', 'completed')
                AND (a.starts_at AT TIME ZONE v_s.timezone)::date = v_date),
             random()
  LOOP
    BEGIN
      INSERT INTO appointments (
        name, phone, service, date, time, status, notes,
        customer_id, professional_id, service_id, price_snapshot, price_amount,
        duration_minutes, buffer_minutes, starts_at, ends_at, blocked_until,
        source, booking_code, idempotency_key)
      VALUES (
        btrim(p_customer_name), btrim(p_customer_phone), v_svc.name, v_date, to_char(v_local, 'FMHH12:MI AM'),
        'confirmed', NULLIF(btrim(COALESCE(p_notes, '')), ''),
        v_customer, v_pid, v_svc.id, v_svc.price, v_svc.price_amount,
        v_dur, v_svc.buffer_minutes, p_starts_at, p_starts_at + make_interval(mins => v_dur),
        p_starts_at + make_interval(mins => v_dur + v_svc.buffer_minutes),
        p_source, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), p_idempotency_key)
      RETURNING * INTO v_appt;
      EXIT;
    EXCEPTION
      WHEN exclusion_violation THEN
        CONTINUE;                                     -- otra reserva simultánea tomó a este profesional
      WHEN unique_violation THEN
        SELECT * INTO v_existing FROM appointments WHERE idempotency_key = p_idempotency_key;
        IF FOUND THEN RETURN v_existing; END IF;      -- doble envío del mismo formulario
        RAISE;
    END;
  END LOOP;

  IF v_appt.id IS NULL THEN RAISE EXCEPTION 'NO_AVAILABILITY'; END IF;

  INSERT INTO appointment_history (appointment_id, actor, action, details)
  VALUES (v_appt.id, p_actor, 'created', jsonb_build_object(
    'source', p_source, 'service', v_svc.name, 'starts_at', v_appt.starts_at,
    'duration_minutes', v_dur, 'professional_id', v_pid));

  PERFORM schedule_notifications(v_appt.id, 'created');
  RETURN v_appt;
END $$;

-- Reprogramar: nueva hora, duración y/o profesional. Comprueba disponibilidad
-- ignorando la propia cita; el horario anterior queda libre al actualizar.
CREATE OR REPLACE FUNCTION reschedule_appointment(
  p_id UUID, p_starts_at TIMESTAMPTZ, p_duration_minutes INTEGER, p_professional_id UUID, p_actor TEXT
) RETURNS appointments LANGUAGE plpgsql AS $$
DECLARE a appointments; v_new appointments; v_dur INTEGER; v_pid UUID;
BEGIN
  SELECT * INTO a FROM appointments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF a.status NOT IN ('pending', 'confirmed') OR a.starts_at IS NULL THEN RAISE EXCEPTION 'NOT_EDITABLE'; END IF;

  v_dur := COALESCE(p_duration_minutes, a.duration_minutes);
  IF v_dur < 5 OR v_dur > 720 THEN RAISE EXCEPTION 'INVALID_DURATION'; END IF;

  SELECT f INTO v_pid FROM free_professionals(a.service_id, p_starts_at, v_dur, a.buffer_minutes,
                                              COALESCE(p_professional_id, a.professional_id), a.id) f LIMIT 1;
  IF v_pid IS NULL THEN RAISE EXCEPTION 'NO_AVAILABILITY'; END IF;

  BEGIN
    UPDATE appointments SET
      starts_at = p_starts_at,
      duration_minutes = v_dur,
      ends_at = p_starts_at + make_interval(mins => v_dur),
      blocked_until = p_starts_at + make_interval(mins => v_dur + a.buffer_minutes),
      professional_id = v_pid,
      date = (p_starts_at AT TIME ZONE (SELECT timezone FROM agenda_settings WHERE id))::date,
      time = to_char(p_starts_at AT TIME ZONE (SELECT timezone FROM agenda_settings WHERE id), 'FMHH12:MI AM'),
      updated_at = NOW()
    WHERE id = p_id RETURNING * INTO v_new;
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'NO_AVAILABILITY';
  END;

  INSERT INTO appointment_history (appointment_id, actor, action, details)
  VALUES (p_id, p_actor, 'rescheduled', jsonb_build_object(
    'from', jsonb_build_object('starts_at', a.starts_at, 'duration_minutes', a.duration_minutes, 'professional_id', a.professional_id),
    'to',   jsonb_build_object('starts_at', v_new.starts_at, 'duration_minutes', v_new.duration_minutes, 'professional_id', v_new.professional_id)));

  -- Solo se avisa al cliente si cambió la fecha/hora
  IF v_new.starts_at <> a.starts_at THEN
    PERFORM schedule_notifications(p_id, 'rescheduled');
  END IF;
  RETURN v_new;
END $$;

CREATE OR REPLACE FUNCTION cancel_appointment(p_id UUID, p_reason TEXT, p_actor TEXT, p_notify BOOLEAN DEFAULT TRUE)
RETURNS appointments LANGUAGE plpgsql AS $$
DECLARE a appointments; v appointments;
BEGIN
  SELECT * INTO a FROM appointments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF a.status NOT IN ('pending', 'confirmed') THEN RAISE EXCEPTION 'NOT_EDITABLE'; END IF;

  UPDATE appointments SET status = 'cancelled', cancelled_at = NOW(),
         cancel_reason = NULLIF(btrim(COALESCE(p_reason, '')), ''), updated_at = NOW()
  WHERE id = p_id RETURNING * INTO v;

  INSERT INTO appointment_history (appointment_id, actor, action, details)
  VALUES (p_id, p_actor, 'cancelled', jsonb_build_object('reason', v.cancel_reason, 'notify', p_notify));

  IF p_notify THEN
    PERFORM schedule_notifications(p_id, 'cancelled');
  ELSE
    UPDATE notifications SET status = 'cancelled', updated_at = NOW()
    WHERE appointment_id = p_id AND status = 'pending';
  END IF;
  RETURN v;
END $$;

-- Cambios de estado simples: confirmada / completada / no asistió
CREATE OR REPLACE FUNCTION set_appointment_status(p_id UUID, p_status TEXT, p_actor TEXT)
RETURNS appointments LANGUAGE plpgsql AS $$
DECLARE a appointments; v appointments;
BEGIN
  IF p_status NOT IN ('confirmed', 'completed', 'no_show') THEN RAISE EXCEPTION 'INVALID_STATUS'; END IF;
  SELECT * INTO a FROM appointments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF a.status = 'cancelled' THEN RAISE EXCEPTION 'NOT_EDITABLE'; END IF;

  UPDATE appointments SET status = p_status, updated_at = NOW() WHERE id = p_id RETURNING * INTO v;
  INSERT INTO appointment_history (appointment_id, actor, action, details)
  VALUES (p_id, p_actor, 'status_changed', jsonb_build_object('from', a.status, 'to', p_status));

  -- Ya atendida o ausente: no tiene sentido recordarle
  IF p_status IN ('completed', 'no_show') THEN
    UPDATE notifications SET status = 'cancelled', updated_at = NOW()
    WHERE appointment_id = p_id AND status = 'pending';
  END IF;
  RETURN v;
END $$;

-- Toma notificaciones vencidas para enviarlas (sin que dos procesos tomen la misma)
CREATE OR REPLACE FUNCTION claim_due_notifications(p_limit INTEGER DEFAULT 20)
RETURNS SETOF notifications LANGUAGE plpgsql AS $$
BEGIN
  -- Envíos que quedaron "en curso" por una caída: no se reintentan a ciegas
  -- (el proveedor pudo haberlos aceptado); quedan como fallidos para revisión.
  UPDATE notifications SET status = 'failed', last_error = 'Resultado desconocido: el proceso se interrumpió durante el envío', updated_at = NOW()
  WHERE status = 'sending' AND last_attempt_at < NOW() - INTERVAL '10 minutes';

  RETURN QUERY
  UPDATE notifications n SET status = 'sending', attempts = n.attempts + 1, last_attempt_at = NOW(), updated_at = NOW()
  WHERE n.id IN (
    SELECT id FROM notifications
    WHERE status = 'pending' AND scheduled_for <= NOW() AND attempts < 5
    ORDER BY scheduled_for
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED)
  RETURNING n.*;
END $$;

-- ═══ Permisos: nada para los roles públicos; solo agenda_app ═════════
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['agenda_settings','professionals','professional_services','business_hours',
    'professional_hours','blocked_times','customers','appointments','appointment_history',
    'notifications','staff_users','staff_sessions','staff_access_log','staff_recovery_codes','rate_limits','integration_nonces','services']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO agenda_app', t);
    EXECUTE format('DROP POLICY IF EXISTS agenda_app_all ON %I', t);
    EXECUTE format('CREATE POLICY agenda_app_all ON %I FOR ALL TO agenda_app USING (TRUE) WITH CHECK (TRUE)', t);
  END LOOP;
END $$;
-- Los servicios activos siguen siendo de lectura pública (política de 001)
GRANT SELECT ON services TO anon, authenticated;

GRANT USAGE ON SEQUENCE appointment_history_id_seq, staff_access_log_id_seq TO agenda_app;

REVOKE EXECUTE ON FUNCTION hit_rate_limit(TEXT, INTEGER, INTEGER), free_professionals(UUID, TIMESTAMPTZ, INTEGER, INTEGER, UUID, UUID),
  available_slots(UUID, DATE, UUID, INTEGER, UUID, BOOLEAN), schedule_notifications(UUID, TEXT),
  book_appointment(UUID, TIMESTAMPTZ, TEXT, TEXT, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN),
  reschedule_appointment(UUID, TIMESTAMPTZ, INTEGER, UUID, TEXT), cancel_appointment(UUID, TEXT, TEXT, BOOLEAN),
  set_appointment_status(UUID, TEXT, TEXT), claim_due_notifications(INTEGER)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hit_rate_limit(TEXT, INTEGER, INTEGER), free_professionals(UUID, TIMESTAMPTZ, INTEGER, INTEGER, UUID, UUID),
  available_slots(UUID, DATE, UUID, INTEGER, UUID, BOOLEAN), schedule_notifications(UUID, TEXT),
  book_appointment(UUID, TIMESTAMPTZ, TEXT, TEXT, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN),
  reschedule_appointment(UUID, TIMESTAMPTZ, INTEGER, UUID, TEXT), cancel_appointment(UUID, TEXT, TEXT, BOOLEAN),
  set_appointment_status(UUID, TEXT, TEXT), claim_due_notifications(INTEGER), normalize_phone(TEXT)
  TO agenda_app;
