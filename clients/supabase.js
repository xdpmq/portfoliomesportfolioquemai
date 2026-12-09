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

// Entrar con correo y contraseña.
export function signIn(email, password) {
  return sb.auth.signInWithPassword({ email, password });
}

// Registro de un cliente nuevo: crea la cuenta y, en la base de datos, una solicitud pendiente
// que Pau acepta o rechaza. El enlace de confirmación del correo vuelve a /clients/.
export function signUp({ email, password, name, company, message }) {
  return sb.auth.signUp({
    email, password,
    options: { data: { name, company, message }, emailRedirectTo: location.origin + '/clients/' },
  });
}

// Recuperar la contraseña: el correo trae un enlace que vuelve a /clients/ para poner una nueva.
export function resetPassword(email) {
  return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/clients/' });
}

export function updatePassword(password) {
  return sb.auth.updateUser({ password });
}

// 'admin', 'client', 'pending', 'rejected' o 'none' (public.my_status()).
export async function myStatus() {
  const { data, error } = await sb.rpc('my_status');
  return error ? 'none' : data;
}

export function signOut() {
  return sb.auth.signOut();
}
