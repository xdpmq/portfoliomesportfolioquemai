// Proyectos y encargos del área de clientes.
// Pau (admin): tablero con columnas por estado, altas de clientes, proyectos y encargos.
// Cliente: sus proyectos con el estado de cada encargo, y un formulario para pedir uno nuevo.
// Se monta en section#projectes cuando /clients/index.html lanza 'area:ready'.
import { sb } from './supabase.js';

const STATUS = ['pending', 'in_progress', 'review', 'delivered'];
const L = {
  es: {
    pending: 'Pendiente', in_progress: 'En curso', review: 'En revisión', delivered: 'Entregado',
    active: 'Activo', paused: 'En pausa', done: 'Terminado',
    board: 'Encargos', my: 'Mis proyectos', all_clients: 'Todos los clientes',
    new_client: 'Nuevo cliente', new_project: 'Nuevo proyecto', new_order: 'Nuevo encargo', request: 'Pedir un encargo',
    name: 'Nombre', email: 'Correo', company: 'Empresa', title: 'Título', desc: 'Descripción', due: 'Fecha de entrega',
    client: 'Cliente', project: 'Proyecto', status: 'Estado', save: 'Guardar', del: 'Borrar', cancel: 'Cancelar',
    empty_col: 'Nada por aquí', no_projects: 'Todavía no hay proyectos.', no_orders: 'Sin encargos todavía.',
    overdue: 'Atrasado', no_due: 'Sin fecha', linked: 'Ha entrado', not_linked: 'Aún no ha entrado',
    confirm_del: '¿Borrar este encargo?', err: 'No se ha podido guardar: ', sent: 'Encargo enviado. Pau lo verá en el tablero.',
    clients: 'Clientes', projects: 'Proyectos', delivered_on: 'Entregado el',
  },
  en: {
    pending: 'Pending', in_progress: 'In progress', review: 'In review', delivered: 'Delivered',
    active: 'Active', paused: 'Paused', done: 'Done',
    board: 'Orders', my: 'My projects', all_clients: 'All clients',
    new_client: 'New client', new_project: 'New project', new_order: 'New order', request: 'Request an order',
    name: 'Name', email: 'Email', company: 'Company', title: 'Title', desc: 'Description', due: 'Due date',
    client: 'Client', project: 'Project', status: 'Status', save: 'Save', del: 'Delete', cancel: 'Cancel',
    empty_col: 'Nothing here', no_projects: 'No projects yet.', no_orders: 'No orders yet.',
    overdue: 'Overdue', no_due: 'No date', linked: 'Has signed in', not_linked: 'Not signed in yet',
    confirm_del: 'Delete this order?', err: 'Could not save: ', sent: 'Order sent. Pau will see it on the board.',
    clients: 'Clients', projects: 'Projects', delivered_on: 'Delivered on',
  },
};
let lang = 'es';
try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'es'; } catch (e) {}
const t = (k) => L[lang][k] || k;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);
export const isOverdue = (o, now = today()) => !!o.due_date && o.status !== 'delivered' && o.due_date < now;
const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString(lang === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// Encargos de cada columna: primero los atrasados y los que vencen antes; los sin fecha al final.
// En "Entregado", los más recientes arriba.
export function byColumn(orders) {
  const cols = Object.fromEntries(STATUS.map((s) => [s, []]));
  for (const o of orders) (cols[o.status] || cols.pending).push(o);
  for (const s of STATUS) {
    cols[s].sort(s === 'delivered'
      ? (a, b) => String(b.delivered_at || '').localeCompare(String(a.delivered_at || ''))
      : (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.created_at?.localeCompare?.(b.created_at) || 0);
  }
  return cols;
}

const badge = (s) => `<span class="pj-badge pj-${s}">${t(s)}</span>`;
const due = (o) => (o.status === 'delivered'
  ? `<span class="muted">${t('delivered_on')} ${fmtDate(o.delivered_at)}</span>`
  : o.due_date
    ? `<span class="${isOverdue(o) ? 'pj-late' : 'muted'}">${isOverdue(o) ? t('overdue') + ' · ' : ''}${fmtDate(o.due_date)}</span>`
    : `<span class="muted">${t('no_due')}</span>`);
const field = (name, label, type = 'text', extra = '') => `<label>${t(label)}<input name="${name}" type="${type}" ${extra}></label>`;
const options = (list, sel) => list.map(([v, txt]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(txt)}</option>`).join('');

// Formulario → objeto, sin campos vacíos.
function formData(form) {
  const d = {};
  for (const [k, v] of new FormData(form)) if (String(v).trim()) d[k] = String(v).trim();
  return d;
}

async function run(q, root) {
  const { data, error } = await q;
  if (error) { root.querySelector('.pj-msg').textContent = t('err') + error.message; throw error; }
  return data;
}

// ---------- Admin ----------
async function admin(root) {
  const state = { filter: '' };
  const load = async () => {
    const [clients, projects, orders] = await Promise.all([
      run(sb.from('clients').select('id,name,email,company,user_id').order('name'), root),
      run(sb.from('projects').select('id,client_id,title,status').order('created_at', { ascending: false }), root),
      run(sb.from('orders').select('id,project_id,title,description,status,due_date,delivered_at,created_at,created_by'), root),
    ]);
    Object.assign(state, { clients, projects, orders });
    draw();
  };
  // Al aceptar una solicitud de acceso (solicituds.js) aparece un cliente nuevo: se recargan los datos.
  document.addEventListener('clients:changed', () => load());

  const draw = () => {
    const { clients, projects, orders, filter } = state;
    const proj = Object.fromEntries(projects.map((p) => [p.id, p]));
    const cli = Object.fromEntries(clients.map((c) => [c.id, c]));
    const shown = orders.filter((o) => !filter || proj[o.project_id]?.client_id === filter);
    const cols = byColumn(shown);
    const projOpts = projects.filter((p) => !filter || p.client_id === filter)
      .map((p) => [p.id, `${cli[p.client_id]?.name || '?'} · ${p.title}`]);

    root.innerHTML = `
      <div class="pj-head">
        <h2 class="display">${t('board')}</h2>
        <select class="pj-filter" aria-label="${t('client')}">${options([['', t('all_clients')], ...clients.map((c) => [c.id, c.name])], filter)}</select>
      </div>
      <p class="pj-msg" role="status"></p>
      <div class="pj-board">${STATUS.map((s) => `
        <section class="pj-col" data-status="${s}" aria-label="${t(s)}">
          <h3 class="label">${t(s)} <span class="muted">${cols[s].length}</span></h3>
          ${cols[s].map((o) => {
            const p = proj[o.project_id] || {};
            return `<article class="pj-card${isOverdue(o) ? ' late' : ''}" draggable="true" data-id="${o.id}">
              <b>${esc(o.title)}</b>
              <span class="muted">${esc(cli[p.client_id]?.name || '')} · <button type="button" class="pj-link" data-open="${p.id}" data-title="${esc(p.title || '')}">${esc(p.title || '')}</button></span>
              ${o.description ? `<p>${esc(o.description)}</p>` : ''}
              <div class="pj-row">${due(o)}
                <select data-act="status" aria-label="${t('status')}">${options(STATUS.map((x) => [x, t(x)]), o.status)}</select>
              </div>
              <div class="pj-row">
                <input type="date" data-act="due" value="${esc(o.due_date || '')}" aria-label="${t('due')}">
                <button type="button" class="pj-link" data-act="del">${t('del')}</button>
              </div>
            </article>`;
          }).join('') || `<p class="muted pj-empty">${t('empty_col')}</p>`}
        </section>`).join('')}
      </div>

      <div class="pj-forms">
        <details><summary class="btn primary">${t('new_order')}</summary>
          <form data-form="order">
            <label>${t('project')}<select name="project_id" required>${options(projOpts)}</select></label>
            ${field('title', 'title', 'text', 'required')}
            <label>${t('desc')}<textarea name="description" rows="3"></textarea></label>
            ${field('due_date', 'due', 'date')}
            <label>${t('status')}<select name="status">${options(STATUS.map((x) => [x, t(x)]), 'pending')}</select></label>
            <button class="btn primary">${t('save')}</button>
          </form>
        </details>
        <details><summary class="btn">${t('new_project')}</summary>
          <form data-form="project">
            <label>${t('client')}<select name="client_id" required>${options(clients.map((c) => [c.id, c.name]), filter)}</select></label>
            ${field('title', 'title', 'text', 'required')}
            <label>${t('desc')}<textarea name="description" rows="3"></textarea></label>
            <button class="btn primary">${t('save')}</button>
          </form>
        </details>
        <details><summary class="btn">${t('new_client')}</summary>
          <form data-form="client">
            ${field('name', 'name', 'text', 'required')}
            ${field('email', 'email', 'email')}
            ${field('company', 'company')}
            <button class="btn primary">${t('save')}</button>
          </form>
        </details>
      </div>

      <h3 class="label pj-sub">${t('clients')}</h3>
      <ul class="pj-clients">${clients.map((c) => `<li><b>${esc(c.name)}</b>
        <span class="muted">${esc(c.email || '')}${c.company ? ' · ' + esc(c.company) : ''}</span>
        <span class="tag">${t(c.user_id ? 'linked' : 'not_linked')}</span>
        <span class="muted">${projects.filter((p) => p.client_id === c.id).map((p) => `<button type="button" class="pj-link" data-open="${p.id}" data-title="${esc(p.title)}">${esc(p.title)} (${t(p.status)})</button>`).join(' ')}</span></li>`).join('')}
      </ul>`;
  };

  const setOrder = async (id, patch) => {
    const row = await run(sb.from('orders').update(patch).eq('id', id).select().single(), root);
    state.orders = state.orders.map((o) => (o.id === id ? row : o));
    draw();
  };

  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.classList.contains('pj-filter')) { state.filter = el.value; return draw(); }
    const id = el.closest('.pj-card')?.dataset.id;
    if (!id) return;
    if (el.dataset.act === 'status') setOrder(id, { status: el.value });
    if (el.dataset.act === 'due') setOrder(id, { due_date: el.value || null });
  });
  root.addEventListener('click', async (e) => {
    const id = e.target.closest('.pj-card')?.dataset.id;
    if (e.target.dataset.act === 'del' && id && confirm(t('confirm_del'))) {
      await run(sb.from('orders').delete().eq('id', id), root);
      state.orders = state.orders.filter((o) => o.id !== id);
      draw();
    }
  });
  // Arrastrar una tarjeta a otra columna cambia su estado.
  root.addEventListener('dragstart', (e) => { const c = e.target.closest?.('.pj-card'); if (c) e.dataTransfer.setData('text/plain', c.dataset.id); });
  root.addEventListener('dragover', (e) => { if (e.target.closest('.pj-col')) e.preventDefault(); });
  root.addEventListener('drop', (e) => {
    const col = e.target.closest('.pj-col');
    const id = e.dataTransfer.getData('text/plain');
    const o = state.orders.find((x) => x.id === id);
    if (col && o && o.status !== col.dataset.status) { e.preventDefault(); setOrder(id, { status: col.dataset.status }); }
  });
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const d = formData(f);
    if (f.dataset.form === 'client') {
      if (d.email) d.email = d.email.toLowerCase();
      state.clients = [...state.clients, await run(sb.from('clients').insert(d).select().single(), root)].sort((a, b) => a.name.localeCompare(b.name));
    } else if (f.dataset.form === 'project') {
      state.projects = [await run(sb.from('projects').insert(d).select().single(), root), ...state.projects];
    } else if (f.dataset.form === 'order') {
      state.orders = [...state.orders, await run(sb.from('orders').insert(d).select().single(), root)];
    }
    draw();
  });

  await load();
}

// ---------- Cliente ----------
async function client(root) {
  const load = async () => {
    const [projects, orders] = await Promise.all([
      run(sb.from('projects').select('id,title,description,status').order('created_at', { ascending: false }), root),
      run(sb.from('orders').select('id,project_id,title,description,status,due_date,delivered_at,created_at').order('created_at', { ascending: false }), root),
    ]);
    root.innerHTML = `
      <h2 class="display">${t('my')}</h2>
      <p class="pj-msg" role="status"></p>
      ${projects.length ? projects.map((p) => {
        const mine = orders.filter((o) => o.project_id === p.id);
        const open = mine.filter((o) => o.status !== 'delivered');
        return `<section class="pj-project">
          <div class="pj-row"><h3 class="display"><button type="button" class="pj-open" data-open="${p.id}" data-title="${esc(p.title)}">${esc(p.title)}</button></h3>${badge(p.status)}</div>
          ${p.description ? `<p class="muted">${esc(p.description)}</p>` : ''}
          <ol class="pj-progress" aria-label="${t('status')}">${STATUS.map((s) => `<li>${t(s)} <b>${mine.filter((o) => o.status === s).length}</b></li>`).join('')}</ol>
          ${mine.length ? `<ul class="pj-list">${[...open, ...mine.filter((o) => o.status === 'delivered')].map((o) => `
            <li class="${isOverdue(o) ? 'late' : ''}"><b>${esc(o.title)}</b>${badge(o.status)}${due(o)}
            ${o.description ? `<p class="muted">${esc(o.description)}</p>` : ''}</li>`).join('')}</ul>`
            : `<p class="muted">${t('no_orders')}</p>`}
        </section>`;
      }).join('') : `<p class="muted">${t('no_projects')}</p>`}
      ${projects.length ? `<details class="pj-forms"><summary class="btn primary">${t('request')}</summary>
        <form data-form="request">
          <label>${t('project')}<select name="project_id" required>${options(projects.map((p) => [p.id, p.title]))}</select></label>
          ${field('title', 'title', 'text', 'required')}
          <label>${t('desc')}<textarea name="description" rows="3"></textarea></label>
          ${field('due_date', 'due', 'date')}
          <button class="btn primary">${t('save')}</button>
        </form></details>` : ''}`;
  };
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    await run(sb.from('orders').insert(formData(e.target)), root);
    await load();
    root.querySelector('.pj-msg').textContent = t('sent');
  });
  await load();
}

// Clic en un proyecto: abre su chat (clients/xat, escucha 'projecte:obert').
function openProject(e) {
  const b = e.target.closest('[data-open]');
  if (b) document.dispatchEvent(new CustomEvent('projecte:obert', { detail: { projectId: b.dataset.open, title: b.dataset.title } }));
}

export async function mount(root, isAdmin) {
  root.addEventListener('click', openProject);
  if (!document.querySelector('link[href="/clients/projectes.css"]')) {
    document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/clients/projectes.css">');
  }
  root.classList.add('pj');
  return isAdmin ? admin(root) : client(root);
}

if (typeof document !== 'undefined') {
  document.addEventListener('area:ready', (e) => {
    const root = document.getElementById('projectes');
    if (root) mount(root, !!e.detail?.isAdmin).catch((err) => console.error(err));
  });
}
