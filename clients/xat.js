// Xat de l'àrea de clients en una bombolla flotant (a baix a la dreta).
// En clicar-la s'obre una finestra amb tots els xats (un per projecte) a l'esquerra, com WhatsApp o Discord,
// i la conversa a la dreta. Un xat per projecte, independent dels encàrrecs: text i fitxers en temps real.
// Els no llegits es guarden a public.chat_reads, així que es mantenen entre dispositius.
//
// Obrir un xat des d'una altra part de la pàgina:
//   document.dispatchEvent(new CustomEvent('projecte:obert', { detail: { projectId } }))
//   o amb /clients/?projecte=<id>
// Necessita l'event 'area:ready' ({ session, isAdmin }).
//
// A dalt de tot hi ha el xat "Notificacions": la safata d'entrada de la web (public.notifications), on no es pot escriure.
// Avisa dels canvis d'estat dels encàrrecs i, a l'admin, de les sol·licituds de client noves, que es poden acceptar
// des d'aquí mateix. Necessita supabase/migrations/20261210060000_notificacions_clients.sql; sense, no surt.
import { sb } from './supabase.js';
import { MAX_FILE, filePath, isImage, fmtSize, upsertMessage, messageKind } from './xat-utils.js';
import { notify, setBadge, soundOn, setSound } from './avisos.js';
import './push.js'; // manté al dia la subscripció a les notificacions push d'aquest dispositiu
import { acceptRequest, inviteUrl, copyText } from './invitacions.js';

const T = {
  ca: {
    title: 'Missatges', empty: 'Encara no hi ha missatges. Escriu el primer.', placeholder: 'Escriu un missatge…',
    send: 'Enviar', attach: 'Adjuntar fitxers', remove: 'Treure',
    you: 'Tu', pau: 'Pau', client: 'Client', too_big: 'Aquest fitxer passa de 50 MB:',
    error: 'No s’ha pogut enviar. Torna-ho a provar.', load_error: 'No s’han pogut carregar els missatges.',
    pick: 'Tria un xat per veure’n els missatges.', uploading: 'Pujant…', search: 'Cercar xat…',
    no_chats: 'Encara no hi ha projectes.', open: 'Obrir missatges', close: 'Tancar', back: 'Tornar als xats',
    sound_on: 'So activat', sound_off: 'So desactivat', new_msg: 'Missatge nou', file: 'Fitxer',
    unread: 'sense llegir',
    notifs: 'Notificacions', notifs_sub: 'Avisos de la web · només lectura', notifs_none: 'Encara no hi ha notificacions.',
    notifs_ro: 'En aquest xat no s’hi pot escriure: aquí t’arriben els avisos de la web.',
    n_status: 'Encàrrec actualitzat', n_new: 'Encàrrec nou', n_request: 'Sol·licitud de client nova',
    n_project: 'Projecte nou', n_project_b: 'T’han afegit al projecte', open_chat: 'Obrir el xat',
    n_review_new: 'Opinió nova', n_review_edit: 'Opinió editada', publish: 'Publicar', published: 'Publicada', review_gone: 'Opinió esborrada', publish_error: 'No s’ha pogut publicar. Torna-ho a provar.',
    see_order: 'Veure l’encàrrec', see_profile: 'Veure al perfil', due: 'Entrega',
    accept: 'Acceptar', accepting: 'Acceptant…', invite: 'Enllaç per crear el compte', copy: 'Copiar', copied: 'Copiat!',
    used: 'Compte creat', handled: 'Ja s’ha gestionat', deleted: 'Sol·licitud esborrada', accept_error: 'No s’ha pogut acceptar. Torna-ho a provar.',
    pending: 'Pendent', in_progress: 'En curs', review: 'En revisió', delivered: 'Entregat', requested: 'Sol·licitud', rejected: 'Rebutjat',
    thumbnails: 'Miniatures', posters: 'Cartelleria', branding: 'Branding', other: 'Altres',
  },
  es: {
    title: 'Mensajes', empty: 'Todavía no hay mensajes. Escribe el primero.', placeholder: 'Escribe un mensaje…',
    send: 'Enviar', attach: 'Adjuntar archivos', remove: 'Quitar',
    you: 'Tú', pau: 'Pau', client: 'Cliente', too_big: 'Este archivo pasa de 50 MB:',
    error: 'No se ha podido enviar. Inténtalo otra vez.', load_error: 'No se han podido cargar los mensajes.',
    pick: 'Elige un chat para ver sus mensajes.', uploading: 'Subiendo…', search: 'Buscar chat…',
    no_chats: 'Todavía no hay proyectos.', open: 'Abrir mensajes', close: 'Cerrar', back: 'Volver a los chats',
    sound_on: 'Sonido activado', sound_off: 'Sonido desactivado', new_msg: 'Mensaje nuevo', file: 'Archivo',
    unread: 'sin leer',
    notifs: 'Notificaciones', notifs_sub: 'Avisos de la web · solo lectura', notifs_none: 'Todavía no hay notificaciones.',
    notifs_ro: 'En este chat no se puede escribir: aquí te llegan los avisos de la web.',
    n_status: 'Encargo actualizado', n_new: 'Encargo nuevo', n_request: 'Solicitud de cliente nueva',
    n_project: 'Proyecto nuevo', n_project_b: 'Te han añadido al proyecto', open_chat: 'Abrir el chat',
    n_review_new: 'Opinión nueva', n_review_edit: 'Opinión editada', publish: 'Publicar', published: 'Publicada', review_gone: 'Opinión borrada', publish_error: 'No se ha podido publicar. Prueba otra vez.',
    see_order: 'Ver el encargo', see_profile: 'Ver en el perfil', due: 'Entrega',
    accept: 'Aceptar', accepting: 'Aceptando…', invite: 'Enlace para crear la cuenta', copy: 'Copiar', copied: '¡Copiado!',
    used: 'Cuenta creada', handled: 'Ya se ha gestionado', deleted: 'Solicitud borrada', accept_error: 'No se ha podido aceptar. Prueba otra vez.',
    pending: 'Pendiente', in_progress: 'En curso', review: 'En revisión', delivered: 'Entregado', requested: 'Solicitud', rejected: 'Rechazado',
    thumbnails: 'Miniaturas', posters: 'Cartelería', branding: 'Branding', other: 'Otros',
  },
  en: {
    title: 'Messages', empty: 'No messages yet. Write the first one.', placeholder: 'Write a message…',
    send: 'Send', attach: 'Attach files', remove: 'Remove',
    you: 'You', pau: 'Pau', client: 'Client', too_big: 'This file is over 50 MB:',
    error: 'Could not send. Please try again.', load_error: 'Could not load the messages.',
    pick: 'Pick a chat to see its messages.', uploading: 'Uploading…', search: 'Search chats…',
    no_chats: 'No projects yet.', open: 'Open messages', close: 'Close', back: 'Back to chats',
    sound_on: 'Sound on', sound_off: 'Sound off', new_msg: 'New message', file: 'File',
    unread: 'unread',
    notifs: 'Notifications', notifs_sub: 'Website alerts · read only', notifs_none: 'No notifications yet.',
    notifs_ro: 'You can’t write in this chat: website alerts arrive here.',
    n_status: 'Order updated', n_new: 'New order', n_request: 'New client request',
    n_project: 'New project', n_project_b: 'You’ve been added to the project', open_chat: 'Open the chat',
    n_review_new: 'New review', n_review_edit: 'Review edited', publish: 'Publish', published: 'Published', review_gone: 'Review deleted', publish_error: 'Could not publish. Please try again.',
    see_order: 'See the order', see_profile: 'See in profile', due: 'Due',
    accept: 'Accept', accepting: 'Accepting…', invite: 'Link to create the account', copy: 'Copy', copied: 'Copied!',
    used: 'Account created', handled: 'Already handled', deleted: 'Request deleted', accept_error: 'Could not accept. Please try again.',
    pending: 'Pending', in_progress: 'In progress', review: 'In review', delivered: 'Delivered', requested: 'Request', rejected: 'Rejected',
    thumbnails: 'Thumbnails', posters: 'Posters', branding: 'Branding', other: 'Other',
  },
};
// L'idioma el decideix /lang.js (SiteLang): ca, es o en.
let lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => T[lang][k] ?? k;

