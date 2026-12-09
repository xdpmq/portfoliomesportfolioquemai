// Cliente de Supabase compartido por toda el área de clientes (/clients/).
// La clave publicable puede ir en el navegador: lo que cada usuario ve lo decide RLS en la base de datos.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';

export const SUPABASE_URL = 'https://mybpxhhpuptovfudjdky.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_IKdBG3gfUHivDYLgs99sHA_5KXVeN1O';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
window.sb = sb;

export async function session() {
  const { data } = await sb.auth.getSession();
  return data.session;
}

// public.is_admin() la crea la migración de proyectos. Si aún no existe o falla, no es admin.
export async function isAdmin() {
  const { data, error } = await sb.rpc('is_admin');
  return !error && data === true;
}

// Envía el enlace mágico. Vuelve siempre a /clients/ en el mismo dominio desde el que se pidió.
export function sendMagicLink(email) {
  return sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + '/clients/' } });
}

export function signOut() {
  return sb.auth.signOut();
}
