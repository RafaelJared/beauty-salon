// Conexión a PostgreSQL (Supabase). Todas las consultas usan plantillas
// parametrizadas de `postgres`: los valores nunca se concatenan al SQL.
import postgres from "postgres";

declare global {
  // eslint-disable-next-line no-var
  var __agendaSql: ReturnType<typeof postgres> | undefined;
}

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL no está configurada");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return postgres(url, {
    max: Number(process.env.DB_POOL_MAX ?? (local ? 1 : 5)),
    prepare: false,                 // requerido por el "transaction pooler" de Supabase
    ssl: local ? false : "require",
    idle_timeout: Number(process.env.DB_IDLE_TIMEOUT ?? 20),   // segundos; en local se usa 1 (ver scripts/local-db.mjs)
    connect_timeout: 10,
    onnotice: () => {},
    types: {
      // numeric → number (precios); bigint → number (contadores)
      numeric: { to: 1700, from: [1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
  });
}

export function db() {
  if (!globalThis.__agendaSql) globalThis.__agendaSql = create();
  return globalThis.__agendaSql;
}

export const dbConfigured = () => Boolean(process.env.DATABASE_URL);

/** Códigos que lanzan las funciones SQL (RAISE EXCEPTION '…') → mensaje y estado HTTP */
const ENGINE_ERRORS: Record<string, [number, string]> = {
  SERVICE_UNAVAILABLE: [404, "Ese servicio no está disponible para reservas en línea."],
  SERVICE_DURATION_NOT_SET: [409, "Este servicio aún no tiene una duración configurada. Escríbenos por WhatsApp para agendarlo."],
  INVALID_DURATION: [400, "Duración inválida."],
  INVALID_PHONE: [400, "Escribe un número de teléfono válido."],
  INVALID_NAME: [400, "Escribe tu nombre."],
  INVALID_STATUS: [400, "Estado inválido."],
  SLOT_IN_PAST: [409, "Ese horario ya no está disponible. Elige otro."],
  SLOT_TOO_FAR: [400, "Esa fecha está demasiado lejos para reservar en línea."],
  SLOT_NOT_ON_GRID: [400, "Horario inválido."],
  NO_AVAILABILITY: [409, "Ese horario acaba de ocuparse. Elige otro, por favor."],
  NOT_FOUND: [404, "Cita no encontrada."],
  NOT_EDITABLE: [409, "Esta cita ya no se puede modificar."],
};

export function engineError(e: unknown): { status: number; message: string } | null {
  const err = e as { code?: string; message?: string };
  if (err?.code === "P0001" && err.message && ENGINE_ERRORS[err.message]) {
    const [status, message] = ENGINE_ERRORS[err.message];
    return { status, message };
  }
  if (err?.code === "23P01") return { status: 409, message: ENGINE_ERRORS.NO_AVAILABILITY[1] };
  if (err?.code === "23514") return { status: 400, message: "Los datos no cumplen las reglas de la agenda." };
  if (err?.code === "23505") return { status: 409, message: "Ya existe un registro con esos datos." };
  if (err?.code === "23503") return { status: 409, message: "No se puede: el registro está en uso." };
  return null;
}
