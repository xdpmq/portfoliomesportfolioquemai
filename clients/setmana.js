// Calendari setmanal (/clients/setmana.html): els encàrrecs que s'han d'entregar cada dia de la setmana, hora a hora.
// Pau veu els de tothom; cada client, els dels seus projectes (ho decideix la RLS).
// Clicar un encàrrec obre el tauler amb aquest encàrrec (/clients/?encarrec=<id>).
// Clicar una hora (o la fila "Sense hora") porta a Encàrrecs amb un encàrrec nou amb aquell dia i hora
// (/clients/?nou&data=AAAA-MM-DD&hora=HH:00). Els clients no poden triar hores que ja han passat.
import { sb } from './supabase.js';
import { start, lang, locale, h, signIcons, projectIcon } from './pagina.js';

const T = {
  ca: {
    title: 'Setmana · pmq', h: 'Set<span class="accent">mana</span>', intro: 'Les entregues d’aquesta setmana, hora a hora. Clica una hora per afegir-hi un encàrrec.',
    no_time: 'Sense hora', add_at: (d, hr) => `Afegir un encàrrec: ${d}${hr ? ', ' + hr : ''}`,
    prev: 'Setmana anterior', next: 'Setmana següent', today: 'Avui', none: 'Res', error: 'No s’han pogut carregar els encàrrecs.',
    total: (n) => (n === 1 ? '1 entrega' : `${n} entregues`), late: 'Endarrerit',
    pending: 'Pendent', in_progress: 'En curs', review: 'En revisió', delivered: 'Entregat', requested: 'Sol·licitud', rejected: 'Rebutjat',
  },
  es: {
    title: 'Semana · pmq', h: 'Se<span class="accent">mana</span>', intro: 'Las entregas de esta semana, hora a hora. Pulsa una hora para añadir un encargo.',
    no_time: 'Sin hora', add_at: (d, hr) => `Añadir un encargo: ${d}${hr ? ', ' + hr : ''}`,
    prev: 'Semana anterior', next: 'Semana siguiente', today: 'Hoy', none: 'Nada', error: 'No se han podido cargar los encargos.',
    total: (n) => (n === 1 ? '1 entrega' : `${n} entregas`), late: 'Atrasado',
    pending: 'Pendiente', in_progress: 'En curso', review: 'En revisión', delivered: 'Entregado', requested: 'Solicitud', rejected: 'Rechazado',
  },
  en: {
    title: 'Week · pmq', h: 'We<span class="accent">ek</span>', intro: 'This week’s deliveries, hour by hour. Click an hour to add an order.',
    no_time: 'No time', add_at: (d, hr) => `Add an order: ${d}${hr ? ', ' + hr : ''}`,
    prev: 'Previous week', next: 'Next week', today: 'Today', none: 'Nothing', error: 'Could not load the orders.',
    total: (n) => (n === 1 ? '1 delivery' : `${n} deliveries`), late: 'Overdue',
    pending: 'Pending', in_progress: 'In progress', review: 'In review', delivered: 'Delivered', requested: 'Request', rejected: 'Rejected',
  },
};
const t = (k) => (T[lang] || T.es)[k];
const root = document.getElementById('setmana');

// Dates en hora local, com a 'YYYY-MM-DD'.
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const monday = (d) => addDays(d, -((d.getDay() + 6) % 7));

const S = { start: monday(new Date()), orders: [], projects: new Map(), urls: new Map(), error: false, admin: false };
const pad = (n) => String(n).padStart(2, '0');
// Hores que es veuen: de 8 a 21 h, i més si algun encàrrec cau fora d'aquest marge.
export function hourRange(orders, from = 8, to = 21) {
  for (const o of orders) {
    if (!o.due_time) continue;
    const hr = Number(String(o.due_time).slice(0, 2));
    if (hr < from) from = hr;
    if (hr > to) to = hr;
  }
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
// Enllaç per crear un encàrrec en aquell dia i hora (hr = null: sense hora).
export const newOrderUrl = (day, hr) => `/clients/?nou&data=${day}${hr == null ? '' : `&hora=${pad(hr)}:00`}`;
// Els clients només poden demanar encàrrecs a partir d'ara (la mateixa hora encara val); en Pau, quan vulgui.
export function canAdd(day, hr, admin, now = new Date()) {
  if (admin) return true;
  const today = iso(now);
  if (day !== today) return day > today;
  return hr == null || hr >= now.getHours();
}
const fromUrl = new URLSearchParams(location.search).get('d');
if (/^\d{4}-\d{2}-\d{2}$/.test(fromUrl || '')) S.start = monday(parse(fromUrl));

async function load() {
  const a = iso(S.start); const b = iso(addDays(S.start, 6));
  const [orders, projects] = await Promise.all([
    sb.from('orders').select('*').gte('due_date', a).lte('due_date', b).order('due_date'),
    sb.from('projects').select('id,title,icon,icon_path,color'),
  ]);
  S.error = !!(orders.error || projects.error);
  if (S.error) console.error(orders.error || projects.error);
  S.orders = (orders.data || []).filter((o) => o.status !== 'rejected')
    .sort((x, y) => x.due_date.localeCompare(y.due_date) || (x.due_time || '99').localeCompare(y.due_time || '99'));
  S.projects = new Map((projects.data || []).map((p) => [p.id, p]));
  S.urls = await signIcons([...new Set(S.orders.map((o) => o.project_id))].map((id) => S.projects.get(id)).filter(Boolean));
  draw();
}

function rangeLabel() {
  const end = addDays(S.start, 6);
  const f = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return f.formatRange ? f.formatRange(S.start, end) : `${f.format(S.start)} – ${f.format(end)}`;
}

function card(o) {
  const p = S.projects.get(o.project_id) || {};
  const late = o.status !== 'delivered' && o.due_date < iso(new Date());
  return h('li', null, h('a', { class: 'wk-card' + (o.status === 'delivered' ? ' done' : ''), href: `/clients/?encarrec=${encodeURIComponent(o.id)}`, style: p.color ? `--pc:${p.color}` : null },
    h('span', { class: 'wk-proj' }, projectIcon(p, S.urls, 'pg-picon sm'), h('span', null, p.title || '')),
    h('b', null, o.title),
    h('span', { class: 'wk-foot' },
      o.due_time ? h('span', { class: 'wk-time' }, String(o.due_time).slice(0, 5)) : null,
      h('span', { class: 'wk-st st-' + o.status + (late ? ' late' : '') }, late ? t('late') : t(o.status) || o.status))));
}

// Una casella del calendari: els encàrrecs d'aquell dia i hora i, al darrere, l'enllaç per afegir-ne un.
function cell(d, hr, list, cls) {
  const key = iso(d);
  const now = new Date();
  const add = canAdd(key, hr, S.admin, now);
  const label = t('add_at')(d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }), hr == null ? '' : `${pad(hr)}:00`);
  const isNow = hr != null && key === iso(now) && hr === now.getHours();
  return h('div', { class: `wk-cell ${cls}` + (add ? ' can-add' : ' past') + (isNow ? ' now' : ''), role: 'gridcell' },
    add ? h('a', { class: 'wk-add', href: newOrderUrl(key, hr), 'aria-label': label, title: label }, h('span', { 'aria-hidden': 'true' }, '+')) : null,
    list.length ? h('ul', { class: 'wk-list' }, list.map(card)) : null);
}