// ---------- Estat ----------
const S = {
  me: null, admin: false, ready: false, openPop: false, query: '',
  projects: [],          // { id, title, icon, color }
  names: new Map(),      // projectId -> 'Client A, Client B' (admin)
  last: new Map(),       // projectId -> últim missatge
  unread: new Map(),     // projectId -> nombre
  reads: new Map(),      // projectId -> read_at
  cur: null,             // { projectId, messages, people: Map(user_id -> {name,is_admin}) }
  urls: new Map(),
  // Xat de Notificacions
  notifOk: false,        // la taula existeix (s'ha aplicat la migració)
  notifs: [],            // public.notifications, de la més antiga a la més nova
  requests: new Map(),   // request_id -> contact_request (admin)
  invites: new Map(),    // request_id -> invitació (admin)
  reviews: new Map(),    // testimonial_id -> opinió (admin)
};
const NOTIF = '__notificacions';
let fab, pop, chatList, conv;

// Crea un element: h('div', { class: 'x', onclick: fn }, fill1, 'text', …). El text sempre va com a text, mai com a HTML.
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
const svg = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = d;
  return s;
};
const ICON_CHAT = '<path d="M4 5h16v11H8l-4 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>';
const ICON_X = '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const ICON_BACK = '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
const ICON_CLIP = '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
const ICON_SEND = '<path d="M4 12l16-8-6 16-2.5-6.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>';
const ICON_BELL = '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>';
const ICON_INBOX = '<path d="M4 13l2.5-8h11L20 13v6H4zM4 13h4.5l1 2.5h5l1-2.5H20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>';
const ICON_MUTE = ICON_BELL + '<path d="M4 4l16 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';

