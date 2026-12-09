// Peticions de clients nous enviades des del formulari de Contacte de la portada (només admin),
// a section#peticions del perfil. Pau les marca com a fetes (arxivades) o les esborra. Les noves arriben en directe.
import { sb } from './supabase.js';
import { notify } from './avisos.js';

const T = {
  ca: {
    title: 'Peticions de la web', none: 'No hi ha peticions noves.', done: 'Fet', del: 'Esborrar',
    confirm_del: 'Vols esborrar aquesta petició?', error: 'No s’ha pogut desar. Torna-ho a provar.', new_one: 'Petició nova des de la web',
    show_done: 'Veure les fetes', hide_done: 'Amagar les fetes', reopen: 'Tornar a obrir',
    thumbnails: 'Miniatures', posters: 'Cartelleria', branding: 'Branding', other: 'Altres',
    daily: 'Diària', weekly: 'Setmanal', monthly: 'Mensual', once: 'Única',
    channel: 'Canal', frequency: 'Freqüència', lang: 'Idioma',
  },
  es: {
    title: 'Peticiones de la web', none: 'No hay peticiones nuevas.', done: 'Hecho', del: 'Borrar',
    confirm_del: '¿Borrar esta petición?', error: 'No se ha podido guardar. Prueba otra vez.', new_one: 'Petición nueva desde la web',
    show_done: 'Ver las hechas', hide_done: 'Ocultar las hechas', reopen: 'Volver a abrir',
    thumbnails: 'Miniaturas', posters: 'Cartelería', branding: 'Branding', other: 'Otros',
    daily: 'Diaria', weekly: 'Semanal', monthly: 'Mensual', once: 'Única',
    channel: 'Canal', frequency: 'Frecuencia', lang: 'Idioma',
  },
  en: {
    title: 'Website requests', none: 'No new requests.', done: 'Done', del: 'Delete',
    confirm_del: 'Delete this request?', error: 'Could not save. Try again.', new_one: 'New request from the website',
    show_done: 'Show done', hide_done: 'Hide done', reopen: 'Reopen',
    thumbnails: 'Thumbnails', posters: 'Posters', branding: 'Branding', other: 'Other',
    daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', once: 'One-off',
    channel: 'Channel', frequency: 'Frequency', lang: 'Language',
  },
};
const lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => (T[lang] || T.es)[k] ?? k;
const root = document.getElementById('peticions');
let list = [];
let showDone = false;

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
const icon = (k) => { const s = h('span', { class: 'pt-ico', 'aria-hidden': 'true' }); s.innerHTML = (globalThis.ICONS && ICONS[k]) || ''; return s; };
const handle = (v) => String(v || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, '');

function item(r) {
  const contacts = [
    r.email && h('a', { href: 'mailto:' + r.email }, icon('mail'), r.email),
    r.twitter && h('a', { href: 'https://x.com/' + encodeURIComponent(handle(r.twitter)), target: '_blank', rel: 'noopener' }, icon('twitter'), '@' + handle(r.twitter)),
    r.discord && h('span', null, icon('discord'), r.discord),
  ].filter(Boolean);
  const freq = (r.frequency || []).filter((f) => f !== 'other').map(t).concat(r.frequency_other ? [r.frequency_other] : []);
  return h('li', { class: 'sol pt' + (r.status === 'done' ? ' pt-done' : '') },
    h('div', { class: 'pt-body' },
      h('strong', null, r.name), ' ', h('span', { class: 'muted' }, '· ' + fmt(r.created_at) + (r.lang ? ' · ' + r.lang.toUpperCase() : '')),
      h('p', { class: 'pt-tags' }, (r.services || []).map((s) => h('span', { class: 'sol-type' }, t(s)))),
      r.services_other ? h('p', null, r.services_other) : null,
      r.posters_desc ? h('p', null, h('b', null, t('posters') + ': '), r.posters_desc) : null,
      r.branding_desc ? h('p', null, h('b', null, t('branding') + ': '), r.branding_desc) : null,
      r.channel_name || r.channel_desc ? h('p', null, h('b', null, t('channel') + ': '), r.channel_name || '', r.channel_desc ? h('span', { class: 'pt-desc' }, r.channel_desc) : null) : null,
      freq.length ? h('p', null, h('b', null, t('frequency') + ': '), freq.join(', ')) : null,
      h('p', { class: 'pt-contacts' }, contacts)),
    h('div', { class: 'btns' },
      h('button', { type: 'button', class: 'btn' + (r.status === 'done' ? '' : ' primary'), onclick: (e) => setStatus(r.id, r.status === 'done' ? 'new' : 'done', e.target) }, t(r.status === 'done' ? 'reopen' : 'done')),
      h('button', { type: 'button', class: 'btn', onclick: (e) => del(r.id, e.target) }, t('del'))));
}

function render() {
  const fresh = list.filter((r) => r.status !== 'done');
  const done = list.filter((r) => r.status === 'done');
  const shown = showDone ? [...fresh, ...done] : fresh;
  root.replaceChildren(...[
    h('div', { class: 'block-head' }, h('h2', { class: 'display' }, t('title'), fresh.length ? h('span', { class: 'sol-count' }, fresh.length) : null)),
    shown.length ? h('ul', { class: 'sol-list' }, shown.map(item)) : h('p', { class: 'muted' }, t('none')),
    done.length ? h('p', null, h('button', { type: 'button', class: 'link', onclick: () => { showDone = !showDone; render(); } }, t(showDone ? 'hide_done' : 'show_done') + ` (${done.length})`)) : null,
  ].filter(Boolean));
}

async function setStatus(id, status, btn) {
  btn.disabled = true;
  const { error } = await sb.from('contact_requests').update({ status }).eq('id', id);
  if (error) { console.error(error); btn.disabled = false; alert(t('error')); return; }
  list = list.map((r) => (r.id === id ? { ...r, status } : r));
  render();
}

async function del(id, btn) {
  if (!confirm(t('confirm_del'))) return;
  btn.disabled = true;
  const { error } = await sb.from('contact_requests').delete().eq('id', id);
  if (error) { console.error(error); btn.disabled = false; alert(t('error')); return; }
  list = list.filter((r) => r.id !== id);
  render();
}

async function load() {
  const { data, error } = await sb.from('contact_requests').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) { console.error(error); return; }
  list = data;
  render();
  sb.channel('peticions')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'contact_requests' }, (p) => {
      if (p.eventType === 'INSERT') {
        notify({ title: t('new_one'), body: `${p.new.name || ''} · ${(p.new.services || []).map(t).join(', ')}`, icon: '✉', onclick: () => root.scrollIntoView({ behavior: 'smooth' }) });
      }
      if (p.eventType === 'DELETE') list = list.filter((r) => r.id !== p.old.id);
      else list = [p.new, ...list.filter((r) => r.id !== p.new.id)].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      render();
    })
    .subscribe();
}

if (root) document.addEventListener('area:ready', (e) => { if (e.detail && e.detail.isAdmin) load(); });