function draw() {
  const today = iso(new Date());
  const wd = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const days = Array.from({ length: 7 }, (_, i) => addDays(S.start, i));
  const hours = hourRange(S.orders);
  const dayCls = (d) => (iso(d) === today ? 'today' : '') + (d.getDay() % 6 === 0 ? ' weekend' : '');
  const at = (d, hr) => S.orders.filter((o) => o.due_date === iso(d) && (hr == null ? !o.due_time : o.due_time && Number(String(o.due_time).slice(0, 2)) === hr));
  const rows = [
    h('div', { class: 'wk-row wk-head', role: 'row' },
      h('div', { class: 'wk-corner' }),
      days.map((d) => h('div', { class: 'wk-dh ' + dayCls(d), role: 'columnheader', 'aria-label': d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) },
        h('span', { class: 'label' }, wd.format(d)), h('b', null, d.getDate())))),
    h('div', { class: 'wk-row wk-allday', role: 'row' },
      h('div', { class: 'wk-hour', role: 'rowheader' }, t('no_time')),
      days.map((d) => cell(d, null, at(d, null), dayCls(d)))),
    ...hours.map((hr) => h('div', { class: 'wk-row', role: 'row' },
      h('div', { class: 'wk-hour', role: 'rowheader' }, `${pad(hr)}:00`),
      days.map((d) => cell(d, hr, at(d, hr), dayCls(d))))),
  ];
  const grid = h('div', { class: 'wk-scroll' }, h('div', { class: 'wk-tg', role: 'grid' }, rows));
  const go = (n) => {
    S.start = n === 0 ? monday(new Date()) : addDays(S.start, 7 * n);
    history.replaceState(null, '', n === 0 && iso(S.start) === iso(monday(new Date())) ? location.pathname : `?d=${iso(S.start)}`);
    load();
  };
  const hero = h('section', { class: 'hero area-hero' }, h('h1', { class: 'display' }), h('p', null, t('intro')));
  hero.firstChild.innerHTML = t('h');
  const isThisWeek = iso(S.start) === iso(monday(new Date()));
  root.replaceChildren(...[hero,
    h('div', { class: 'wk-bar' },
      h('div', { class: 'wk-nav' },
        h('button', { type: 'button', class: 'pj-btn', 'aria-label': t('prev'), title: t('prev'), onclick: () => go(-1) }, '←'),
        h('button', { type: 'button', class: 'pj-btn', disabled: isThisWeek, onclick: () => go(0) }, t('today')),
        h('button', { type: 'button', class: 'pj-btn', 'aria-label': t('next'), title: t('next'), onclick: () => go(1) }, '→')),
      h('h2', { class: 'wk-range' }, rangeLabel()),
      h('span', { class: 'muted' }, t('total')(S.orders.length))),
    S.error ? h('p', { class: 'form-msg err' }, t('error')) : null,
    grid].filter(Boolean));
}

(async () => {
  const ctx = await start({ ca: T.ca.title, es: T.es.title, en: T.en.title });
  if (!ctx) return;
  S.admin = ctx.isAdmin;
  await load();
  // En canviar l'hora es torna a pintar perquè les hores passades deixin de ser clicables.
  let hour = new Date().getHours();
  setInterval(() => { if (new Date().getHours() !== hour) { hour = new Date().getHours(); draw(); } }, 60 * 1000);
  let timer;
  sb.channel('setmana')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { clearTimeout(timer); timer = setTimeout(load, 300); })
    .subscribe();
})().catch((e) => { console.error(e); document.body.classList.add('ready'); });