const fmtDate = (iso) => new Date(iso).toLocaleString(SiteLang.locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function fmtShort(iso) {
  const d = new Date(iso);
  const same = d.toDateString() === new Date().toDateString();
  return d.toLocaleString(SiteLang.locale(lang), same ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' });
}
const projectOf = (id) => S.projects.find((p) => p.id === id);
const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// Icona del projecte: imatge pujada (URL signada) o inicials.
const avatar = (p, cls = 'xat-ava') => {
  const url = p && p.icon_path && S.urls.get(p.icon_path);
  return h('span', { class: cls + (url ? ' img' : ''), style: p && p.color ? `--c:${p.color}` : null },
    url ? h('img', { src: url, alt: '' }) : initials(p && p.title));
};
const preview = (m) => (m ? (m.body || `📎 ${(m.files && m.files[0] && m.files[0].name) || t('file')}`) : '');

// Nom de qui ha enviat un missatge de qualsevol xat (per als avisos): es demana un cop per projecte.
const peopleCache = new Map(); // projectId -> Promise<Map(user_id -> {name,is_admin})>
function peopleOf(projectId) {
  if (S.cur && S.cur.projectId === projectId && S.cur.people.size) return Promise.resolve(S.cur.people);
  if (!peopleCache.has(projectId)) {
    peopleCache.set(projectId, sb.rpc('project_people', { p: projectId })
      .then(({ data }) => new Map((data || []).map((x) => [x.user_id, x])))
      .catch(() => new Map()));
  }
  return peopleCache.get(projectId);
}
async function senderName(m) {
  let p = (await peopleOf(m.project_id)).get(m.author_id);
  if (!p) { peopleCache.delete(m.project_id); p = (await peopleOf(m.project_id)).get(m.author_id); }
  return p ? p.name : '';
}

function who(m) {
  if (m.author_id === S.me) return t('you');
  const p = S.cur && S.cur.people.get(m.author_id);
  if (p) return p.name;
  return S.admin ? t('client') : t('pau');
}

// ---------- Dades ----------
async function loadAll() {
  const [projects, reads, recent] = await Promise.all([
    sb.from('projects').select('id,title,icon,icon_path,color,created_at').order('created_at', { ascending: false }),
    sb.from('chat_reads').select('project_id,read_at'),
    sb.from('project_messages').select('id,project_id,author_id,body,files,kind,created_at').order('created_at', { ascending: false }).limit(1000),
  ]);
  if (projects.error) { console.error(projects.error); return; }
  S.projects = projects.data;
  await signPaths(S.projects.map((p) => p.icon_path).filter(Boolean));
  S.reads = new Map((reads.data || []).map((r) => [r.project_id, r.read_at]));
  S.last = new Map();
  S.unread = new Map();
  for (const m of (recent.data || [])) {
    if (!S.last.has(m.project_id)) S.last.set(m.project_id, m);
    if (m.author_id !== S.me && m.created_at > (S.reads.get(m.project_id) || '')) S.unread.set(m.project_id, (S.unread.get(m.project_id) || 0) + 1);
  }
  if (S.admin) {
    const [links, clients] = await Promise.all([
      sb.from('project_clients').select('project_id,client_id'),
      sb.from('clients').select('id,name'),
    ]);
    const cn = new Map((clients.data || []).map((c) => [c.id, c.name]));
    S.names = new Map();
    for (const l of links.data || []) S.names.set(l.project_id, [...(S.names.get(l.project_id) || []), cn.get(l.client_id)].filter(Boolean));
  }
  await loadNotifs();
  if (S.cur && S.cur.projectId === NOTIF) renderNotifConv();
  renderChats();
  renderFab();
}

async function signUrls(messages) {
  return signPaths(messages.flatMap((m) => (m.files || []).map((f) => f.path)));
}
async function signPaths(list) {
  const paths = [...new Set(list)].filter((p) => !S.urls.has(p));
  if (!paths.length) return;
  const { data } = await sb.storage.from('project-files').createSignedUrls(paths, 3600);
  for (const d of data || []) if (d.signedUrl) S.urls.set(d.path, d.signedUrl);
}

let readTimer;
function markRead(projectId) {
  const at = new Date().toISOString();
  S.reads.set(projectId, at);
  S.unread.delete(projectId);
  renderChats();
  renderFab();
  clearTimeout(readTimer);
  readTimer = setTimeout(() => {
    sb.from('chat_reads').upsert({ user_id: S.me, project_id: projectId, read_at: at }, { onConflict: 'user_id,project_id' })
      .then(({ error }) => { if (error) console.error(error); });
  }, 400);
}

// ---------- Bombolla i finestra ----------
function totalUnread() { let n = notifUnread(); for (const v of S.unread.values()) n += v; return n; }

function renderFab() {
  if (!fab) return;
  const n = totalUnread();
  const badge = fab.querySelector('.xat-badge');
  badge.textContent = n > 99 ? '99+' : String(n);
  badge.hidden = !n;
  fab.setAttribute('aria-label', n ? `${t('open')} (${n} ${t('unread')})` : t('open'));
  setBadge(n);
}

function renderChats() {
  if (!chatList) return;
  const q = S.query.trim().toLowerCase();
  const list = S.projects
    .filter((p) => !q || p.title.toLowerCase().includes(q) || (S.names.get(p.id) || []).join(' ').toLowerCase().includes(q))
    .sort((a, b) => String((S.last.get(b.id) || {}).created_at || b.created_at || '').localeCompare(String((S.last.get(a.id) || {}).created_at || a.created_at || '')));
  const showNotif = S.notifOk && (!q || t('notifs').toLowerCase().includes(q));
  const items = list.length ? list.map((p) => {
    const m = S.last.get(p.id);
    const n = S.unread.get(p.id) || 0;
    const sub = S.admin && (S.names.get(p.id) || []).length ? (S.names.get(p.id) || []).join(', ') : '';
    return h('li', null, h('button', {
      type: 'button', class: 'xat-chat' + (S.cur && S.cur.projectId === p.id ? ' on' : '') + (n ? ' new' : ''),
      'aria-current': S.cur && S.cur.projectId === p.id ? 'true' : null,
      onclick: () => openChat(p.id),
    },
      avatar(p),
      h('span', { class: 'xat-chat-txt' },
        h('span', { class: 'xat-chat-top' }, h('b', null, p.title), m ? h('time', null, fmtShort(m.created_at)) : null),
        sub ? h('span', { class: 'xat-chat-sub' }, sub) : null,
        h('span', { class: 'xat-chat-last' },
          h('span', null, m ? (m.author_id === S.me ? t('you') + ': ' : '') + preview(m) : ''),
          n ? h('span', { class: 'xat-n' }, n > 99 ? '99+' : n) : null))));
  }) : [h('li', { class: 'muted xat-none' }, t('no_chats'))];
  chatList.replaceChildren(...(showNotif ? [notifEntry()] : []), ...items);
}

function build() {
  fab = h('button', { type: 'button', class: 'xat-fab', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: () => toggle() },
    svg(ICON_CHAT), h('span', { class: 'xat-badge', hidden: true }));
  chatList = h('ul', { class: 'xat-chats-list' });
  const bell = h('button', { type: 'button', class: 'xat-icon-btn', onclick: () => { setSound(!soundOn()); paintBell(); } });
  const paintBell = () => {
    bell.replaceChildren(svg(soundOn() ? ICON_BELL : ICON_MUTE));
    bell.setAttribute('aria-label', t(soundOn() ? 'sound_on' : 'sound_off'));
    bell.title = t(soundOn() ? 'sound_on' : 'sound_off');
    bell.setAttribute('aria-pressed', String(soundOn()));
  };
  paintBell();
  conv = h('section', { class: 'xat-conv' }, h('p', { class: 'muted xat-pick' }, t('pick')));
  pop = h('div', { class: 'xat-pop', role: 'dialog', 'aria-label': t('title'), hidden: true },
    h('aside', { class: 'xat-chats' },
      h('header', { class: 'xat-head' }, h('b', { class: 'xat-h' }, t('title')), bell,
        h('button', { type: 'button', class: 'xat-icon-btn', 'aria-label': t('close'), onclick: () => toggle(false) }, svg(ICON_X))),
      h('input', { type: 'search', class: 'xat-search', placeholder: t('search'), 'aria-label': t('search'), oninput: (e) => { S.query = e.target.value; renderChats(); } }),
      chatList),
    conv);
  document.body.append(pop, fab);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.openPop) toggle(false); });
}

