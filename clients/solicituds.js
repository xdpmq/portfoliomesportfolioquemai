// Solicitudes (solo admin), en section#solicituds de /clients/. Las nuevas llegan en directo.
// - Registros: clientes nuevos que piden acceso. Al aceptar se crea el cliente enlazado a la cuenta.
// - Encargos: lo que un cliente pide con "Pedir encargo" (status 'requested'). Al aceptar pasa a Pendiente;
//   al rechazar queda como 'rejected'. Lo mismo se puede hacer desde la ventana del encargo en el tablero.
import { sb } from './supabase.js';

const T = {
  es: {
    title: 'Solicitudes', none: 'No hay solicitudes pendientes.', accept: 'Aceptar', reject: 'Rechazar',
    confirm_reject: '¿Rechazar esta solicitud?', error: 'No se ha podido guardar. Prueba otra vez.',
    accepted: 'Aceptada: ya aparece en tus clientes.',
    signups: 'Registros', orders: 'Encargos pedidos', order_accepted: 'Aceptado: ya está en Pendiente.',
    open: 'Ver en el tablero', no_type: 'Sin tipo', confirm_reject_order: '¿Rechazar este encargo?',
  },
  en: {
    title: 'Requests', none: 'No pending requests.', accept: 'Accept', reject: 'Reject',
    confirm_reject: 'Reject this request?', error: 'Could not save. Try again.',
    accepted: 'Accepted: it is now in your clients.',
    signups: 'Sign-ups', orders: 'Requested orders', order_accepted: 'Accepted: it is now in Pending.',
    open: 'Open on the board', no_type: 'No type', confirm_reject_order: 'Reject this order?',
  },
};
let lang = 'es';
try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'es'; } catch (e) {}
const t = (k) => T[lang][k];

const root = document.getElementById('solicituds');
let list = [];
let orders = [];

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false && k !== '') el.append(k instanceof Node ? k : String(k));
  return el;
}

const fmt = (d) => new Date(d).toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function signupItem(r) {
  return h('li', { class: 'sol' },
    h('div', null,
      h('strong', null, r.name || r.email), ' · ', h('a', { href: 'mailto:' + r.email }, r.email),
      r.company ? h('p', null, r.company) : null,
      r.message ? h('p', null, r.message) : null,
      h('p', { class: 'muted' }, fmt(r.created_at))),
    h('div', { class: 'btns' },
      h('button', { type: 'button', class: 'btn primary', onclick: (e) => decide(r.id, true, e.target) }, t('accept')),
      h('button', { type: 'button', class: 'btn', onclick: (e) => decide(r.id, false, e.target) }, t('reject'))));
}

function orderItem(o) {
  const p = o.projects || {};
  return h('li', { class: 'sol' },
    h('div', null,
      h('strong', null, o.title), ' · ', (p.clients && p.clients.name) || '', ' · ', p.title || '',
      h('p', null, h('span', { class: 'sol-type' }, (o.order_types && o.order_types.name) || t('no_type'))),
      o.description ? h('p', null, o.description) : null,
      h('p', { class: 'muted' }, fmt(o.created_at))),
    h('div', { class: 'btns' },
      h('button', { type: 'button', class: 'btn primary', onclick: (e) => decideOrder(o.id, true, e.target) }, t('accept')),
      h('button', { type: 'button', class: 'btn', onclick: (e) => decideOrder(o.id, false, e.target) }, t('reject'))));
}

function render(note) {
  const pending = list.filter((r) => r.status === 'pending');
  const total = pending.length + orders.length;
  root.replaceChildren(...[
    h('div', { class: 'block-head' }, h('h2', { class: 'display' }, t('title'), total ? h('span', { class: 'sol-count' }, total) : null)),
    note ? h('p', { class: 'form-msg ok', role: 'status' }, note) : null,
    !total ? h('p', { class: 'muted' }, t('none')) : null,
    orders.length ? h('h3', { class: 'label sol-sub' }, t('orders'), ' · ', orders.length) : null,
    orders.length ? h('ul', { class: 'sol-list' }, orders.map(orderItem)) : null,
    pending.length ? h('h3', { class: 'label sol-sub' }, t('signups'), ' · ', pending.length) : null,
    pending.length ? h('ul', { class: 'sol-list' }, pending.map(signupItem)) : null,
  ].filter(Boolean));
}

async function decideOrder(id, accept, btn) {
  if (!accept && !confirm(t('confirm_reject_order'))) return;
  btn.disabled = true;
  const { error } = await sb.from('orders').update({ status: accept ? 'pending' : 'rejected' }).eq('id', id).eq('status', 'requested');
  if (error) { console.error(error); btn.disabled = false; alert(t('error')); return; }
  orders = orders.filter((o) => o.id !== id);
  render(accept ? t('order_accepted') : null);
  document.dispatchEvent(new CustomEvent('orders:changed', { detail: { from: 'solicituds' } }));
}

async function loadOrders() {
  const { data, error } = await sb.from('orders')
    .select('id,title,description,created_at,status,projects(title,clients(name)),order_types(name)')
    .eq('status', 'requested').order('created_at');
  if (error) { console.error(error); return; }
  orders = data;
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

let reloadTimer;
const reloadOrders = () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(async () => { await loadOrders(); render(); }, 250); };

async function load() {
  const [{ data, error }] = await Promise.all([
    sb.from('signup_requests').select('*').eq('status', 'pending').order('created_at'),
    loadOrders(),
  ]);
  if (error) { console.error(error); return; }
  list = data;
  render();
  // Si se acepta o rechaza desde el tablero, se quita de aquí.
  document.addEventListener('orders:changed', (e) => { if (!e.detail || e.detail.from !== 'solicituds') reloadOrders(); });
  sb.channel('solicituds')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'signup_requests' }, (p) => {
      if (p.eventType === 'DELETE') list = list.filter((r) => r.id !== p.old.id);
      else list = [...list.filter((r) => r.id !== p.new.id), p.new];
      render();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, reloadOrders)
    .subscribe();
}

if (root) {
  document.addEventListener('area:ready', (e) => { if (e.detail && e.detail.isAdmin) load(); });
}
