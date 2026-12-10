// Cliente de Supabase compartido por toda el área de clientes (/clients/).
// La clave publicable puede ir en el navegador: lo que cada usuario ve lo decide RLS en la base de datos.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';

import { SUPABASE_URL, SUPABASE_KEY, ROLE_KEY } from './config.js';
export { SUPABASE_URL, SUPABASE_KEY };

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
// Amb una invitació (invite), la base de dades el fa client directament (public.on_new_account).
export function signUp({ email, password, name, company, message, invite }) {
  return sb.auth.signUp({
    email, password,
    options: { data: { name, company, message, invite }, emailRedirectTo: location.origin + '/clients/' },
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

export async function signOut() {
  try { localStorage.removeItem(ROLE_KEY); } catch (e) {}
  // Aquest dispositiu deixa de rebre les notificacions push del compte (clients/push.js).
  try {
    const reg = 'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration('/'));
    const sub = reg && reg.pushManager && (await reg.pushManager.getSubscription());
    if (sub) {
      await sb.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } catch (e) {}
  return sb.auth.signOut();
}

// Desa si la sessió té accés a l'àrea, perquè el portfolio pugui mostrar l'avatar sense carregar Supabase.
export function rememberRole(status) {
  try {
    if (status === 'admin' || status === 'client') localStorage.setItem(ROLE_KEY, status);
    else localStorage.removeItem(ROLE_KEY);
  } catch (e) {}
  document.dispatchEvent(new CustomEvent('compte:canvi'));
}

// Només l'admin: esborra del bucket les imatges caducades que la base de dades ha deixat a
// public.storage_trash (Storage no deixa esborrar fitxers des de SQL). Si la taula encara no hi és, no fa res.
export async function emptyStorageTrash() {
  const { data, error } = await sb.from('storage_trash').select('path').limit(500);
  if (error || !data || !data.length) return 0;
  const paths = data.map((r) => r.path);
  const rm = await sb.storage.from('project-files').remove(paths);
  if (rm.error) { console.warn(rm.error); return 0; }
  await sb.from('storage_trash').delete().in('path', paths);
  return paths.length;
}