function toggle(force, auto = true) {
  S.openPop = force ?? !S.openPop;
  pop.hidden = !S.openPop;
  fab.classList.toggle('on', S.openPop);
  fab.setAttribute('aria-expanded', String(S.openPop));
  if (S.openPop) {
    if (S.cur) { if (S.cur.projectId === NOTIF) markNotifsRead(); else markRead(S.cur.projectId); scrollEnd(); }
    else if (auto && window.matchMedia('(min-width: 721px)').matches && S.projects.length) {
      const first = [...S.projects].sort((a, b) => String((S.last.get(b.id) || {}).created_at || '').localeCompare(String((S.last.get(a.id) || {}).created_at || '')))[0];
      openChat(first.id);
    }
    // Al mòbil no posem el focus a cap camp perquè no surti el teclat de cop.
    if (window.matchMedia('(min-width: 721px)').matches) (pop.querySelector('.xat-form textarea') || pop.querySelector('.xat-search') || fab).focus({ preventScroll: true });
  } else fab.focus({ preventScroll: true });
}

// ---------- Conversa ----------
function renderFile(f) {
  const url = S.urls.get(f.path) || '#';
  if (isImage(f)) return h('a', { class: 'xat-img', href: url, target: '_blank', rel: 'noopener' }, h('img', { src: url, alt: f.name || '', loading: 'lazy' }));
  return h('a', { class: 'xat-file', href: url, target: '_blank', rel: 'noopener' }, '📎 ', f.name || 'fitxer', ' ', h('span', { class: 'muted' }, fmtSize(f.size)));
}

// El xat va per projecte i no depèn dels encàrrecs: cada missatge és text i/o fitxers.
function renderMessage(m) {
  return h('li', { class: `xat-msg ${m.author_id === S.me ? 'mine' : ''}`, 'data-id': m.id },
    h('div', { class: 'xat-meta' }, h('strong', null, who(m)), ' · ', fmtDate(m.created_at)),
    m.body && h('p', { class: 'xat-body' }, m.body),
    (m.files || []).length > 0 && h('div', { class: 'xat-files' }, m.files.map(renderFile)));
}

function scrollEnd() { const l = conv.querySelector('.xat-list'); if (l) l.scrollTop = l.scrollHeight; }

function renderList(forceEnd) {
  const list = conv.querySelector('.xat-list');
  if (!list || !S.cur || S.cur.projectId === NOTIF) return;
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  list.replaceChildren(...(S.cur.messages.length ? S.cur.messages.map(renderMessage) : [h('li', { class: 'muted xat-empty' }, t('empty'))]));
  if (atBottom || forceEnd) scrollEnd();
}

