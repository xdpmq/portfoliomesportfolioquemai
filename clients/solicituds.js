// Solicitudes de acceso de clientes nuevos (solo admin), en section#solicituds de /clients/.
// Pau las acepta (se crea el cliente enlazado a la cuenta) o las rechaza. Las nuevas llegan en directo, con aviso.
// Los encargos de clientes ya aceptados no pasan por aquí: entran directamente en el tablero.
import { sb } from './supabase.js';
import { notify } from './avisos.js';

const T = {
  ca: {
    title: 'Sol·licituds', none: 'No hi ha sol·licituds pendents.', accept: 'Acceptar', reject: 'Rebutjar',
    confirm_reject: 'Vols rebutjar aquesta sol·licitud?', error: 'No s’ha pogut desar. Torna-ho a provar.',
    accepted: 'Acceptada: ja surt als teus clients.', new_request: 'Sol·licitud d’accés nova',
  },
  es: {
    title: 'Solicitudes', none: 'No hay solicitudes pendientes.', accept: 'Aceptar', reject: 'Rechazar',
    confirm_reject: '¿Rechazar esta solicitud?', error: 'No se ha podido guardar. Prueba otra vez.',
    accepted: 'Aceptada: ya aparece en tus clientes.', new_request: 'Solicitud de acceso nueva',
  },
  en: {
    title: 'Requests', none: 'No pending requests.', accept: 'Accept', reject: 'Reject',
    confirm_reject: 'Reject this request?', error: 'Could not save. Try again.',
    accepted: 'Accepted: it is now in your clients.', new_request: 'New access request',
  },
};
// L'idioma el decideix /lang.js (SiteLang): ca, es o en.
let lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => T[lang][k];

const root = document.getElementById('solicituds');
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

const fmt = (d) => new Date(d).toLocaleString(SiteLang.locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function render(note) {
  const pending = list.filter((r) => r.status === 'pending');
  root.replaceChildren(...[
    h('div', { class: 'block-head' }, h('h2', { class: 'display' }, t('title'), pending.length ? h('span', { class: 'sol-count' }, pending.length) : null)),
    note ? h('p', { class: 'form-msg ok', role: 'status' }, note) : null,
    pending.length
      ? h('ul', { class: 'sol-list' }, pending.map((r) => h('li', { class: 'sol' },
          h('div', null,
            h('strong', null, r.name || r.email), ' · ', h('a', { href: 'mailto:' + r.email }, r.email),
            r.company ? h('p', null, r.company) : null,
            r.message ? h('p', null, r.message) : null,
            h('p', { class: 'muted' }, fmt(r.created_at))),
          h('div', { class: 'btns' },
            h('button', { type: 'button', class: 'btn primary', onclick: (e) => decide(r.id, true, e.target) }, t('accept')),
            h('button', { type: 'button', class: 'btn', onclick: (e) => decide(r.id, false, e.target) }, t('reject'))))))
      : h('p', { class: 'muted' }, t('none')),
  ].filter(Boolean));
}

async function decide(id, accept, btn) {
  if (!accept && !confirm(t('confirm_reject'))) return;
  btn.disabled = true;
  const { data, error } = await sb.rpc('decide_signup', { request_id: id, accept });
  if (error) { console.error(error); btn.disabled = false; alert(t('error')); return; }
  list = list.map((r) => (r.id === id ? data : r));
  render(accept ? t('accepted') : null);
  // El tablero de proyectos vuelve a cargar los clientes.
  if (accept) document.dispatchEvent(new CustomEvent('clients:changed'));
}

async function load() {
  const { data, error } = await sb.from('signup_requests').select('*').eq('status', 'pending').order('created_at');
  if (error) { console.error(error); return; }
  list = data;
  render();
  sb.channel('solicituds')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'signup_requests' }, (p) => {
      if (p.eventType === 'INSERT' && p.new.status === 'pending') {
        notify({ title: t('new_request'), body: `${p.new.name || ''} · ${p.new.email || ''}`, icon: '＋', onclick: () => root.scrollIntoView({ behavior: 'smooth' }) });
      }
      if (p.eventType === 'DELETE') list = list.filter((r) => r.id !== p.old.id);
      else list = [...list.filter((r) => r.id !== p.new.id), p.new];
      render();
    })
    .subscribe();
}

if (root) {
  document.addEventListener('area:ready', (e) => { if (e.detail && e.detail.isAdmin) load(); });
}
