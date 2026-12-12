// Calendari setmanal (/clients/setmana.html): els encàrrecs que s'han d'entregar cada dia de la setmana, hora a hora.
// Pau veu els de tothom; cada client, els dels seus projectes (ho decideix la RLS).
// Clicar un encàrrec obre el tauler amb aquest encàrrec (/clients/?encarrec=<id>).
// Clicar una hora (o la fila "Sense hora") porta a Encàrrecs amb un encàrrec nou amb aquell dia i hora
// (/clients/?nou&data=AAAA-MM-DD&hora=HH:00). Els clients no poden triar hores que ja han passat.
// Només l'admin:
// - arrossega un encàrrec a una altra casella per canviar-ne el dia i l'hora,
// - arrossega entre hores per marcar-les en vermell (no treballa ni contesta) o groc (no treballa però contesta).
//   Les franges (public.calendar_blocks, supabase/migrations/20261210070000_franges_calendari.sql) les veuen tots.
import { sb } from './supabase.js';
import { start, lang, locale, h, signIcons, projectIcon } from './pagina.js';
import { blockAt, rebuildDay, movedTime } from './franges.js';

const T = {
  ca: {
    title: 'Setmana · pmq', h: '<span class="hl">Setmana</span>', intro: 'Les entregues d’aquesta setmana, hora a hora. Clica una hora per afegir-hi un encàrrec.',
    legend_off: 'No puc treballar ni contestar', legend_reply: 'No puc treballar, però sí contestar',
    admin_hint: 'Arrossega entre hores per marcar-les. Arrossega un encàrrec per canviar-ne el dia o l’hora.',
    mark_off: 'Vermell: no treballo ni contesto', mark_reply: 'Groc: no treballo però contesto', mark_clear: 'Treure la marca', cancel: 'Cancel·lar',
    mark_title: (n) => (n === 1 ? '1 hora seleccionada' : `${n} hores seleccionades`), remove_block: 'Treure aquesta franja',
    save_error: 'No s’ha pogut desar. Torna-ho a provar.', need_sql: 'Per marcar hores falta aplicar franges.sql a Supabase.',
    no_time: 'Sense hora', add_at: (d, hr) => `Afegir un encàrrec: ${d}${hr ? ', ' + hr : ''}`,
    prev: 'Setmana anterior', next: 'Setmana següent', today: 'Avui', none: 'Res', error: 'No s’han pogut carregar els encàrrecs.',
    total: (n) => (n === 1 ? '1 entrega' : `${n} entregues`), late: 'Endarrerit',
    pending: 'Pendent', in_progress: 'En curs', review: 'En revisió', delivered: 'Entregat', requested: 'Sol·licitud', rejected: 'Rebutjat',
  },
  es: {
    title: 'Semana · pmq', h: '<span class="hl">Semana</span>', intro: 'Las entregas de esta semana, hora a hora. Pulsa una hora para añadir un encargo.',
    legend_off: 'No puedo trabajar ni contestar', legend_reply: 'No puedo trabajar, pero sí contestar',
    admin_hint: 'Arrastra entre horas para marcarlas. Arrastra un encargo para cambiar su día u hora.',
    mark_off: 'Rojo: no trabajo ni contesto', mark_reply: 'Amarillo: no trabajo pero contesto', mark_clear: 'Quitar la marca', cancel: 'Cancelar',
    mark_title: (n) => (n === 1 ? '1 hora seleccionada' : `${n} horas seleccionadas`), remove_block: 'Quitar esta franja',
    save_error: 'No se ha podido guardar. Prueba otra vez.', need_sql: 'Para marcar horas falta aplicar franges.sql en Supabase.',
    no_time: 'Sin hora', add_at: (d, hr) => `Añadir un encargo: ${d}${hr ? ', ' + hr : ''}`,
    prev: 'Semana anterior', next: 'Semana siguiente', today: 'Hoy', none: 'Nada', error: 'No se han podido cargar los encargos.',
    total: (n) => (n === 1 ? '1 entrega' : `${n} entregas`), late: 'Atrasado',
    pending: 'Pendiente', in_progress: 'En curso', review: 'En revisión', delivered: 'Entregado', requested: 'Solicitud', rejected: 'Rechazado',
  },
  en: {
    title: 'Week · pmq', h: '<span class="hl">Week</span>', intro: 'This week’s deliveries, hour by hour. Click an hour to add an order.',
    legend_off: 'I can’t work or reply', legend_reply: 'I can’t work, but I can reply',
    admin_hint: 'Drag across hours to mark them. Drag an order to change its day or time.',
    mark_off: 'Red: not working or replying', mark_reply: 'Yellow: not working but replying', mark_clear: 'Clear the mark', cancel: 'Cancel',
    mark_title: (n) => (n === 1 ? '1 hour selected' : `${n} hours selected`), remove_block: 'Remove this block',
    save_error: 'Could not save. Please try again.', need_sql: 'To mark hours, franges.sql still has to be applied in Supabase.',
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

const S = {
  start: monday(new Date()), orders: [], projects: new Map(), urls: new Map(), error: false, admin: false,
  blocks: [], blocksOk: false, note: null,
  sel: null,        // selecció en curs: { d0, d1, h0, h1 } (índexs de dia i hores)
  drag: null,       // id de l'encàrrec que s'arrossega
  noClick: false,   // després d'una selecció, el clic no ha d'obrir un encàrrec nou
  toMorning: true,  // el proper dibuix torna a posar el calendari a les 8 h
};
const pad = (n) => String(n).padStart(2, '0');
// El calendari té les 24 hores. Es desplaça per dins i, cada cop que s'obre o es canvia de setmana,
// comença a les 8 h (FIRST_HOUR): la nit (0–7 h) queda a dalt, a un scroll de distància.
export const HOURS = Array.from({ length: 24 }, (_, i) => i);
const FIRST_HOUR = 8;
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
  const [orders, projects, blocks] = await Promise.all([
    sb.from('orders').select('*').gte('due_date', a).lte('due_date', b).order('due_date'),
    sb.from('projects').select('id,title,icon,icon_path,color'),
    sb.from('calendar_blocks').select('*').gte('day', a).lte('day', b),
  ]);
  // Sense la migració de franges, el calendari funciona igual però sense marques.
  S.blocksOk = !blocks.error;
  S.blocks = blocks.data || [];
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
  return h('li', null, h('a', { class: 'wk-card' + (o.status === 'delivered' ? ' done' : ''), href: `/clients/?encarrec=${encodeURIComponent(o.id)}`, style: p.color ? `--pc:${p.color}` : null,
    draggable: S.admin ? 'true' : 'false', 'data-order': o.id },
    h('span', { class: 'wk-proj' }, projectIcon(p, S.urls, 'pg-picon sm'), h('span', null, p.title || '')),
    h('b', null, o.title),
    h('span', { class: 'wk-foot' },
      o.due_time ? h('span', { class: 'wk-time' }, String(o.due_time).slice(0, 5)) : null,
      h('span', { class: 'wk-st st-' + o.status + (late ? ' late' : '') }, late ? t('late') : t(o.status) || o.status))));
}

// Una casella del calendari: els encàrrecs d'aquell dia i hora i, al darrere, l'enllaç per afegir-ne un.
function cell(d, hr, list, cls, di) {
  const key = iso(d);
  const now = new Date();
  const add = canAdd(key, hr, S.admin, now);
  const label = t('add_at')(d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }), hr == null ? '' : `${pad(hr)}:00`);
  const isNow = hr != null && key === iso(now) && hr === now.getHours();
  const b = blockAt(S.blocks, key, hr);
  const zone = b ? ` z-${b.kind}${b.start_hour === hr ? ' z-start' : ''}${b.end_hour === hr + 1 ? ' z-end' : ''}` : '';
  return h('div', { class: `wk-cell ${cls}` + (add ? ' can-add' : ' past') + (isNow ? ' now' : '') + zone, role: 'gridcell',
    'data-day': key, 'data-di': di, 'data-hr': hr == null ? '' : hr },
    add ? h('a', { class: 'wk-add', href: newOrderUrl(key, hr), draggable: 'false', 'aria-label': label, title: label }, h('span', { 'aria-hidden': 'true' }, '+')) : null,
    S.admin && b && b.start_hour === hr ? h('button', { type: 'button', class: 'wk-zx', 'data-block': b.id, 'aria-label': t('remove_block'), title: t('remove_block') }, '×') : null,
    list.length ? h('ul', { class: 'wk-list' }, list.map(card)) : null);
}