function renderConv() {
  const p = projectOf(S.cur.projectId) || { title: '' };
  const files = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => showPicked() });
  const picked = h('div', { class: 'xat-picked' });
  const body = h('textarea', { rows: 1, maxlength: 4000, placeholder: t('placeholder'), 'aria-label': t('placeholder') });
  const status = h('p', { class: 'xat-status muted', role: 'status' });
  // Llista de fitxers triats, cadascun amb una creu per treure'l abans d'enviar.
  function showPicked() {
    const list = [...files.files];
    picked.replaceChildren(...list.map((f, i) => h('span', { class: 'xat-chip' }, f.name, ' ', h('span', { class: 'muted' }, fmtSize(f.size)),
      h('button', { type: 'button', 'aria-label': `${t('remove')} ${f.name}`, onclick: () => {
        const dt = new DataTransfer();
        list.forEach((x, j) => { if (j !== i) dt.items.add(x); });
        files.files = dt.files;
        showPicked();
      } }, '×'))));
  }
  // El quadre creix amb el text fins a unes 6 línies.
  const grow = () => { body.style.height = 'auto'; body.style.height = Math.min(body.scrollHeight, 140) + 'px'; };
  body.addEventListener('input', grow);
  const form = h('form', { class: 'xat-form', onsubmit: (e) => { e.preventDefault(); send(form, body, files, status, showPicked).then(grow); } },
    picked,
    h('div', { class: 'xat-box' },
      h('button', { type: 'button', class: 'xat-in-btn', 'aria-label': t('attach'), title: t('attach'), onclick: () => files.click() }, svg(ICON_CLIP)),
      body,
      h('button', { type: 'submit', class: 'xat-in-btn xat-send', 'aria-label': t('send'), title: t('send') }, svg(ICON_SEND))),
    files, status);
  // Enter envia; Maj+Enter fa salt de línia.
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  const sub = S.admin ? (S.names.get(p.id) || []).join(', ') : '';
  conv.replaceChildren(
    h('header', { class: 'xat-head xat-conv-head', style: p.color ? `--c:${p.color}` : null },
      h('button', { type: 'button', class: 'xat-icon-btn xat-back', 'aria-label': t('back'), onclick: () => { pop.classList.remove('in-conv'); } }, svg(ICON_BACK)),
      avatar(p),
      h('span', { class: 'xat-conv-title' }, h('b', null, p.title), sub ? h('span', null, sub) : null),
      h('button', { type: 'button', class: 'xat-icon-btn', 'aria-label': t('close'), onclick: () => toggle(false) }, svg(ICON_X))),
    h('ul', { class: 'xat-list', 'aria-live': 'polite' }),
    form);
  renderList(true);
}

async function openChat(projectId) {
  if (!projectId) return;
  if (projectId === NOTIF) return openNotifs();
  S.cur = { projectId, messages: [], people: new Map() };
  pop.classList.add('in-conv');
  conv.replaceChildren(h('p', { class: 'muted xat-pick' }, '…'));
  renderChats();
  const [msgs, people] = await Promise.all([
    sb.from('project_messages').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(200),
    sb.rpc('project_people', { p: projectId }),
  ]);
  if (!S.cur || S.cur.projectId !== projectId) return;
  if (msgs.error) { console.error(msgs.error); conv.replaceChildren(h('p', { class: 'muted xat-pick' }, t('load_error'))); return; }
  S.cur.people = new Map((people.data || []).map((x) => [x.user_id, x]));
  const ms = msgs.data.reverse();
  await signUrls(ms);
  if (!S.cur || S.cur.projectId !== projectId) return;
  S.cur.messages = ms;
  renderConv();
  if (S.openPop) markRead(projectId);
}

async function send(form, body, files, status, showPicked) {
  const text = body.value.trim();
  const picked = [...files.files];
  if (!text && !picked.length) return;
  const big = picked.find((f) => f.size > MAX_FILE);
  if (big) { status.textContent = `${t('too_big')} ${big.name}`; return; }
  const btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  status.textContent = picked.length ? t('uploading') : '';
  const { projectId } = S.cur;
  try {
    const uploaded = [];
    for (const f of picked) {
      const path = filePath(projectId, f.name);
      const { error } = await sb.storage.from('project-files').upload(path, f, { contentType: f.type || undefined });
      if (error) throw error;
      uploaded.push({ path, name: f.name, size: f.size, type: f.type });
    }
    const { data, error } = await sb.from('project_messages')
      .insert({ project_id: projectId, body: text, files: uploaded, kind: messageKind({ isAdmin: S.admin, delivery: false, files: uploaded }) })
      .select().single();
    if (error) throw error;
    body.value = ''; files.value = ''; showPicked(); status.textContent = '';
    await onMessage(data, true);
    body.focus();
  } catch (e) {
    console.error(e);
    status.textContent = t('error');
  } finally {
    btn.disabled = false;
  }
}

// Un missatge nou o canviat (enviat per mi o arribat en directe).
async function onMessage(m, mine = false) {
  const prev = S.last.get(m.project_id);
  const isNew = !prev || prev.id !== m.id && m.created_at >= prev.created_at;
  if (isNew) S.last.set(m.project_id, m);
  const viewing = S.cur && S.cur.projectId === m.project_id;
  if (viewing) {
    await signUrls([m]);
    S.cur.messages = upsertMessage(S.cur.messages, m);
    renderList(mine);
  }
  const fromOther = m.author_id !== S.me && !mine;
  if (isNew && fromOther) {
    const seen = viewing && S.openPop && !document.hidden;
    if (seen) markRead(m.project_id);
    else {
      S.unread.set(m.project_id, (S.unread.get(m.project_id) || 0) + 1);
      const p = projectOf(m.project_id) || {};
      const name = await senderName(m);
      notify({
        title: [name || t('new_msg'), p.title].filter(Boolean).join(' · '), body: preview(m), icon: initials(p.title), color: p.color,
        onclick: () => { toggle(true, false); openChat(m.project_id); },
      });
    }
  }
  renderChats();
  renderFab();
}

// ---------- Xat de Notificacions (només lectura) ----------
const notifUnread = () => S.notifs.filter((n) => !n.read_at).length;
const hm = (s) => String(s || '').slice(0, 5);
const fmtDay = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString(SiteLang.locale(lang), { day: 'numeric', month: 'short' }) : '');
const svcs = (list) => (list || []).map((x) => t(x)).join(', ');

