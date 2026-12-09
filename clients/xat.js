// Xat de l'àrea de clients en una bombolla flotant (a baix a la dreta).
// En clicar-la s'obre una finestra amb tots els xats (un per projecte) a l'esquerra, com WhatsApp o Discord,
// i la conversa a la dreta. Un xat per projecte, independent dels encàrrecs: text i fitxers en temps real.
// Els no llegits es guarden a public.chat_reads, així que es mantenen entre dispositius.
//
// Obrir un xat des d'una altra part de la pàgina:
//   document.dispatchEvent(new CustomEvent('projecte:obert', { detail: { projectId } }))
//   o amb /clients/?projecte=<id>
// Necessita l'event 'area:ready' ({ session, isAdmin }).
import { sb } from './supabase.js';
import { MAX_FILE, filePath, isImage, fmtSize, upsertMessage, messageKind } from './xat-utils.js';
import { notify, setBadge, soundOn, setSound } from './avisos.js';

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
  },
};
// L'idioma el decideix /lang.js (SiteLang): ca, es o en.
let lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => T[lang][k];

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
};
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
const ICON_MUTE = ICON_BELL + '<path d="M4 4l16 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';

const fmtDate = (iso) => new Date(iso).toLocaleString(SiteLang.locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function fmtShort(iso) {
  const d = new Date(iso);
  const same = d.toDateString() === new Date().toDateString();
  return d.toLocaleString(SiteLang.locale(lang), same ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' });
}
const projectOf = (id) => S.projects.find((p) => p.id === id);
const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// Icona del projecte: imatge pujada (URL signada), emoji o inicials.
const avatar = (p, cls = 'xat-ava') => {
  const url = p && p.icon_path && S.urls.get(p.icon_path);
  return h('span', { class: cls + (url ? ' img' : ''), style: p && p.color ? `--c:${p.color}` : null },
    url ? h('img', { src: url, alt: '' }) : (p && p.icon) || initials(p && p.title));
};
const preview = (m) => (m ? (m.body || `📎 ${(m.files && m.files[0] && m.files[0].name) || t('file')}`) : '');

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
function totalUnread() { let n = 0; for (const v of S.unread.values()) n += v; return n; }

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
  chatList.replaceChildren(...(list.length ? list.map((p) => {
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
  }) : [h('li', { class: 'muted xat-none' }, t('no_chats'))]));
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
    if (S.cur) { markRead(S.cur.projectId); scrollEnd(); }
    else if (auto && window.matchMedia('(min-width: 721px)').matches && S.projects.length) {
      const first = [...S.projects].sort((a, b) => String((S.last.get(b.id) || {}).created_at || '').localeCompare(String((S.last.get(a.id) || {}).created_at || '')))[0];
      openChat(first.id);
    }
    // Al mòbil no posem el focus a cap camp perquè no surti el teclat de cop.
    if (window.matchMedia('(min-width: 721px)').matches) (pop.querySelector('.xat-form textarea') || pop.querySelector('.xat-search')).focus({ preventScroll: true });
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
  if (!list || !S.cur) return;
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
      notify({
        title: `${t('new_msg')} · ${p.title || ''}`, body: preview(m), icon: p.icon || initials(p.title), color: p.color,
        onclick: () => { toggle(true, false); openChat(m.project_id); },
      });
    }
  }
  renderChats();
  renderFab();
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
    else if (q.has('xat')) toggle(true, false); // des de la bombolla del portfolio
  });
  document.addEventListener('projecte:obert', (e) => {
    const id = e.detail && e.detail.projectId;
    if (!id || !pop) return;
    toggle(true, false);
    openChat(id);
  });
}

export { openChat as obrirXat };