function draw() {
  const today = iso(new Date());
  const wd = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const days = Array.from({ length: 7 }, (_, i) => addDays(S.start, i));
  const hours = HOURS;
  const dayCls = (d) => (iso(d) === today ? 'today' : '') + (d.getDay() % 6 === 0 ? ' weekend' : '');
  const at = (d, hr) => S.orders.filter((o) => o.due_date === iso(d) && (hr == null ? !o.due_time : o.due_time && Number(String(o.due_time).slice(0, 2)) === hr));
  const rows = [
    h('div', { class: 'wk-row wk-head', role: 'row' },
      h('div', { class: 'wk-corner' }),
      days.map((d) => h('div', { class: 'wk-dh ' + dayCls(d), role: 'columnheader', 'aria-label': d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) },
        h('span', { class: 'label' }, wd.format(d)), h('b', null, d.getDate())))),
    h('div', { class: 'wk-row wk-allday', role: 'row' },
      h('div', { class: 'wk-hour', role: 'rowheader' }, t('no_time')),
      days.map((d, i) => cell(d, null, at(d, null), dayCls(d), i))),
    ...hours.map((hr) => h('div', { class: 'wk-row', role: 'row' },
      h('div', { class: 'wk-hour', role: 'rowheader', 'data-hr': hr }, `${pad(hr)}:00`),
      days.map((d, i) => cell(d, hr, at(d, hr), dayCls(d), i)))),
  ];
  const grid = h('div', { class: 'wk-scroll' + (S.admin ? ' is-admin' : '') }, h('div', { class: 'wk-tg', role: 'grid' }, rows));
  const legend = S.blocksOk ? h('div', { class: 'wk-legend' },
    h('span', { class: 'wk-key' }, h('i', { class: 'wk-sw z-off' }), t('legend_off')),
    h('span', { class: 'wk-key' }, h('i', { class: 'wk-sw z-reply' }), t('legend_reply')),
    S.admin ? h('span', { class: 'wk-hint muted' }, t('admin_hint')) : null) : null;
  const go = (n) => {
    S.start = n === 0 ? monday(new Date()) : addDays(S.start, 7 * n);
    S.toMorning = true;
    history.replaceState(null, '', n === 0 && iso(S.start) === iso(monday(new Date())) ? location.pathname : `?d=${iso(S.start)}`);
    load();
  };
  const hero = h('section', { class: 'hero area-hero' }, h('h1', { class: 'display' }), h('p', null, t('intro')));
  hero.firstChild.innerHTML = t('h');
  const isThisWeek = iso(S.start) === iso(monday(new Date()));
  const old = root.querySelector('.wk-scroll');
  const keep = old && !S.toMorning ? { top: old.scrollTop, left: old.scrollLeft } : null;
  root.replaceChildren(...[hero,
    h('div', { class: 'wk-bar' },
      h('div', { class: 'wk-nav' },
        h('button', { type: 'button', class: 'pj-btn', 'aria-label': t('prev'), title: t('prev'), onclick: () => go(-1) }, '←'),
        h('button', { type: 'button', class: 'pj-btn', disabled: isThisWeek, onclick: () => go(0) }, t('today')),
        h('button', { type: 'button', class: 'pj-btn', 'aria-label': t('next'), title: t('next'), onclick: () => go(1) }, '→')),
      h('h2', { class: 'wk-range' }, rangeLabel()),
      h('span', { class: 'muted' }, t('total')(S.orders.length))),
    S.error ? h('p', { class: 'form-msg err' }, t('error')) : null,
    legend,
    S.note ? h('p', { class: 'form-msg err', role: 'status' }, S.note) : null,
    grid].filter(Boolean));
  fitGrid(grid);
  if (keep) { grid.scrollTop = keep.top; grid.scrollLeft = keep.left; }
  else { toMorning(grid); S.toMorning = false; }
}