const isReview = (n) => n.kind === 'review_new' || n.kind === 'review_edit';
// Text curt d'una notificació (llista de xats i avisos).
function notifText(n) {
  const d = n.data || {};
  if (n.kind === 'request') return { title: t('n_request'), body: [d.name, svcs(d.services)].filter(Boolean).join(' · ') };
  if (isReview(n)) return { title: t('n_' + n.kind), body: `${d.name || ''} · ${'★'.repeat(d.rating || 0)}` };
  if (n.kind === 'project_added') return { title: t('n_project'), body: `${t('n_project_b')} «${d.project || ''}»` };
  const what = `«${d.title || ''}»${d.project ? ' · ' + d.project : ''}`;
  if (n.kind === 'order_new') return { title: t('n_new'), body: what };
  return { title: t('n_status'), body: `${what}: ${d.from ? t(d.from) + ' → ' : ''}${t(d.to)}` };
}

async function loadNotifs() {
  const { data, error } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(200);
  // Sense la migració la taula no existeix: el xat de Notificacions no surt.
  if (error) { S.notifOk = false; if (!/notifications/.test(error.message || '')) console.error(error); return; }
  S.notifOk = true;
  S.notifs = data.reverse();
  await loadRequests(S.notifs.map((n) => n.request_id));
  await loadReviews(S.notifs.map((n) => n.testimonial_id));
}

// Estat de les opinions (publicada o no), per al botó de Publicar. Només admin.
async function loadReviews(ids) {
  ids = [...new Set(ids.filter(Boolean))];
  if (!S.admin || !ids.length) return;
  const { data, error } = await sb.from('testimonials').select('id,approved,updated_at').in('id', ids);
  if (error) { console.error(error); return; }
  const found = new Set();
  for (const r of data || []) { S.reviews.set(r.id, r); found.add(r.id); }
  for (const id of ids) if (!found.has(id)) S.reviews.set(id, { id, deleted: true });
}

// Opinió nova o editada: estrelles, text i, per a Pau, el botó de publicar-la.
function reviewBlock(n) {
  const d = n.data || {};
  const out = [
    h('p', { class: 'xat-note-p xat-note-stars', 'aria-label': `${d.rating || 0}/5` }, '★'.repeat(d.rating || 0) + '☆'.repeat(5 - (d.rating || 0))),
    d.body ? h('p', { class: 'xat-note-p' }, d.body) : null,
  ];
  if (!S.admin || !n.testimonial_id) return out;
  const r = S.reviews.get(n.testimonial_id) || {};
  const acts = [h('a', { class: 'xat-note-btn', href: '/clients/perfil.html#opinions-admin' }, t('see_profile'))];
  if (r.deleted) out.push(h('p', { class: 'xat-note-p muted' }, t('review_gone')));
  else if (r.approved) out.push(h('p', { class: 'xat-note-ok' }, '✓ ', t('published')));
  else if (r.id) {
    const msg = h('p', { class: 'xat-status', role: 'status' });
    const btn = h('button', { type: 'button', class: 'xat-note-btn primary', onclick: async () => {
      btn.disabled = true; msg.textContent = '';
      const { error } = await sb.from('testimonials').update({ approved: true }).eq('id', r.id);
      if (error) { console.error(error); btn.disabled = false; msg.textContent = t('publish_error'); return; }
      S.reviews.set(r.id, { ...r, approved: true });
      refreshNotifs();
    } }, t('publish'));
    acts.unshift(btn);
    out.push(h('div', { class: 'xat-note-acts' }, acts), msg);
    return out;
  }
  out.push(h('div', { class: 'xat-note-acts' }, acts));
  return out;
}

// Dades de les sol·licituds (estat, contactes) i les seves invitacions, per al botó d'Acceptar. Només admin.
async function loadRequests(ids) {
  ids = [...new Set(ids.filter(Boolean))];
  if (!S.admin || !ids.length) return;
  const [reqs, invs] = await Promise.all([
    sb.from('contact_requests').select('*').in('id', ids),
    sb.from('invites').select('*').in('request_id', ids),
  ]);
  if (reqs.error) console.error(reqs.error);
  const found = new Set();
  for (const r of reqs.data || []) { S.requests.set(r.id, r); found.add(r.id); }
  for (const id of ids) if (!found.has(id) && !reqs.error) S.requests.set(id, { id, deleted: true });
  for (const i of invs.data || []) S.invites.set(i.request_id, i);
}

function notifEntry() {
  const last = S.notifs[S.notifs.length - 1];
  const n = notifUnread();
  const on = S.cur && S.cur.projectId === NOTIF;
  return h('li', null, h('button', {
    type: 'button', class: 'xat-chat xat-chat-notif' + (on ? ' on' : '') + (n ? ' new' : ''),
    'aria-current': on ? 'true' : null, onclick: () => openNotifs(),
  },
    h('span', { class: 'xat-ava xat-ava-notif' }, svg(ICON_INBOX)),
    h('span', { class: 'xat-chat-txt' },
      h('span', { class: 'xat-chat-top' }, h('b', null, t('notifs')), last ? h('time', null, fmtShort(last.created_at)) : null),
      h('span', { class: 'xat-chat-last' },
        h('span', null, last ? notifText(last).title + ': ' + notifText(last).body : t('notifs_none')),
        n ? h('span', { class: 'xat-n' }, n > 99 ? '99+' : n) : null))));
}

function openNotifs() {
  if (!S.notifOk) return;
  S.cur = { projectId: NOTIF, messages: [], people: new Map() };
  pop.classList.add('in-conv');
  renderNotifConv(true);
  renderChats();
  if (S.openPop) markNotifsRead();
}

