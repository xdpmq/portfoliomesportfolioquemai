// "La teva opinió" al perfil (section#la-meva-opinio): l'opinió que l'usuari ha deixat al carrusel de la portada.
// La pot editar; cada canvi la torna a deixar pendent (trigger testimonials_guard) i avisa en Pau.
// Si encara no n'ha enviat cap, la pot escriure des d'aquí. Necessita supabase/migrations/20261212140000_opinions_avisos.sql.
import { sb } from './supabase.js';
import { reviewForm, h, lang } from './opinio-form.js';
import { displayName } from './compte.js';

const T = {
  ca: {
    title: 'La teva opinió', pending: 'Pendent de revisió', published: 'Publicada a la portada',
    intro_new: 'Encara no has deixat cap opinió. Quan l’enviïs, sortirà al carrusel de la portada un cop la revisi.',
    intro_edit: 'Si la canvies, tornarà a quedar pendent fins que la revisi.',
  },
  es: {
    title: 'Tu opinión', pending: 'Pendiente de revisión', published: 'Publicada en la portada',
    intro_new: 'Todavía no has dejado ninguna opinión. Cuando la envíes, saldrá en el carrusel de la portada cuando la revise.',
    intro_edit: 'Si la cambias, volverá a quedar pendiente hasta que la revise.',
  },
  en: {
    title: 'Your review', pending: 'Pending review', published: 'Published on the home page',
    intro_new: 'You haven’t left a review yet. Once you send it, it will show in the home page carousel after I review it.',
    intro_edit: 'If you change it, it will be pending again until I review it.',
  },
};
const t = (k) => (T[lang()] || T.es)[k];
const root = document.getElementById('la-meva-opinio');

function render(user, mine) {
  const badge = mine ? h('span', { class: 'sol-type' }, t(mine.approved ? 'published' : 'pending')) : null;
  const form = reviewForm({
    name: displayName(user),
    initial: mine,
    title: false,
    onSave: async (row) => {
      const q = mine
        ? sb.from('testimonials').update({ name: row.name, role: row.role, rating: row.rating, body: row.body, lang: row.lang }).eq('id', mine.id)
        : sb.from('testimonials').insert(row);
      const { data, error } = await q.select('id,name,role,rating,body,approved').single();
      if (error) throw error;
      const wasNew = !mine;
      mine = data;
      if (badge) badge.textContent = t(mine.approved ? 'published' : 'pending');
      if (wasNew) setTimeout(() => render(user, mine), 1500);
    },
  });
  root.replaceChildren(
    h('div', { class: 'block-head' }, h('h2', { class: 'display' }, t('title'), badge ? ' ' : null, badge)),
    h('p', { class: 'muted' }, t(mine ? 'intro_edit' : 'intro_new')),
    form);
}

async function load(user) {
  const { data, error } = await sb.from('testimonials').select('id,name,role,rating,body,approved')
    .eq('user_id', user.id).order('created_at', { ascending: false }).limit(1);
  if (error) { console.error(error); return; } // sense la migració, el bloc no surt
  render(user, (data && data[0]) || null);
}

if (root) {
  let started = false;
  document.addEventListener('area:ready', async (e) => {
    if (started) return;
    started = true;
    let user = e.detail && e.detail.session && e.detail.session.user;
    if (!user) user = (await sb.auth.getUser()).data.user;
    if (user) load(user);
  });
}