// Les files de dalt (dies i "Sense hora") queden fixes en desplaçar-se: "Sense hora" s'enganxa just sota els dies.
function fitGrid(grid) {
  const head = grid.querySelector('.wk-dh');
  if (head) grid.style.setProperty('--wk-head', head.offsetHeight + 'px');
}
// Desplaça el calendari perquè la primera hora visible (sota les files fixes) sigui les 8 h.
function toMorning(grid) {
  const row = grid.querySelector(`.wk-hour[data-hr="${FIRST_HOUR}"]`);
  const head = grid.querySelector('.wk-dh'); const all = grid.querySelector('.wk-allday .wk-hour');
  if (!row) return;
  grid.scrollTop = row.offsetTop - (head ? head.offsetHeight : 0) - (all ? all.offsetHeight : 0);
}

// ---------- Només admin: moure encàrrecs i marcar hores ----------
const say = (text) => { S.note = text; draw(); if (text) setTimeout(() => { if (S.note === text) { S.note = null; draw(); } }, 5000); };
const cellOf = (el) => el && el.closest && el.closest('.wk-cell');
const dayKey = (di) => iso(addDays(S.start, di));

// Moure un encàrrec a una altra casella: canvia el dia i l'hora (es conserven els minuts).
async function moveOrder(id, day, hr) {
  const o = S.orders.find((x) => x.id === id);
  if (!o) return;
  const patch = { due_date: day, due_time: movedTime(o.due_time, hr) };
  if (o.due_date === patch.due_date && (o.due_time || null) === patch.due_time) return;
  const before = { due_date: o.due_date, due_time: o.due_time };
  Object.assign(o, patch);
  draw();
  const { error } = await sb.from('orders').update(patch).eq('id', id);
  if (error) { console.error(error); Object.assign(o, before); say(t('save_error')); }
}

