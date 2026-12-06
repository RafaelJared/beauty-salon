-- ═══════════════════════════════════════════════════════════════════
--  002 — Endurecimiento de seguridad (AURÉ Beauty Lounge)
--
--  Ejecutar en Supabase → SQL Editor DESPUÉS de hacer un respaldo
--  (Database → Backups). No borra datos: solo cambia permisos y añade
--  restricciones. Si alguna restricción falla, es porque ya existen filas
--  que no la cumplen: revísalas antes de volver a ejecutar.
-- ═══════════════════════════════════════════════════════════════════

-- 1. RLS siempre activo (también para el dueño de la tabla)
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE services     ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments FORCE ROW LEVEL SECURITY;
ALTER TABLE services     FORCE ROW LEVEL SECURITY;

-- 2. Quitar la inserción pública directa de citas.
--    La clave anónima es pública (está en el navegador), y con esta política
--    cualquiera podía insertar filas sin pasar por el sitio. Las citas se
--    crean solo desde el servidor (/api/appointments), que valida los datos
--    y limita los envíos, usando la clave de servicio.
DROP POLICY IF EXISTS "Anyone can book" ON appointments;

-- 3. Las políticas para service_role son innecesarias (esa clave ya salta
--    RLS) y se eliminan para que la intención quede clara.
DROP POLICY IF EXISTS "Service role reads all" ON appointments;
DROP POLICY IF EXISTS "Service role updates"   ON appointments;

-- 4. Mínimo privilegio para los roles públicos de la API de Supabase
REVOKE ALL ON appointments FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON services FROM anon, authenticated;
GRANT SELECT ON services TO anon, authenticated;   -- sigue sujeto a "Services are public"

-- 5. Restricciones de formato y tamaño (defensa en profundidad)
ALTER TABLE appointments
  ADD CONSTRAINT appointments_name_len    CHECK (char_length(name) BETWEEN 1 AND 80),
  ADD CONSTRAINT appointments_phone_fmt   CHECK (phone ~ '^[+0-9 ()-]{8,25}$'),
  ADD CONSTRAINT appointments_service_len CHECK (char_length(service) BETWEEN 1 AND 80),
  ADD CONSTRAINT appointments_time_fmt    CHECK (time ~ '^(1[0-2]|[1-9]):[0-5][0-9] (AM|PM)$'),
  ADD CONSTRAINT appointments_notes_len   CHECK (notes IS NULL OR char_length(notes) <= 1000);

ALTER TABLE services
  ADD CONSTRAINT services_name_len        CHECK (char_length(name) BETWEEN 1 AND 80),
  ADD CONSTRAINT services_description_len CHECK (description IS NULL OR char_length(description) <= 500),
  ADD CONSTRAINT services_price_len       CHECK (price IS NULL OR char_length(price) <= 40),
  ADD CONSTRAINT services_duration_len    CHECK (duration IS NULL OR char_length(duration) <= 40);

-- 6. Evitar dos citas activas en el mismo horario (antes solo lo revisaba la app)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_slot
  ON appointments (date, time)
  WHERE status IN ('pending', 'confirmed');
