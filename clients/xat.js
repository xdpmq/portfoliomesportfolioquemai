// Xat per projecte a l'àrea de clients (section#xat de /clients/).
// Missatges en temps real (Supabase Realtime), referències amb fitxers i aprovació d'entregues.
//
// S'obre un projecte de dues maneres:
//   document.dispatchEvent(new CustomEvent('projecte:obert', { detail: { projectId, title } }))
//   o amb /clients/?projecte=<id>
// Necessita l'event 'area:ready' ({ session, isAdmin }) que dispara la pàgina quan hi ha sessió.
import { sb } from './supabase.js';
import { MAX_FILE, filePath, isImage, fmtSize, upsertMessage, messageKind } from './xat-utils.js';

const T = {
  es: {
    title: 'Mensajes', empty: 'Todavía no hay mensajes. Escribe el primero.', placeholder: 'Escribe un mensaje…',
    send: 'Enviar', attach: 'Adjuntar', delivery: 'Es una entrega', order: 'Encargo', no_order: 'Sin encargo',
    you: 'Tú', pau: 'Pau', client: 'Cliente', tag_delivery: 'Entrega', tag_reference: 'Referencia',
    approve: 'Aprobar entrega', approved: 'Aprobada', pending: 'Pendiente de aprobación',
    confirm: '¿Seguro que quieres aprobar esta entrega?', too_big: 'Este archivo pasa de 50 MB:',
    error: 'No se ha podido enviar. Inténtalo otra vez.', load_error: 'No se han podido cargar los mensajes.',
    pick: 'Elige un proyecto para ver sus mensajes.', uploading: 'Subiendo…',
  },
  en: {
    title: 'Messages', empty: 'No messages yet. Write the first one.', placeholder: 'Write a message…',
    send: 'Send', attach: 'Attach', delivery: 'This is a delivery', order: 'Order', no_order: 'No order',
    you: 'You', pau: 'Pau', client: 'Client', tag_delivery: 'Delivery', tag_reference: 'Reference',
    approve: 'Approve delivery', approved: 'Approved', pending: 'Waiting for approval',
    confirm: 'Approve this delivery?', too_big: 'This file is over 50 MB:',
    error: 'Could not send. Please try again.', load_error: 'Could not load the messages.',
    pick: 'Pick a project to see its messages.', uploading: 'Uploading…',
  },
};
let lang = 'es';
try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'es'; } catch (e) {}
const t = (k) => T[lang][k];

const root = document.getElementById('xat');
let me = null;          // id de l'usuari
let admin = false;
let current = null;     // { projectId, title, messages, orders, channel, urls }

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