// Pinta la selecció mentre s'arrossega.
function paintSel() {
  root.querySelectorAll('.wk-cell.sel').forEach((c) => c.classList.remove('sel'));
  if (!S.sel) return;
  const { d0, d1, h0, h1 } = S.sel;
  for (const c of root.querySelectorAll('.wk-cell[data-hr]:not([data-hr=""])')) {
    const di = Number(c.dataset.di); const hr = Number(c.dataset.hr);
    if (di >= Math.min(d0, d1) && di <= Math.max(d0, d1) && hr >= Math.min(h0, h1) && hr <= Math.max(h0, h1)) c.classList.add('sel');
  }
}

// En acabar d'arrossegar: es tria el color (o treure la marca) en una finestreta al costat del ratolí.
function askKind(x, y) {
  const { d0, d1, h0, h1 } = S.sel;
  const n = (Math.abs(d1 - d0) + 1) * (Math.abs(h1 - h0) + 1);
  const close = () => { pick.remove(); S.sel = null; paintSel(); document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onOut, true); };
  const choose = (kind) => { const sel = S.sel; close(); saveBlocks(sel, kind); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const onOut = (e) => { if (!pick.contains(e.target)) close(); };
  const pick = h('div', { class: 'wk-pick', role: 'dialog', 'aria-label': t('mark_title')(n) },
    h('b', null, t('mark_title')(n)),
    h('button', { type: 'button', class: 'wk-pick-btn off', onclick: () => choose('off') }, h('i', { class: 'wk-sw z-off' }), t('mark_off')),
    h('button', { type: 'button', class: 'wk-pick-btn reply', onclick: () => choose('reply') }, h('i', { class: 'wk-sw z-reply' }), t('mark_reply')),
    S.blocks.some((b) => [...Array(Math.abs(d1 - d0) + 1)].some((_, i) => b.day === dayKey(Math.min(d0, d1) + i)))
      ? h('button', { type: 'button', class: 'wk-pick-btn', onclick: () => choose(null) }, t('mark_clear')) : null,
    h('button', { type: 'button', class: 'wk-pick-btn muted', onclick: close }, t('cancel')));
  document.body.append(pick);
  const r = pick.getBoundingClientRect();
  pick.style.left = Math.max(8, Math.min(x + 8, innerWidth - r.width - 8)) + 'px';
  pick.style.top = Math.max(8, Math.min(y + 8, innerHeight - r.height - 8)) + 'px';
  pick.querySelector('button').focus();
  document.addEventListener('keydown', onKey);
  setTimeout(() => document.addEventListener('pointerdown', onOut, true), 0);
}

// Desa les franges: per a cada dia de la selecció es tornen a escriure totes les del dia.
async function saveBlocks({ d0, d1, h0, h1 }, kind) {
  if (!S.blocksOk) { say(t('need_sql')); return; }
  const days = [];
  for (let di = Math.min(d0, d1); di <= Math.max(d0, d1); di++) days.push(dayKey(di));
  const before = S.blocks;
  const fresh = days.flatMap((day) => rebuildDay(S.blocks, day, h0, h1, kind));
  S.blocks = [...S.blocks.filter((b) => !days.includes(b.day)), ...fresh.map((b) => ({ ...b, id: 'tmp-' + Math.random() }))];
  draw();
  const del = await sb.from('calendar_blocks').delete().in('day', days);
  const ins = !del.error && fresh.length ? await sb.from('calendar_blocks').insert(fresh).select() : { data: [], error: del.error };
  if (del.error || ins.error) { console.error(del.error || ins.error); S.blocks = before; say(t('save_error')); return; }
  S.blocks = [...S.blocks.filter((b) => !days.includes(b.day)), ...(ins.data || [])];
  draw();
}