let notifReadTimer;
function markNotifsRead() {
  if (!notifUnread()) return;
  const at = new Date().toISOString();
  S.notifs = S.notifs.map((n) => (n.read_at ? n : { ...n, read_at: at }));
  renderChats();
  renderFab();
  clearTimeout(notifReadTimer);
  notifReadTimer = setTimeout(() => {
    sb.from('notifications').update({ read_at: at }).is('read_at', null)
      .then(({ error }) => { if (error) console.error(error); });
  }, 400);
}

// Obre un encàrrec: al tauler, sense tornar a carregar la pàgina; a la resta, hi porta.
function openOrder(id) {
  if (document.getElementById('projectes')) {
    toggle(false);
    document.dispatchEvent(new CustomEvent('encarrec:obrir', { detail: { id } }));
  } else location.href = `/clients/?encarrec=${encodeURIComponent(id)}`;
}

function requestBlock(n) {
  const r = S.requests.get(n.request_id) || {};
  const inv = S.invites.get(n.request_id);
  const contacts = [r.email, r.twitter && '@' + String(r.twitter).replace(/^@/, ''), r.discord].filter(Boolean).join(' · ');
  const out = [
    h('p', { class: 'xat-note-tags' }, ((n.data && n.data.services) || r.services || []).map((x) => h('span', null, t(x)))),
    r.channel_name ? h('p', { class: 'xat-note-p' }, r.channel_name) : null,
    contacts ? h('p', { class: 'xat-note-p muted' }, contacts) : null,
  ];
  if (!S.admin || !n.request_id) return out;
  if (inv && inv.used_at) out.push(h('p', { class: 'xat-note-ok' }, '✓ ', t('used')));
  else if (inv) {
    const url = inviteUrl(inv.token);
    const field = h('input', { type: 'text', readonly: true, value: url, 'aria-label': t('invite'), onfocus: (e) => e.target.select() });
    const copy = h('button', { type: 'button', class: 'xat-note-btn', onclick: () => copyText(url, field, () => {
      copy.textContent = t('copied'); setTimeout(() => { copy.textContent = t('copy'); }, 1600);
    }) }, t('copy'));
    field.value = url;
    out.push(h('div', { class: 'xat-note-invite' }, h('b', null, t('invite')), h('div', { class: 'xat-note-row' }, field, copy)));
  } else if (r.deleted) out.push(h('p', { class: 'xat-note-p muted' }, t('deleted')));
  else if (r.status === 'done') out.push(h('p', { class: 'xat-note-p muted' }, t('handled')));
  else if (r.id) {
    const msg = h('p', { class: 'xat-status', role: 'status' });
    const btn = h('button', { type: 'button', class: 'xat-note-btn primary', onclick: async () => {
      btn.disabled = true; btn.textContent = t('accepting'); msg.textContent = '';
      try {
        const invite = await acceptRequest(r);
        S.invites.set(r.id, invite);
        S.requests.set(r.id, { ...r, status: 'done' });
        refreshNotifs();
      } catch (e) {
        console.error(e);
        btn.disabled = false; btn.textContent = t('accept'); msg.textContent = t('accept_error');
      }
    } }, t('accept'));
    out.push(h('div', { class: 'xat-note-acts' }, btn,
      h('a', { class: 'xat-note-btn', href: '/clients/perfil.html#peticions' }, t('see_profile'))), msg);
  }
  return out;
}

function renderNote(n) {
  const d = n.data || {};
  const { title } = notifText(n);
  const p = n.project_id ? projectOf(n.project_id) || { title: d.project, color: null } : null;
  const ic = n.kind === 'request' ? h('span', { class: 'xat-ava xat-ava-notif' }, '✉')
    : isReview(n) ? h('span', { class: 'xat-ava xat-ava-notif' }, '★') : avatar(p);
  let body;
  if (n.kind === 'request') body = [h('p', { class: 'xat-note-main' }, d.name || ''), ...requestBlock(n)];
  else if (isReview(n)) body = [h('p', { class: 'xat-note-main' }, d.name || '', d.role ? h('span', { class: 'muted' }, ' · ', d.role) : null), ...reviewBlock(n)];
  else if (n.kind === 'project_added') {
    body = [
      h('p', { class: 'xat-note-main' }, t('n_project_b'), ' ', h('b', null, `«${(p && p.title) || d.project || ''}»`)),
      h('div', { class: 'xat-note-acts' }, h('button', { type: 'button', class: 'xat-note-btn', onclick: () => openChat(n.project_id) }, t('open_chat'))),
    ];
  }
  else {
    body = [
      h('p', { class: 'xat-note-main' }, `«${d.title || ''}»`, d.project ? h('span', { class: 'muted' }, ' · ', d.project) : null),
      n.kind === 'order_status'
        ? h('p', { class: 'xat-note-st' }, d.from ? h('span', { class: 'st-' + d.from }, t(d.from)) : null, d.from ? ' → ' : null, h('span', { class: 'st-' + d.to }, t(d.to)))
        : d.due_date ? h('p', { class: 'xat-note-p muted' }, `${t('due')}: ${fmtDay(d.due_date)}${d.due_time ? ' · ' + hm(d.due_time) : ''}`) : null,
      n.order_id ? h('div', { class: 'xat-note-acts' }, h('button', { type: 'button', class: 'xat-note-btn', onclick: () => openOrder(n.order_id) }, t('see_order'))) : null,
    ];
  }
  return h('li', { class: 'xat-note' + (n.read_at ? '' : ' unread'), 'data-id': n.id },
    ic,
    h('div', { class: 'xat-note-txt' },
      h('div', { class: 'xat-meta' }, h('strong', null, title), ' · ', fmtDate(n.created_at)),
      body));
}

