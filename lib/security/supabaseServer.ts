// Cliente de Supabase con la clave de servicio. SOLO para rutas de API del
// servidor: esta clave salta las reglas RLS, por eso cada ruta que la usa
// debe validar la sesión de administrador antes de leer o modificar datos.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function getServiceSupabase(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error("getServiceSupabase() solo puede usarse en el servidor");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!client) {
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}