function fmtDate(iso) {
  return new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function who(m) {
  if (m.author_id === me) return t('you');
  return admin ? t('client') : t('pau');
}

// URLs firmades (1 h) per als fitxers privats del bucket.
async function signUrls(messages) {
  const paths = [...new Set(messages.flatMap((m) => (m.files || []).map((f) => f.path)))].filter((p) => !current.urls.has(p));
  if (!paths.length) return;
  const { data } = await sb.storage.from('project-files').createSignedUrls(paths, 3600);
  for (const d of data || []) if (d.signedUrl) current.urls.set(d.path, d.signedUrl);
}

function renderFile(f) {
  const url = current.urls.get(f.path) || '#';
  if (isImage(f)) {
    return h('a', { class: 'xat-img', href: url, target: '_blank', rel: 'noopener' }, h('img', { src: url, alt: f.name || '', loading: 'lazy' }));
  }
  return h('a', { class: 'xat-file', href: url, target: '_blank', rel: 'noopener' }, '📎 ', f.name || 'fitxer', ' ', h('span', { class: 'muted' }, fmtSize(f.size)));
}

function renderMessage(m) {
  const order = m.order_id && current.orders.find((o) => o.id === m.order_id);
  const tag = m.kind === 'delivery' ? t('tag_delivery') : m.kind === 'reference' ? t('tag_reference') : null;
  let foot = null;
  if (m.kind === 'delivery') {
    if (m.approved_at) foot = h('p', { class: 'xat-ok' }, '✓ ', t('approved'), ' · ', fmtDate(m.approved_at));
    else if (!admin) foot = h('button', { type: 'button', class: 'btn primary xat-approve', onclick: () => approve(m.id) }, t('approve'));
    else foot = h('p', { class: 'muted' }, t('pending'));
  }
  return h('li', { class: `xat-msg ${m.author_id === me ? 'mine' : ''} ${m.kind}`, 'data-id': m.id },
    h('div', { class: 'xat-meta' },
      h('strong', null, who(m)), ' · ', fmtDate(m.created_at),
      tag && h('span', { class: 'xat-tag' }, tag),
      order && h('span', { class: 'xat-tag' }, order.title)),
    m.body && h('p', { class: 'xat-body' }, m.body),
    (m.files || []).length > 0 && h('div', { class: 'xat-files' }, m.files.map(renderFile)),
    foot);
}

function renderList() {
  const list = root.querySelector('.xat-list');
  if (!list) return;
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  list.replaceChildren(...(current.messages.length ? current.messages.map(renderMessage) : [h('li', { class: 'muted xat-empty' }, t('empty'))]));
  if (atBottom || list.dataset.first !== '0') { list.scrollTop = list.scrollHeight; list.dataset.first = '0'; }
}

function renderShell() {
  const files = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => showPicked() });
  const picked = h('div', { class: 'xat-picked muted' });
  const body = h('textarea', { rows: 2, maxlength: 4000, placeholder: t('placeholder'), 'aria-label': t('placeholder') });
  const status = h('p', { class: 'xat-status muted', role: 'status' });
  let adminBits = null;
  if (admin) {
    const sel = h('select', { name: 'order', 'aria-label': t('order') },
      h('option', { value: '' }, t('no_order')),
      current.orders.filter((o) => o.status !== 'requested' && o.status !== 'rejected').map((o) => h('option', { value: o.id }, o.title)));
    adminBits = h('div', { class: 'xat-admin' },
      h('label', null, h('input', { type: 'checkbox', name: 'delivery' }), ' ', t('delivery')), sel);
  }
  function showPicked() { picked.textContent = [...files.files].map((f) => `${f.name} (${fmtSize(f.size)})`).join(', '); }

  const form = h('form', { class: 'xat-form', onsubmit: (e) => { e.preventDefault(); send(form, body, files, status, showPicked); } },
    body,
    picked,
    adminBits,
    h('div', { class: 'btns' },
      h('button', { type: 'button', class: 'btn', onclick: () => files.click() }, t('attach')),
      h('button', { type: 'submit', class: 'btn primary' }, t('send'))),
    files, status);
  // Ctrl/Cmd + Enter envia.
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });

  root.replaceChildren(
    h('div', { class: 'block-head' }, h('h2', { class: 'display' }, current.title || t('title'))),
    h('ul', { class: 'xat-list', 'aria-live': 'polite', 'data-first': '1' }),
    form);
  renderList();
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
  const { projectId } = current;
  try {
    const uploaded = [];
    for (const f of picked) {
      const path = filePath(projectId, f.name);
      const { error } = await sb.storage.from('project-files').upload(path, f, { contentType: f.type || undefined });
      if (error) throw error;
      uploaded.push({ path, name: f.name, size: f.size, type: f.type });
    }
    const delivery = admin && form.elements.delivery && form.elements.delivery.checked;
    const orderId = (admin && form.elements.order && form.elements.order.value) || null;
    const { data, error } = await sb.from('project_messages')
      .insert({ project_id: projectId, order_id: orderId, body: text, files: uploaded, kind: messageKind({ isAdmin: admin, delivery, files: uploaded }) })
      .select().single();
    if (error) throw error;
    body.value = ''; files.value = ''; showPicked(); status.textContent = '';
    if (form.elements.delivery) form.elements.delivery.checked = false;
    await addMessages([data]);
  } catch (e) {
    console.error(e);
    status.textContent = t('error');
  } finally {
    btn.disabled = false;
  }
}

async function approve(id) {
  if (!confirm(t('confirm'))) return;
  const { data, error } = await sb.rpc('approve_delivery', { message_id: id });
  if (error) { console.error(error); alert(t('error')); return; }
  await addMessages([data]);
}

async function addMessages(ms) {
  if (!current) return;
  const projectId = current.projectId;
  await signUrls(ms);
  if (!current || current.projectId !== projectId) return;
  for (const m of ms) current.messages = upsertMessage(current.messages, m);
  renderList();
}

async function open(projectId, title) {
  if (!projectId || !root) return;
  if (current && current.channel) sb.removeChannel(current.channel);
  current = { projectId, title, messages: [], orders: [], channel: null, urls: new Map() };
  root.hidden = false;

  const [msgs, orders] = await Promise.all([
    sb.from('project_messages').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(200),
    sb.from('orders').select('id, title, status').eq('project_id', projectId),
  ]);
  if (!current || current.projectId !== projectId) return;
  if (msgs.error) { console.error(msgs.error); root.replaceChildren(h('p', { class: 'muted' }, t('load_error'))); return; }
  current.orders = orders.data || [];
  renderShell();
  await addMessages(msgs.data.reverse());

  // Missatges nous i aprovacions arriben en directe. Realtime només envia el que l'RLS deixa llegir.
  current.channel = sb.channel(`xat:${projectId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_messages', filter: `project_id=eq.${projectId}` }, (p) => {
      if (p.eventType === 'DELETE') {
        current.messages = current.messages.filter((m) => m.id !== p.old.id);
        renderList();
      } else addMessages([p.new]);
    })
    .subscribe();
}

if (root) {
  document.head.append(h('link', { rel: 'stylesheet', href: '/clients/xat.css' }));
  root.replaceChildren(h('p', { class: 'muted' }, t('pick')));
  document.addEventListener('area:ready', (e) => {
    me = e.detail && e.detail.session && e.detail.session.user && e.detail.session.user.id;
    admin = !!(e.detail && e.detail.isAdmin);
    const id = new URLSearchParams(location.search).get('projecte');
    if (id) open(id);
  });
  document.addEventListener('projecte:obert', (e) => open(e.detail && e.detail.projectId, e.detail && e.detail.title));
}

export { open as obrirXat };
