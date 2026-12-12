// Opinions de clients del slide de la portada (només admin), a section#opinions-admin del perfil.
// Les envien els clients amb sessió des de la targeta buida (opinions.js) i no surten a la web fins que Pau les publica.
import { sb } from './supabase.js';

const T = {
  ca: {
    title: 'Opinions de clients', none: 'Encara no hi ha opinions.', pending: 'Pendent', published: 'Publicada',
    publish: 'Publicar', hide: 'Amagar de la web', del: 'Esborrar', confirm_del: 'Vols esborrar aquesta opinió?',
    error: 'No s’ha pogut desar. Torna-ho a provar.', stars: '/5', edited: 'Editada',
  },
  es: {
    title: 'Opiniones de clientes', none: 'Todavía no hay opiniones.', pending: 'Pendiente', published: 'Publicada',
    publish: 'Publicar', hide: 'Ocultar de la web', del: 'Borrar', confirm_del: '¿Borrar esta opinión?',
    error: 'No se ha podido guardar. Prueba otra vez.', stars: '/5', edited: 'Editada',
  },
  en: {
    title: 'Client reviews', none: 'No reviews yet.', pending: 'Pending', published: 'Published',
    publish: 'Publish', hide: 'Hide from the site', del: 'Delete', confirm_del: 'Delete this review?',
    error: 'Could not save. Try again.', stars: '/5', edited: 'Edited',
  },
};
const lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => (T[lang] || T.es)[k] ?? k;
const root = document.getElementById('opinions-admin');
let list = [];

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false && k !== '') el.append(k instanceof Node ? k : String(k));
  return el;
}
const fmt = (d) => new Date(d).toLocaleString(globalThis.SiteLang ? SiteLang.locale(lang) : 'es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function item(r) {
  return h('li', { class: 'sol' + (r.approved ? '' : ' op-pending') },
    h('div', { class: 'pt-body' },
      h('strong', null, r.name), r.role ? h('span', { class: 'muted' }, ' · ' + r.role) : null,
      h('span', { class: 'muted' }, ' · ' + fmt(r.created_at)),
      h('p', { class: 'pt-tags' },
        h('span', { class: 'sol-type' }, t(r.approved ? 'published' : 'pending')),
        r.updated_at ? h('span', { class: 'sol-type' }, t('edited') + ' · ' + fmt(r.updated_at)) : null,
        h('span', { class: 'op-stars', 'aria-label': r.rating + t('stars') }, '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating))),
      h('p', null, r.body)),
    h('div', { class: 'btns' },
      h('button', { type: 'button', class: 'btn' + (r.approved ? '' : ' primary'), onclick: (e) => setApproved(r.id, !r.approved, e.target) }, t(r.approved ? 'hide' : 'publish')),
      h('button', { type: 'button', class: 'btn cl-del', onclick: (e) => del(r.id, e.target) }, t('del'))));
}

function render() {
  const pending = list.filter((r) => !r.approved).length;
  root.replaceChildren(
    h('div', { class: 'block-head' }, h('h2', { class: 'display' }, t('title'), pending ? h('span', { class: 'sol-count' }, pending) : null)),
    list.length ? h('ul', { class: 'sol-list' }, list.map(item)) : h('p', { class: 'muted' }, t('none')));
}

async function setApproved(id, approved, btn) {
  btn.disabled = true;
  const { error } = await sb.from('testimonials').update({ approved }).eq('id', id);
  if (error) { console.error(error); btn.disabled = false; alert(t('error')); return; }
  list = list.map((r) => (r.id === id ? { ...r, approved } : r));
  render();
}

async function del(id, btn) {
  if (!confirm(t('confirm_del'))) return;
  btn.disabled = true;
  const { error } = await sb.from('testimonials').delete().eq('id', id);
  if (error) { console.error(error); btn.disabled = false; alert(t('error')); return; }
  list = list.filter((r) => r.id !== id);
  render();
}

// Primer les pendents, després les publicades; dins de cada grup, la més nova a dalt.
const sort = () => list.sort((a, b) => (a.approved - b.approved) || (a.created_at < b.created_at ? 1 : -1));

async function load() {
  const { data, error } = await sb.from('testimonials').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) { console.error(error); return; }
  list = data;
  sort();
  render();
  sb.channel('opinions')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, (p) => {
      if (p.eventType === 'DELETE') list = list.filter((r) => r.id !== p.old.id);
      else list = [p.new, ...list.filter((r) => r.id !== p.new.id)];
      sort();
      render();
    })
    .subscribe();
}

if (root) document.addEventListener('area:ready', (e) => { if (e.detail && e.detail.isAdmin) load(); });