async function removeBlock(id) {
  const before = S.blocks;
  S.blocks = S.blocks.filter((b) => b.id !== id);
  draw();
  const { error } = await sb.from('calendar_blocks').delete().eq('id', id);
  if (error) { console.error(error); S.blocks = before; say(t('save_error')); }
}

function bindAdmin() {
  // Arrossegar un encàrrec (drag and drop del navegador).
  root.addEventListener('dragstart', (e) => {
    const c = e.target.closest && e.target.closest('.wk-card[data-order]');
    if (!c) return;
    S.drag = c.dataset.order;
    e.dataTransfer.setData('text/plain', S.drag);
    e.dataTransfer.effectAllowed = 'move';
    c.classList.add('dragging');
  });
  root.addEventListener('dragend', () => { S.drag = null; root.querySelectorAll('.dragging, .drop').forEach((x) => x.classList.remove('dragging', 'drop')); });
  root.addEventListener('dragover', (e) => {
    const c = cellOf(e.target);
    if (!c || !S.drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    root.querySelectorAll('.wk-cell.drop').forEach((x) => x !== c && x.classList.remove('drop'));
    c.classList.add('drop');
  });
  root.addEventListener('drop', (e) => {
    const c = cellOf(e.target);
    const id = (e.dataTransfer && e.dataTransfer.getData('text/plain')) || S.drag;
    if (!c || !id) return;
    e.preventDefault();
    S.drag = null;
    moveOrder(id, c.dataset.day, c.dataset.hr === '' ? null : Number(c.dataset.hr)).catch(console.error);
  });

  // Marcar hores: prémer en una hora buida i arrossegar (amb el ratolí).
  root.addEventListener('pointerdown', (e) => {
    S.noClick = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.target.closest('.wk-card, .wk-zx')) return;
    const c = cellOf(e.target);
    if (!c || c.dataset.hr === '') return;
    const di = Number(c.dataset.di); const hr = Number(c.dataset.hr);
    S.sel = { d0: di, d1: di, h0: hr, h1: hr, moved: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!S.sel || S.sel.done) return;
    const c = cellOf(document.elementFromPoint(e.clientX, e.clientY));
    if (!c || c.dataset.hr === '' || !root.contains(c)) return;
    const di = Number(c.dataset.di); const hr = Number(c.dataset.hr);
    if (di === S.sel.d1 && hr === S.sel.h1) return;
    Object.assign(S.sel, { d1: di, h1: hr, moved: true });
    paintSel();
  });
  document.addEventListener('pointerup', (e) => {
    if (!S.sel || S.sel.done) return;
    if (!S.sel.moved) { S.sel = null; return; } // un clic normal: obre un encàrrec nou
    S.sel.done = true;
    S.noClick = true; // el clic que ve després d'aixecar el botó no ha d'obrir un encàrrec nou
    askKind(e.clientX, e.clientY);
  });
  root.addEventListener('click', (e) => {
    if (S.noClick) { e.preventDefault(); e.stopPropagation(); S.noClick = false; return; }
    const x = e.target.closest('.wk-zx');
    if (x) { e.preventDefault(); removeBlock(x.dataset.block).catch(console.error); }
  }, true);
}

(async () => {
  const ctx = await start({ ca: T.ca.title, es: T.es.title, en: T.en.title });
  if (!ctx) return;
  S.admin = ctx.isAdmin;
  if (S.admin) bindAdmin();
  await load();
  // Quan acaben de carregar les lletres, les files fixes poden canviar d'alçada: es torna a ajustar.
  const g0 = root.querySelector('.wk-scroll'); const at = g0 && g0.scrollTop;
  if (document.fonts) document.fonts.ready.then(() => {
    const g = root.querySelector('.wk-scroll');
    if (g) { fitGrid(g); if (g === g0 && g.scrollTop === at) toMorning(g); }
  });
  addEventListener('resize', () => { const g = root.querySelector('.wk-scroll'); if (g) fitGrid(g); });
  // En canviar l'hora es torna a pintar perquè les hores passades deixin de ser clicables.
  let hour = new Date().getHours();
  setInterval(() => { if (new Date().getHours() !== hour) { hour = new Date().getHours(); draw(); } }, 60 * 1000);
  let timer;
  sb.channel('setmana')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { clearTimeout(timer); timer = setTimeout(load, 300); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_blocks' }, () => { if (S.sel || S.drag) return; clearTimeout(timer); timer = setTimeout(load, 300); })
    .subscribe();
})().catch((e) => { console.error(e); document.body.classList.add('ready'); });