function renderNotifConv(forceEnd) {
  if (!S.cur || S.cur.projectId !== NOTIF) return;
  const old = conv.querySelector('.xat-notifs');
  const atBottom = !old || old.scrollHeight - old.scrollTop - old.clientHeight < 80;
  const list = h('ul', { class: 'xat-list xat-notifs', 'aria-live': 'polite' },
    S.notifs.length ? S.notifs.map(renderNote) : [h('li', { class: 'muted xat-empty' }, t('notifs_none'))]);
  conv.replaceChildren(
    h('header', { class: 'xat-head xat-conv-head' },
      h('button', { type: 'button', class: 'xat-icon-btn xat-back', 'aria-label': t('back'), onclick: () => { pop.classList.remove('in-conv'); } }, svg(ICON_BACK)),
      h('span', { class: 'xat-ava xat-ava-notif' }, svg(ICON_INBOX)),
      h('span', { class: 'xat-conv-title' }, h('b', null, t('notifs')), h('span', null, t('notifs_sub'))),
      h('button', { type: 'button', class: 'xat-icon-btn', 'aria-label': t('close'), onclick: () => toggle(false) }, svg(ICON_X))),
    list,
    h('p', { class: 'xat-readonly muted' }, t('notifs_ro')));
  if (atBottom || forceEnd) list.scrollTop = list.scrollHeight;
  else list.scrollTop = old.scrollTop;
}

function refreshNotifs() {
  renderNotifConv();
  renderChats();
  renderFab();
}

// Una notificació nova o canviada (en directe).
async function onNotif(p) {
  if (p.eventType === 'DELETE') { S.notifs = S.notifs.filter((n) => n.id !== p.old.id); refreshNotifs(); return; }
  const n = p.new;
  const isNew = !S.notifs.some((x) => x.id === n.id);
  S.notifs = upsertMessage(S.notifs, n);
  if (n.request_id) await loadRequests([n.request_id]);
  if (n.testimonial_id) await loadReviews([n.testimonial_id]);
  if (isNew && !n.read_at) {
    const viewing = S.cur && S.cur.projectId === NOTIF && S.openPop && !document.hidden;
    if (viewing) markNotifsRead();
    else {
      const { title, body } = notifText(n);
      const pr = n.project_id && projectOf(n.project_id);
      notify({
        title, body, icon: n.kind === 'request' ? '✉' : isReview(n) ? '★' : initials((pr && pr.title) || (n.data && n.data.project)), color: pr && pr.color,
        onclick: () => (n.order_id ? openOrder(n.order_id)
          : n.kind === 'project_added' && n.project_id ? (toggle(true, false), openChat(n.project_id))
          : (toggle(true, false), openNotifs())),
      });
    }
  }
  refreshNotifs();
}

function subscribe() {
  let reloadTimer;
  const reload = () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => loadAll().then(() => { if (S.cur && S.cur.messages.length) renderConv(); }), 300); };
  sb.channel('xat')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_messages' }, (p) => {
      if (p.eventType === 'DELETE') {
        if (S.cur) { S.cur.messages = S.cur.messages.filter((m) => m.id !== p.old.id); renderList(); }
        return;
      }
      onMessage(p.new);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_clients' }, reload)
    .subscribe();
  if (S.notifOk) {
    const ch = sb.channel('notificacions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${S.me}` }, onNotif);
    if (S.admin) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'contact_requests' }, (p) => {
      if (p.eventType === 'DELETE') { const r = S.requests.get(p.old.id); if (r) S.requests.set(p.old.id, { ...r, deleted: true }); }
      else if (S.requests.has(p.new.id) || S.notifs.some((n) => n.request_id === p.new.id)) S.requests.set(p.new.id, p.new);
      refreshNotifs();
    });
    ch.subscribe();
    // Acceptada des del perfil (o des d'aquí): s'actualitza el botó.
    document.addEventListener('peticions:canvi', (e) => {
      const d = e.detail || {};
      if (!d.requestId || !d.invite) return;
      S.invites.set(d.requestId, d.invite);
      const r = S.requests.get(d.requestId);
      if (r) S.requests.set(d.requestId, { ...r, status: 'done' });
      refreshNotifs();
    });
  }
  // El tauler avisa quan canvia un projecte (nom, icona, color o clients).
  document.addEventListener('projects:changed', reload);
}

if (typeof document !== 'undefined') {
  document.head.append(h('link', { rel: 'stylesheet', href: '/clients/xat.css' }));
  document.addEventListener('area:ready', async (e) => {
    const d = e.detail || {};
    S.me = d.session && d.session.user && d.session.user.id;
    S.admin = !!d.isAdmin;
    if (S.ready) return;
    S.ready = true;
    build();
    await loadAll();
    subscribe();
    const q = new URLSearchParams(location.search);
    const id = q.get('projecte');
    if (id) { toggle(true, false); openChat(id); }
    else if (q.has('notificacions') && S.notifOk) { toggle(true, false); openNotifs(); }
    else if (q.has('xat')) toggle(true, false); // des de la bombolla del portfolio
  });
  document.addEventListener('notificacions:obrir', () => { if (pop) { toggle(true, false); openNotifs(); } });
  document.addEventListener('projecte:obert', (e) => {
    const id = e.detail && e.detail.projectId;
    if (!id || !pop) return;
    toggle(true, false);
    openChat(id);
  });
}

export { openChat as obrirXat };
