// Acceptar una sol·licitud de client (formulari de Contacte): es crea una invitació amb el nom i el correu
// de la sol·licitud i aquesta es dona per feta. L'usen el perfil (peticions.js) i el xat de Notificacions (xat.js).
// Avisa la resta de la pàgina amb l'event 'peticions:canvi'.
import { sb } from './supabase.js';

export const inviteUrl = (token) => `${location.origin}/clients/registre.html?i=${token}`;

export async function acceptRequest(r) {
  let { data, error } = await sb.from('invites').insert({ request_id: r.id, name: r.name || '', email: r.email || null }).select().single();
  // Ja s'havia acceptat (des d'una altra pestanya o dispositiu): fem servir la invitació que hi ha.
  if (error && error.code === '23505') ({ data, error } = await sb.from('invites').select('*').eq('request_id', r.id).single());
  if (error) throw error;
  if (r.status !== 'done') {
    const up = await sb.from('contact_requests').update({ status: 'done' }).eq('id', r.id);
    if (up.error) console.error(up.error);
  }
  document.dispatchEvent(new CustomEvent('peticions:canvi', { detail: { requestId: r.id, invite: data } }));
  return data;
}

// Copia el text al porta-retalls; si no es pot, selecciona el camp perquè es copiï a mà.
export function copyText(text, field, onDone) {
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(onDone, () => field && field.select());
  else if (field) field.select();
}
