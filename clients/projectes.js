// Tablero de encargos del área de clientes (section#projectes de /clients/).
// Pau (admin) ve a todos sus clientes; cada cliente ve el mismo tablero pero solo con lo suyo (lo decide la RLS).
// - Columnas por estado. Pau arrastra las tarjetas de una columna a otra.
// - Clic en una tarjeta: ventana con título, tipo y briefing editables, referencias e imágenes del trabajo.
// - "Pedir encargo" (cliente) entra directamente en Pendiente. Solo se aprueban los registros de clientes nuevos.
// - Un proyecto puede tener varios clientes (public.project_clients), una imagen y un color.
// - Aviso con sonido cuando otra persona crea un encargo (clients/avisos.js).
// Se monta cuando /clients/index.html lanza 'area:ready' ({ session, isAdmin }).
import { sb, emptyStorageTrash } from './supabase.js';

export const COLS = ['pending', 'in_progress', 'review', 'delivered'];
const BUCKET = 'project-files';
const MAX_FILE = 50 * 1024 * 1024;

const L = {
  ca: {
    pending: 'Pendent', in_progress: 'En curs', review: 'En revisió', delivered: 'Entregat',
    requested: 'Sol·licitud', rejected: 'Rebutjat',
    active: 'Actiu', paused: 'En pausa', done: 'Acabat',
    board: 'Encàrrecs', clients: 'Clients', all: 'Tots', projects: 'Projectes', all_projects: 'Tots els projectes',
    add_client: '+ Afegir client', add_project: '+ Projecte nou', new_order: '+ Encàrrec nou', ask: '+ Demanar encàrrec',
    search: 'Cercar encàrrec…', group: 'Agrupar', g_none: 'Sense agrupar', g_client: 'Client', g_project: 'Projecte',
    s_open: 'Oberts', s_late: 'Endarrerits', s_review: 'En revisió', s_req: 'Sol·licituds', s_done: 'Entregats',
    empty: 'Res per aquí', no_projects: 'Encara no hi ha projectes.', late: 'Endarrerit', no_due: 'Sense data',
    title: 'Títol', type: 'Tipus d’encàrrec', no_type: 'Sense tipus', new_type: '+ Crear etiqueta nova…', type_name: 'Nom de l’etiqueta',
    add: 'Afegir', brief: 'Briefing', brief_ph: 'Què necessites, mides, textos, colors, idees…', project: 'Projecte', client: 'Client',
    due: 'Data d’entrega', due_time: 'Hora', need_due: 'Posa la data d’entrega.', status: 'Estat', refs: 'Imatges de referència', add_refs: 'Afegir referències',
    work: 'Imatges del treball', add_work: 'Adjuntar imatges', no_files: 'Encara cap.', remove: 'Treure',
    save: 'Desar canvis', create: 'Crear encàrrec', send: 'Enviar sol·licitud', cancel: 'Cancel·lar', close: 'Tancar',
    accept: 'Acceptar sol·licitud', reject: 'Rebutjar', confirm_reject: 'Vols rebutjar aquesta sol·licitud?',
    approve: 'Aprovar entrega', changes: 'Demanar canvis', open_chat: 'Obrir el xat del projecte', del: 'Esborrar encàrrec',
    confirm_del: 'Vols esborrar aquest encàrrec i les seves imatges?',
    req_note: 'En Pau revisarà la sol·licitud i l’acceptarà o t’escriurà.', rej_note: 'Aquesta sol·licitud s’ha rebutjat.',
    review_note: 'En Pau ha marcat aquest encàrrec per revisar. L’aproves?',
    name: 'Nom', email: 'Correu', company: 'Empresa', desc: 'Descripció',
    saved: 'Desat.', sent: 'Sol·licitud enviada. En Pau la veurà al seu tauler.', err: 'No s’ha pogut desar: ',
    too_big: 'Passa de 50 MB:', need_project: 'Primer cal un projecte.', created_by_you: 'Creat per tu',
    order_sent: 'Encàrrec creat. Ja és a Pendent.', edit_project: 'Editar projecte', icon: 'Icona', color: 'Color',
    clients_of: 'Clients del projecte', clients_optional: 'opcional', del_project: 'Eliminar projecte',
    confirm_del_project: (n) => `Vols eliminar el projecte «${n}»? S’esborraran també tots els seus encàrrecs, el xat i les imatges. No es pot desfer.`,
    project_deleted: 'Projecte eliminat.',
    new_order_notif: 'Encàrrec nou', chat: 'Xat', no_clients: 'Sense clients', edit: 'Editar',
    upload_icon: 'Pujar imatge', remove_icon: 'Treure imatge',
    expiry_note: (d) => `Les imatges d’aquest encàrrec es guarden a la Biblioteca fins al ${d}. Després s’eliminen, però sempre me les pots tornar a demanar.`,
  },
  es: {
    pending: 'Pendiente', in_progress: 'En curso', review: 'En revisión', delivered: 'Entregado',
    requested: 'Solicitud', rejected: 'Rechazado',
    active: 'Activo', paused: 'En pausa', done: 'Terminado',
    board: 'Encargos', clients: 'Clientes', all: 'Todos', projects: 'Proyectos', all_projects: 'Todos los proyectos',
    add_client: '+ Añadir cliente', add_project: '+ Nuevo proyecto', new_order: '+ Nuevo encargo', ask: '+ Pedir encargo',
    search: 'Buscar encargo…', group: 'Agrupar', g_none: 'Sin agrupar', g_client: 'Cliente', g_project: 'Proyecto',
    s_open: 'Abiertos', s_late: 'Atrasados', s_review: 'En revisión', s_req: 'Solicitudes', s_done: 'Entregados',
    empty: 'Nada por aquí', no_projects: 'Todavía no hay proyectos.', late: 'Atrasado', no_due: 'Sin fecha',
    title: 'Título', type: 'Tipo de encargo', no_type: 'Sin tipo', new_type: '+ Crear etiqueta nueva…', type_name: 'Nombre de la etiqueta',
    add: 'Añadir', brief: 'Briefing', brief_ph: 'Qué necesitas, medidas, textos, colores, ideas…', project: 'Proyecto', client: 'Cliente',
    due: 'Fecha de entrega', due_time: 'Hora', need_due: 'Pon la fecha de entrega.', status: 'Estado', refs: 'Imágenes de referencia', add_refs: 'Añadir referencias',
    work: 'Imágenes del trabajo', add_work: 'Adjuntar imágenes', no_files: 'Ninguna todavía.', remove: 'Quitar',
    save: 'Guardar cambios', create: 'Crear encargo', send: 'Enviar solicitud', cancel: 'Cancelar', close: 'Cerrar',
    accept: 'Aceptar solicitud', reject: 'Rechazar', confirm_reject: '¿Rechazar esta solicitud?',
    approve: 'Aprobar entrega', changes: 'Pedir cambios', open_chat: 'Abrir el chat del proyecto', del: 'Borrar encargo',
    confirm_del: '¿Borrar este encargo y sus imágenes?',
    req_note: 'Pau revisará la solicitud y la aceptará o te escribirá.', rej_note: 'Esta solicitud se ha rechazado.',
    review_note: 'Pau ha marcado este encargo para revisión. ¿Lo apruebas?',
    name: 'Nombre', email: 'Correo', company: 'Empresa', desc: 'Descripción',
    saved: 'Guardado.', sent: 'Solicitud enviada. Pau la verá en su tablero.', err: 'No se ha podido guardar: ',
    too_big: 'Pasa de 50 MB:', need_project: 'Primero hace falta un proyecto.', created_by_you: 'Creado por ti',
    order_sent: 'Encargo creado. Ya está en Pendiente.', edit_project: 'Editar proyecto', icon: 'Icono', color: 'Color',
    clients_of: 'Clientes del proyecto', clients_optional: 'opcional', del_project: 'Eliminar proyecto',
    confirm_del_project: (n) => `¿Eliminar el proyecto «${n}»? Se borrarán también todos sus encargos, el chat y las imágenes. No se puede deshacer.`,
    project_deleted: 'Proyecto eliminado.',
    new_order_notif: 'Encargo nuevo', chat: 'Chat', no_clients: 'Sin clientes', edit: 'Editar',
    upload_icon: 'Subir imagen', remove_icon: 'Quitar imagen',
    expiry_note: (d) => `Las imágenes de este encargo se guardan en la Biblioteca hasta el ${d}. Después se eliminan, pero siempre me las puedes volver a pedir.`,
  },
  en: {
    pending: 'Pending', in_progress: 'In progress', review: 'In review', delivered: 'Delivered',
    requested: 'Request', rejected: 'Rejected',
    active: 'Active', paused: 'Paused', done: 'Done',
    board: 'Orders', clients: 'Clients', all: 'All', projects: 'Projects', all_projects: 'All projects',
    add_client: '+ Add client', add_project: '+ New project', new_order: '+ New order', ask: '+ Request order',
    search: 'Search orders…', group: 'Group', g_none: 'No grouping', g_client: 'Client', g_project: 'Project',
    s_open: 'Open', s_late: 'Overdue', s_review: 'In review', s_req: 'Requests', s_done: 'Delivered',
    empty: 'Nothing here', no_projects: 'No projects yet.', late: 'Overdue', no_due: 'No date',
    title: 'Title', type: 'Order type', no_type: 'No type', new_type: '+ Create a new tag…', type_name: 'Tag name',
    add: 'Add', brief: 'Brief', brief_ph: 'What you need, sizes, copy, colours, ideas…', project: 'Project', client: 'Client',
    due: 'Due date', due_time: 'Time', need_due: 'Add the delivery date.', status: 'Status', refs: 'Reference images', add_refs: 'Add references',
    work: 'Work images', add_work: 'Attach images', no_files: 'None yet.', remove: 'Remove',
    save: 'Save changes', create: 'Create order', send: 'Send request', cancel: 'Cancel', close: 'Close',
    accept: 'Accept request', reject: 'Reject', confirm_reject: 'Reject this request?',
    approve: 'Approve delivery', changes: 'Ask for changes', open_chat: 'Open the project chat', del: 'Delete order',
    confirm_del: 'Delete this order and its images?',
    req_note: 'Pau will review the request and accept it or write to you.', rej_note: 'This request was rejected.',
    review_note: 'Pau has sent this order for review. Do you approve it?',
    name: 'Name', email: 'Email', company: 'Company', desc: 'Description',
    saved: 'Saved.', sent: 'Request sent. Pau will see it on the board.', err: 'Could not save: ',
    too_big: 'Over 50 MB:', need_project: 'You need a project first.', created_by_you: 'Created by you',
    order_sent: 'Order created. It is now in Pending.', edit_project: 'Edit project', icon: 'Icon', color: 'Colour',
    clients_of: 'Project clients', clients_optional: 'optional', del_project: 'Delete project',
    confirm_del_project: (n) => `Delete the project “${n}”? All its orders, chat and images will be deleted too. This cannot be undone.`,
    project_deleted: 'Project deleted.',
    new_order_notif: 'New order', chat: 'Chat', no_clients: 'No clients', edit: 'Edit',
    upload_icon: 'Upload image', remove_icon: 'Remove image',
    expiry_note: (d) => `This order’s images are kept in the Library until ${d}. After that they are deleted, but you can always ask me for them again.`,
  },
};
// L'idioma el decideix /lang.js (SiteLang): ca, es o en.
let lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => L[lang][k] ?? k;

// ---------- Utilidades (exportadas para las pruebas) ----------
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const today = () => new Date().toISOString().slice(0, 10);
export const isOpen = (o) => !['delivered', 'rejected'].includes(o.status);
export const isLate = (o, now = today()) => !!o.due_date && isOpen(o) && o.status !== 'requested' && o.due_date < now;
// Las solicitudes y las rechazadas se ven en "Pendiente", con su aviso.
export const columnOf = (o) => (COLS.includes(o.status) ? o.status : 'pending');
// Orden dentro de una columna: solicitudes arriba, rechazadas abajo; luego por fecha de entrega (sin fecha al final).
export function sortColumn(list, col) {
  const rank = (o) => (o.status === 'requested' ? 0 : o.status === 'rejected' ? 2 : 1);
  return [...list].sort(col === 'delivered'
    ? (a, b) => String(b.delivered_at || '').localeCompare(String(a.delivered_at || ''))
    : (a, b) => rank(a) - rank(b) || (a.due_date || '9999').localeCompare(b.due_date || '9999') || (a.due_time || '99').localeCompare(b.due_time || '99')
      || String(a.created_at || '').localeCompare(String(b.created_at || '')));
}
// Hora 'HH:MM:SS' de Postgres → 'HH:MM'.
export const hhmm = (s) => String(s || '').slice(0, 5);
const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d)
  .toLocaleDateString(SiteLang.locale(lang), { day: 'numeric', month: 'short' }) : '');
const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const opts = (list, sel) => list.map(([v, txt]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(txt)}</option>`).join('');
const cleanName = (n) => String(n || 'archivo').normalize('NFKD').replace(/[^\w.-]+/g, '-').slice(-80);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
const TYPE_COLORS = ['#8FA2FF', '#F2CF5B', '#6FD39A', '#FF9F7B', '#D49BFF', '#7BD8FF', '#FF7BB0'];
const typeColor = (id) => TYPE_COLORS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % TYPE_COLORS.length];

// ---------- Estado ----------
const S = {
  root: null, admin: false, uid: null,
  clients: [], projects: [], links: [], orders: [], types: [], files: [], urls: new Map(),
  client: '', project: '', query: '', group: '', drag: null, msg: null, modal: null, expanded: new Set(),
};
const byId = (list, id) => list.find((x) => x.id === id);
const projOf = (o) => byId(S.projects, o.project_id) || {};
// Clientes de un proyecto (puede haber varios). clientOf devuelve un "cliente" con los nombres juntos.
const clientsOf = (p) => S.links.filter((l) => l.project_id === p.id).map((l) => byId(S.clients, l.client_id)).filter(Boolean);
const clientOf = (p) => ({ name: clientsOf(p).map((c) => c.name).join(', ') });
const hasClient = (p, id) => S.links.some((l) => l.project_id === p.id && l.client_id === id);
export const PROJECT_COLORS = ['#1231C2', '#8FA2FF', '#E5484D', '#FF9F43', '#F2CF5B', '#2FBF71', '#14B8A6', '#D49BFF', '#FF7BB0', '#9E9E9E'];
const pStyle = (p) => (p && p.color ? ` style="--pc:${esc(p.color)}"` : '');
// Icona d'un projecte: imatge (icon_path, URL signada) o, si no en té, les inicials sobre el seu color.
const iconUrl = (p) => (p && p.icon_path ? S.urls.get(p.icon_path) : '') || '';
const pIcon = (p, cls = 'pj-picon', url = iconUrl(p)) => `<span class="${cls}${url ? ' img' : ''}"${pStyle(p)}>${url
  ? `<img src="${esc(url)}" alt="">` : esc(initials(p.title))}</span>`;
// Les imatges d'un encàrrec entregat es guarden 30 dies (supabase/migrations/20261210040000_biblioteca.sql).
export const KEEP_DAYS = 30;
export const expiryOf = (o) => new Date(new Date(o.delivered_at).getTime() + KEEP_DAYS * 864e5).toISOString();
const typeOf = (o) => byId(S.types, o.type_id);
const filesOf = (o, kind) => S.files.filter((f) => f.order_id === o.id && (!kind || f.kind === kind));

async function q(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

function toast(text, bad = false) {
  S.msg = { text, bad };
  const el = S.root?.querySelector('.pj-toast');
  if (el) { el.textContent = text; el.className = 'pj-toast' + (bad ? ' bad' : ''); el.hidden = false; }
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { S.msg = null; const e = S.root?.querySelector('.pj-toast'); if (e) e.hidden = true; }, 4000);
}
const fail = (e) => { console.error(e); toast(t('err') + (e.message || e), true); };

// ---------- Carga ----------
async function load() {
  const [clients, projects, links, orders, types, files] = await Promise.all([
    q(sb.from('clients').select('id,name,email,company,user_id').order('name')),
    q(sb.from('projects').select('id,client_id,title,description,status,icon,icon_path,color,created_at').order('created_at', { ascending: false })),
    q(sb.from('project_clients').select('project_id,client_id')),
    q(sb.from('orders').select('*')),
    q(sb.from('order_types').select('id,name,created_by').order('name')),
    q(sb.from('order_files').select('id,order_id,path,name,kind,uploaded_by,created_at').order('created_at')),
  ]);
  Object.assign(S, { clients, projects, links, orders, types, files });
  await signUrls([...files.map((f) => f.path), ...projects.map((p) => p.icon_path).filter(Boolean)]);
  draw();
  if (S.modal) drawModal();
}
let reloadTimer;
const reload = () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => load().catch(fail), 250); };

async function signUrls(paths) {
  const missing = [...new Set(paths)].filter((p) => !S.urls.has(p));
  if (!missing.length) return;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(missing, 3600);
  if (error) { console.error(error); return; }
  for (const d of data || []) if (d.signedUrl) S.urls.set(d.path, d.signedUrl);
}

// ---------- Tablero ----------
function visibleOrders() {
  const qy = S.query.trim().toLowerCase();
  return S.orders.filter((o) => {
    const p = projOf(o);
    if (S.client && !hasClient(p, S.client)) return false;
    if (S.project && o.project_id !== S.project) return false;
    if (!qy) return true;
    return [o.title, o.description, p.title, clientOf(p).name, typeOf(o)?.name].some((x) => String(x || '').toLowerCase().includes(qy));
  });
}

// Barra lateral: los proyectos, cada uno con un desplegable con su estado, progreso y acciones.
// Los clientes se asignan desde la ventana de cada proyecto.
function projectPanel(p) {
  const mine = S.orders.filter((o) => o.project_id === p.id && o.status !== 'rejected' && o.status !== 'requested');
  const done = mine.filter((o) => o.status === 'delivered').length;
  const pct = mine.length ? Math.round((done / mine.length) * 100) : 0;
  return `<div class="pj-sproj-body" id="pj-sp-${esc(p.id)}">
    ${S.admin
      ? `<select class="pj-pill pj-${esc(p.status)}" data-pstatus="${esc(p.id)}" aria-label="${t('status')}">${opts(['active', 'paused', 'done'].map((x) => [x, t(x)]), p.status)}</select>`
      : `<span class="pj-pill pj-${esc(p.status)}">${t(p.status)}</span>`}
    <div class="pj-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <span class="pj-sub">${done}/${mine.length} ${t('delivered').toLowerCase()}</span>
    <div class="pj-sproj-acts">
      <button type="button" class="pj-btn sm" data-chat="${esc(p.id)}">💬 ${t('chat')}</button>
      ${S.admin ? `<button type="button" class="pj-btn sm" data-edit-project="${esc(p.id)}">✎ ${t('edit')}</button>` : ''}
    </div>
  </div>`;
}

function sidebar() {
  const open = (p) => S.orders.filter((o) => o.project_id === p.id && isOpen(o)).length;
  const late = (p) => S.orders.filter((o) => o.project_id === p.id && isLate(o)).length;
  return `<aside class="pj-aside">
    <p class="label">${t('projects')}</p>
    <button type="button" class="pj-side${!S.project ? ' on' : ''}" data-project=""><span class="pj-grow">${t('all_projects')}</span>
      <span class="pj-n">${S.orders.filter(isOpen).length}</span></button>
    ${S.projects.map((p) => {
      const exp = S.expanded.has(p.id);
      return `<div class="pj-sproj${S.project === p.id ? ' on' : ''}${exp ? ' open' : ''}"${pStyle(p)}>
        <div class="pj-sproj-row">
          <button type="button" class="pj-side${S.project === p.id ? ' on' : ''}" data-project="${esc(p.id)}">
            ${pIcon(p, 'pj-picon sm')}<span class="pj-grow">${esc(p.title)}</span>
            ${late(p) ? `<span class="pj-n late" title="${t('s_late')}">${late(p)}</span>` : ''}<span class="pj-n">${open(p)}</span></button>
          <button type="button" class="pj-chev" data-toggle-proj="${esc(p.id)}" aria-expanded="${exp}" aria-controls="pj-sp-${esc(p.id)}" aria-label="${esc(p.title)}">▾</button>
        </div>
        ${exp ? projectPanel(p) : ''}
      </div>`;
    }).join('') || `<p class="muted pj-empty">${t('no_projects')}</p>`}
    ${S.admin ? `<button type="button" class="pj-dashed" data-act="new-project">${t('add_project')}</button>` : ''}
  </aside>`;
}

function stats(list) {
  const items = [
    ['s_open', list.filter((o) => isOpen(o)).length],
    ['s_late', list.filter((o) => isLate(o)).length, 'late'],
    ['s_review', list.filter((o) => o.status === 'review').length, 'hot'],
    ['s_done', list.filter((o) => o.status === 'delivered').length],
  ];
  return `<div class="pj-stats">${items.map(([k, n, cls]) => `<div class="pj-stat${n && cls ? ' ' + cls : ''}"><b>${n}</b><span class="label">${t(k)}</span></div>`).join('')}</div>`;
}

// Vista prèvia de les imatges del treball dins la targeta: l'última en gran i, si n'hi ha més, miniatures.
function workPreview(o) {
  const imgs = filesOf(o, 'work').filter((f) => S.urls.get(f.path)).reverse();
  if (!imgs.length) return '';
  const [main, ...rest] = imgs;
  return `<div class="pj-work">
    <img class="pj-work-main" src="${esc(S.urls.get(main.path))}" alt="${esc(main.name)}" loading="lazy" draggable="false">
    ${rest.length ? `<div class="pj-work-more">${rest.slice(0, 3).map((f) => `<img src="${esc(S.urls.get(f.path))}" alt="${esc(f.name)}" loading="lazy" draggable="false">`).join('')}
      ${rest.length > 3 ? `<span>+${rest.length - 3}</span>` : ''}</div>` : ''}
  </div>`;
}

function card(o) {
  const p = projOf(o);
  const ty = typeOf(o);
  const nFiles = filesOf(o).length;
  const flag = o.status === 'requested' ? `<span class="pj-flag req">${t('requested')}</span>`
    : o.status === 'rejected' ? `<span class="pj-flag off">${t('rejected')}</span>` : '';
  const due = o.status === 'delivered'
    ? `<span class="pj-due is-done">✓ ${fmtDate(o.delivered_at)}</span>`
    : o.due_date ? `<span class="pj-due${isLate(o) ? ' is-late' : ''}">${isLate(o) ? t('late') + ' · ' : ''}${fmtDate(o.due_date)}${o.due_time ? ' · ' + hhmm(o.due_time) : ''}</span>`
      : `<span class="pj-due muted">${t('no_due')}</span>`;
  const cls = ['pj-card', isLate(o) && 'late', o.status === 'delivered' && 'done', o.status === 'rejected' && 'off'].filter(Boolean).join(' ');
  return `<article class="${cls}" data-id="${esc(o.id)}" tabindex="0" role="button"${S.admin ? ' draggable="true"' : ''}${pStyle(p)}>
    ${p.title ? `<span class="pj-card-proj">${pIcon(p, 'pj-picon xs')}<span>${esc(p.title)}</span></span>` : ''}
    <div class="pj-row">${ty ? `<span class="pj-type" style="--c:${typeColor(ty.id)}">${esc(ty.name)}</span>` : '<span></span>'}${flag}</div>
    <b class="pj-card-title">${esc(o.title)}</b>
    ${workPreview(o)}
    <div class="pj-row">${due}<span class="pj-meta">${nFiles ? `<span class="pj-att" title="${nFiles}">▣ ${nFiles}</span>` : ''}</span></div>
  </article>`;
}

function column(col, list) {
  const items = sortColumn(list.filter((o) => columnOf(o) === col), col);
  const key = (o) => (S.group === 'project' ? projOf(o).title : '') || '—';
  let body = '';
  if (S.group) {
    const lanes = new Map();
    for (const o of items) { const k = key(o); if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push(o); }
    body = [...lanes.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([k, os]) => `<p class="pj-lane">${esc(k)}</p>${os.map(card).join('')}`).join('');
  } else body = items.map(card).join('');
  return `<section class="pj-col" data-col="${col}" aria-label="${t(col)}">
    <h3 class="label"><span>${t(col)}</span><span class="muted">${items.filter((o) => o.status !== 'rejected').length}</span></h3>
    ${body || `<p class="muted pj-empty">${t('empty')}</p>`}
  </section>`;
}

function draw() {
  if (!S.board) return; // a /clients/perfil.html només hi ha la finestra de projecte, sense tauler
  const list = visibleOrders();
  const focus = document.activeElement?.classList?.contains('pj-search') ? document.activeElement.selectionStart : null;
  S.root.innerHTML = `<div class="pj-layout">
    ${sidebar()}
    <div class="pj-main">
      <div class="pj-head">
        <h2 class="display">${t('board')}</h2>
        <div class="pj-tools">
          <input class="pj-search" type="search" placeholder="${t('search')}" aria-label="${t('search')}" value="${esc(S.query)}">
          <button type="button" class="btn primary pj-cta" data-act="new-order">${t(S.admin ? 'new_order' : 'ask')}</button>
        </div>
      </div>
      <p class="pj-toast${S.msg?.bad ? ' bad' : ''}" role="status" ${S.msg ? '' : 'hidden'}>${esc(S.msg?.text || '')}</p>
      ${stats(list)}
      <div class="pj-cols">${COLS.map((c) => column(c, list)).join('')}</div>
    </div>
  </div>`;
  if (focus != null) { const s = S.root.querySelector('.pj-search'); s.focus(); s.setSelectionRange(focus, focus); }
}

// ---------- Acciones ----------
async function patchOrder(id, patch) {
  const row = await q(sb.from('orders').update(patch).eq('id', id).select().single());
  S.orders = S.orders.map((o) => (o.id === id ? row : o));
  document.dispatchEvent(new CustomEvent('orders:changed', { detail: { from: 'tablero' } }));
  return row;
}

async function uploadFiles(order, files, kind) {
  const big = files.filter((f) => f.size > MAX_FILE);
  if (big.length) toast(`${t('too_big')} ${big.map((f) => f.name).join(', ')}`, true);
  const rows = [];
  for (const f of files.filter((x) => x.size <= MAX_FILE)) {
    const path = `${order.project_id}/orders/${order.id}/${uid()}-${cleanName(f.name)}`;
    const up = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type || undefined });
    if (up.error) throw up.error;
    rows.push(await q(sb.from('order_files').insert({ order_id: order.id, path, name: f.name, kind }).select().single()));
  }
  S.files = [...S.files, ...rows];
  await signUrls(rows.map((r) => r.path));
  return rows;
}

async function removeFile(id) {
  const f = byId(S.files, id);
  if (!f) return;
  await q(sb.from('order_files').delete().eq('id', id));
  S.files = S.files.filter((x) => x.id !== id);
  const rm = await sb.storage.from(BUCKET).remove([f.path]);
  if (rm.error) console.warn(rm.error);
}

async function createType(name) {
  name = name.trim().slice(0, 40);
  if (!name) return null;
  const existing = S.types.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  const row = await q(sb.from('order_types').insert({ name }).select().single());
  S.types = [...S.types, row].sort((a, b) => a.name.localeCompare(b.name));
  return row;
}

function openChat(projectId) {
  const p = byId(S.projects, projectId);
  if (!p) return;
  document.dispatchEvent(new CustomEvent('projecte:obert', { detail: { projectId: p.id, title: p.title } }));
}

// ---------- Ventana (dialog) ----------
let dlg;
function dialog() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.className = 'pj-modal';
  document.body.append(dlg);
  dlg.addEventListener('close', () => { for (const u of S.modal?.previews || []) URL.revokeObjectURL(u.url); S.modal = null; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); else onModalClick(e).catch(fail); });
  dlg.addEventListener('change', (e) => onModalChange(e).catch(fail));
  dlg.addEventListener('input', (e) => { if (S.modal?.mode === 'project' && ['title', 'color'].includes(e.target.name)) paintProjectPreview(); });
  dlg.addEventListener('submit', (e) => { e.preventDefault(); onModalSubmit(e).catch(fail); });
  return dlg;
}

function openModal(m) {
  S.modal = { previews: [], ...m };
  drawModal();
  if (!dialog().open) dlg.showModal();
}

const typeSelect = (sel) => `<select name="type_id" data-type-select>
  <option value="">${t('no_type')}</option>${opts(S.types.map((x) => [x.id, x.name]), sel || '')}
  <option value="__new">${t('new_type')}</option></select>
  <span class="pj-newtype" hidden><input name="new_type" maxlength="40" placeholder="${t('type_name')}" aria-label="${t('type_name')}">
  <button type="button" class="pj-btn" data-act="add-type">${t('add')}</button></span>`;

const thumbs = (files, canRemove) => (files.length
  ? `<div class="pj-thumbs">${files.map((f) => `<figure>
      <a href="${esc(f.url || S.urls.get(f.path) || '#')}" target="_blank" rel="noopener"><img src="${esc(f.url || S.urls.get(f.path) || '')}" alt="${esc(f.name)}" loading="lazy"></a>
      <figcaption>${esc(f.name)}</figcaption>
      ${canRemove(f) ? `<button type="button" class="pj-rm" data-rm="${esc(f.id)}" aria-label="${t('remove')} ${esc(f.name)}">×</button>` : ''}
    </figure>`).join('')}</div>`
  : `<p class="muted pj-empty">${t('no_files')}</p>`);

const fileInput = (kind, label) => `<label class="pj-file pj-btn">${label}
  <input type="file" accept="image/*" multiple data-upload="${kind}" hidden></label>`;

function drawModal() {
  const m = S.modal;
  const d = dialog();
  let head = '', body = '', foot = '';
  if (m.mode === 'new') {
    const projects = S.projects.filter((p) => !S.client || hasClient(p, S.client));
    const sel = m.project_id || S.project || projects[0]?.id;
    head = t(S.admin ? 'new_order' : 'ask').replace('+ ', '');
    body = projects.length ? `
      <label>${t('project')}<select name="project_id" required>${opts(projects.map((p) => [p.id, p.title]), sel)}</select></label>
      <label>${t('type')}${typeSelect(m.type_id)}</label>
      <label>${t('title')}<input name="title" required maxlength="120" value="${esc(m.title || '')}"></label>
      <label>${t('brief')}<textarea name="description" rows="5" placeholder="${t('brief_ph')}">${esc(m.description || '')}</textarea></label>
      <div class="pj-admin-fields"><label>${t('due')}<input type="date" name="due_date"${S.admin ? '' : ` min="${today()}" required`} value="${esc(m.due_date || '')}"></label>
        <label>${t('due_time')}<input type="time" name="due_time" value="${esc(hhmm(m.due_time))}"></label></div>
      ${S.admin ? `<label>${t('status')}<select name="status">${opts(COLS.map((c) => [c, t(c)]), 'pending')}</select></label>` : ''}
      <div class="pj-imgs"><p class="label">${t('refs')}</p>${thumbs(m.previews, () => true)}${fileInput('reference', t('add_refs'))}</div>`
      : `<p class="muted">${t('need_project')}</p>`;
    foot = `<button type="button" class="pj-btn" data-act="close">${t('cancel')}</button>
      ${projects.length ? `<button class="btn primary">${t(S.admin ? 'create' : 'send')}</button>` : ''}`;
  } else if (m.mode === 'view') {
    const o = byId(S.orders, m.id);
    if (!o) { d.close(); return; }
    const p = projOf(o);
    const editable = S.admin || isOpen(o);
    const refs = filesOf(o, 'reference');
    const work = filesOf(o, 'work');
    head = esc(p.title || '');
    const note = o.status === 'requested' ? (S.admin ? '' : t('req_note'))
      : o.status === 'rejected' ? t('rej_note')
        : o.status === 'review' && !S.admin ? t('review_note')
          : o.status === 'delivered' && o.delivered_at && filesOf(o, 'work').length ? t('expiry_note')(fmtDate(expiryOf(o))) : '';
    body = `
      ${note ? `<p class="pj-modal-msg">${note}</p>` : ''}
      <label>${t('title')}<input name="title" required maxlength="120" value="${esc(o.title)}"${editable ? '' : ' readonly'}></label>
      <label>${t('type')}${editable ? typeSelect(o.type_id) : `<input readonly value="${esc(typeOf(o)?.name || t('no_type'))}">`}</label>
      <label>${t('brief')}<textarea name="description" rows="6" placeholder="${t('brief_ph')}"${editable ? '' : ' readonly'}>${esc(o.description || '')}</textarea></label>
      ${S.admin ? `<div class="pj-admin-fields"><label>${t('due')}<input type="date" name="due_date" value="${esc(o.due_date || '')}"></label>
        <label>${t('due_time')}<input type="time" name="due_time" value="${esc(hhmm(o.due_time))}"></label></div>
        <div class="pj-admin-fields"><label>${t('status')}<select name="status">${opts([...(o.status === 'requested' ? ['requested'] : []), ...COLS, ...(o.status === 'rejected' ? ['rejected'] : [])].map((c) => [c, t(c)]), o.status)}</select></label></div>`
        : `<p class="pj-sub">${t('status')}: <b>${t(o.status)}</b>${o.due_date ? ` · ${t('due')}: <b>${fmtDate(o.due_date)}${o.due_time ? ' · ' + hhmm(o.due_time) : ''}</b>` : ''}</p>`}
      ${editable ? `<div class="pj-row pj-save"><span></span><button class="btn primary">${t('save')}</button></div>` : ''}
      <div class="pj-imgs"><p class="label">${t('refs')}</p>
        ${thumbs(refs, (f) => S.admin || f.uploaded_by === S.uid)}
        ${editable ? fileInput('reference', t('add_refs')) : ''}</div>
      <div class="pj-imgs"><p class="label">${t('work')}</p>
        ${thumbs(work, () => S.admin)}
        ${S.admin ? fileInput('work', t('add_work')) : ''}</div>`;
    foot = `<button type="button" class="pj-link" data-act="chat" data-project="${esc(o.project_id)}">${t('open_chat')}</button>
      <span class="pj-grow"></span>
      ${S.admin && o.status === 'requested' ? `<button type="button" class="pj-btn bad" data-act="reject">${t('reject')}</button>
        <button type="button" class="pj-btn ok" data-act="accept">${t('accept')}</button>` : ''}
      ${!S.admin && o.status === 'review' ? `<button type="button" class="pj-btn" data-act="changes">${t('changes')}</button>
        <button type="button" class="pj-btn ok" data-act="approve">${t('approve')}</button>` : ''}
      ${S.admin ? `<button type="button" class="pj-link bad" data-act="delete">${t('del')}</button>` : ''}`;
  } else if (m.mode === 'client') {
    head = t('add_client').replace('+ ', '');
    body = `<label>${t('name')}<input name="name" required></label>
      <label>${t('email')}<input name="email" type="email"></label>
      <label>${t('company')}<input name="company"></label>`;
    foot = `<button type="button" class="pj-btn" data-act="close">${t('cancel')}</button><button class="btn primary">${t('create').split(' ')[0]}</button>`;
  } else if (m.mode === 'project') {
    const p = (m.id && byId(S.projects, m.id)) || {};
    const d = m.draft || {};
    const val = (k) => d[k] ?? p[k] ?? '';
    const color = val('color') || PROJECT_COLORS[0];
    const chosen = d.clients || (m.id ? clientsOf(p).map((c) => c.id) : m.clients || (S.client ? [S.client] : []));
    head = m.id ? t('edit_project') : t('add_project').replace('+ ', '');
    const img = projectImg(m, p);
    body = `<div class="pj-proj-preview"${pStyle({ color })}>${pIcon({ title: val('title') || '?', color }, 'pj-picon lg', img)}<b>${esc(val('title') || '…')}</b></div>
      <label>${t('title')}<input name="title" required maxlength="80" value="${esc(val('title'))}"></label>
      <div class="pj-field"><span>${t('icon')}</span>
        <div class="pj-icons"><label class="pj-file pj-btn">🖼 ${t('upload_icon')}<input type="file" accept="image/*" data-icon-file hidden></label>
          ${img ? `<button type="button" class="pj-link" data-act="icon-clear">${t('remove_icon')}</button>` : ''}</div></div>
      <div class="pj-field"><span>${t('color')}</span>
        <div class="pj-colors">${PROJECT_COLORS.map((c) => `<button type="button" class="pj-color-pick${color.toLowerCase() === c.toLowerCase() ? ' on' : ''}" data-color="${c}" style="--pc:${c}" aria-label="${c}"></button>`).join('')}
          <input type="color" name="color" value="${esc(color)}" aria-label="${t('color')}"></div></div>
      <fieldset class="pj-field pj-clients-pick"><legend>${t('clients_of')} <span class="muted">(${t('clients_optional')})</span></legend>
        ${S.clients.map((c) => `<label class="pj-check"><input type="checkbox" name="clients" value="${esc(c.id)}"${chosen.includes(c.id) ? ' checked' : ''}> ${esc(c.name)}</label>`).join('') || `<p class="muted">${t('no_clients')}</p>`}
      </fieldset>
      <label>${t('desc')}<textarea name="description" rows="3">${esc(val('description'))}</textarea></label>
      ${m.id ? `<label>${t('status')}<select name="status">${opts(['active', 'paused', 'done'].map((s) => [s, t(s)]), val('status') || 'active')}</select></label>` : ''}`;
    foot = `${m.id ? `<button type="button" class="pj-link bad" data-act="delete-project">${t('del_project')}</button><span class="pj-grow"></span>` : ''}<button type="button" class="pj-btn" data-act="close">${t('cancel')}</button><button class="btn primary">${m.id ? t('save') : t('create').split(' ')[0]}</button>`;
  }
  d.innerHTML = `<form class="pj-dlg" method="dialog" novalidate>
    <header><p class="label">${head}</p>
      ${m.mode === 'view' ? `<span class="pj-key">#${esc(m.id.slice(0, 6))}</span>` : ''}
      <button type="button" class="pj-x" data-act="close" aria-label="${t('close')}">×</button></header>
    <div class="pj-body">${body}</div>
    <footer>${foot}</footer>
  </form>`;
  if (m.mode === 'view') restoreDraft();
}

function formValues(form) {
  const d = {};
  for (const [k, v] of new FormData(form)) if (typeof v === 'string') d[k] = v.trim();
  return d;
}

async function onModalClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const m = S.modal;
  const act = b.dataset.act;
  if (act === 'close') return dlg.close();
  if (b.dataset.color) return pickProjectLook(b);
  if (act === 'icon-clear') { keepProjectDraft(); clearImg(m); return drawModal(); }
  if (b.dataset.rm) {
    if (m.mode === 'new') {
      const pv = m.previews.find((x) => x.id === b.dataset.rm);
      if (pv) URL.revokeObjectURL(pv.url);
      m.previews = m.previews.filter((x) => x.id !== b.dataset.rm);
      return keepDraft(), drawModal();
    }
    keepDraft();
    await removeFile(b.dataset.rm);
    return drawModal(), draw();
  }
  if (act === 'add-type') {
    const input = dlg.querySelector('[name=new_type]');
    const row = await createType(input.value);
    if (!row) return input.focus();
    keepDraft();
    m.type_id = row.id;
    if (m.mode === 'view') m.draft = { ...(m.draft || {}), type_id: row.id };
    drawModal();
    return;
  }
  if (act === 'chat') { dlg.close(); return openChat(b.dataset.project); }
  if (act === 'delete-project' && m.mode === 'project' && m.id) {
    const p = byId(S.projects, m.id);
    b.disabled = true;
    try { if (await deleteProject(p)) dlg.close(); } finally { b.disabled = false; }
    return;
  }
  const o = m.mode === 'view' && byId(S.orders, m.id);
  if (!o || !['accept', 'reject', 'approve', 'changes', 'delete'].includes(act)) return;
  b.disabled = true;
  try {
    if (act === 'accept') await patchOrder(o.id, { status: 'pending' });
    if (act === 'reject') { if (!confirm(t('confirm_reject'))) return; await patchOrder(o.id, { status: 'rejected' }); }
    if (act === 'approve' || act === 'changes') {
      const row = await q(sb.rpc('review_order', { order_id: o.id, approve: act === 'approve' }));
      S.orders = S.orders.map((x) => (x.id === o.id ? row : x));
    }
    if (act === 'delete') {
      if (!confirm(t('confirm_del'))) return;
      const paths = filesOf(o).map((f) => f.path);
      await q(sb.from('orders').delete().eq('id', o.id));
      if (paths.length) await sb.storage.from(BUCKET).remove(paths);
      S.orders = S.orders.filter((x) => x.id !== o.id);
      S.files = S.files.filter((f) => f.order_id !== o.id);
      dlg.close();
      return draw();
    }
    draw();
    drawModal();
  } finally { b.disabled = false; }
}

// Guarda lo escrito en la ventana antes de repintarla (al añadir una etiqueta o una imagen).
// Ventana de proyecto: la imagen y el color se ven al momento en la vista previa.
function pickProjectLook(b) {
  const form = dlg.querySelector('form');
  if (b.dataset.color) form.elements.color.value = b.dataset.color;
  paintProjectPreview();
}
// Imatge de la icona a la ventana: la nova triada, o l'actual si no s'ha tret.
function projectImg(m, p) {
  if (m.img) return m.img.url;
  if (m.imgRemove) return '';
  return iconUrl(p);
}

function paintProjectPreview() {
  const form = dlg.querySelector('form');
  const prev = form.querySelector('.pj-proj-preview');
  if (!prev) return;
  const color = form.elements.color.value;
  const title = form.elements.title.value.trim();
  prev.style.setProperty('--pc', color);
  const ic = prev.querySelector('.pj-picon');
  ic.style.setProperty('--pc', color);
  const img = projectImg(S.modal, byId(S.projects, S.modal.id) || {});
  ic.classList.toggle('img', !!img);
  if (img) { const el = document.createElement('img'); el.src = img; el.alt = ''; ic.replaceChildren(el); }
  else ic.textContent = initials(title || '?');
  prev.querySelector('b').textContent = title || '…';
  form.querySelectorAll('.pj-color-pick').forEach((x) => x.classList.toggle('on', x.dataset.color.toLowerCase() === color.toLowerCase()));
}

async function saveProject(form, m) {
  const v = formValues(form);
  const chosen = new FormData(form).getAll('clients').map(String);
  // Els clients són opcionals: un projecte pot existir sense cap client assignat.
  const row = { title: v.title, description: v.description || null, icon: null, color: v.color || null };
  let p;
  if (m.id) {
    // (la imatge es desa després, quan ja sabem l'id del projecte)
    if (v.status) row.status = v.status;
    // Client principal = primer client triat (o cap), perquè no quedi un client antic desat.
    row.client_id = chosen[0] || null;
    p = await q(sb.from('projects').update(row).eq('id', m.id).select().single());
    S.projects = S.projects.map((x) => (x.id === m.id ? p : x));
  } else {
    // client_id = primer client: el trigger el posa també a project_clients.
    p = await q(sb.from('projects').insert({ ...row, client_id: chosen[0] || null }).select().single());
    S.projects = [p, ...S.projects];
    S.project = p.id;
  }
  // Icona amb imatge: es puja a <project_id>/icon/ i es treu l'anterior.
  const oldPath = p.icon_path;
  if (m.img || (m.imgRemove && oldPath)) {
    let icon_path = null;
    if (m.img) {
      icon_path = `${p.id}/icon/${uid()}-${cleanName(m.img.file.name)}`;
      const up = await sb.storage.from(BUCKET).upload(icon_path, m.img.file, { contentType: m.img.file.type || undefined });
      if (up.error) throw up.error;
    }
    p = await q(sb.from('projects').update({ icon_path }).eq('id', p.id).select().single());
    S.projects = S.projects.map((x) => (x.id === p.id ? p : x));
    if (oldPath && oldPath !== icon_path) sb.storage.from(BUCKET).remove([oldPath]).then(({ error }) => error && console.warn(error));
    if (icon_path) await signUrls([icon_path]);
  }
  const before = S.links.filter((l) => l.project_id === p.id).map((l) => l.client_id);
  const add = chosen.filter((id) => !before.includes(id));
  const del = before.filter((id) => !chosen.includes(id));
  if (add.length) await q(sb.from('project_clients').upsert(add.map((client_id) => ({ project_id: p.id, client_id })), { onConflict: 'project_id,client_id', ignoreDuplicates: true }));
  for (const id of del) await q(sb.from('project_clients').delete().eq('project_id', p.id).eq('client_id', id));
  S.links = [...S.links.filter((l) => l.project_id !== p.id), ...chosen.map((client_id) => ({ project_id: p.id, client_id }))];
  document.dispatchEvent(new CustomEvent('projects:changed'));
  return true;
}

// Esborra un projecte: la base de dades esborra en cascada els encàrrecs, el xat i els enllaços amb clients;
// aquí es treuen també els fitxers del bucket (tots van a <project_id>/...).
async function listFiles(prefix) {
  const out = [];
  const { data, error } = await sb.storage.from(BUCKET).list(prefix, { limit: 1000 });
  if (error) { console.warn(error); return out; }
  for (const it of data || []) {
    const path = `${prefix}/${it.name}`;
    if (it.id) out.push(path); else out.push(...(await listFiles(path)));
  }
  return out;
}
export async function deleteProject(p) {
  if (!p || !confirm(t('confirm_del_project')(p.title))) return false;
  const paths = await listFiles(p.id).catch((e) => (console.warn(e), []));
  await q(sb.from('projects').delete().eq('id', p.id));
  if (paths.length) for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sb.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) console.warn(error);
  }
  S.projects = S.projects.filter((x) => x.id !== p.id);
  S.links = S.links.filter((l) => l.project_id !== p.id);
  S.orders = S.orders.filter((o) => o.project_id !== p.id);
  if (S.project === p.id) S.project = '';
  S.expanded.delete(p.id);
  toast(t('project_deleted'));
  draw();
  document.dispatchEvent(new CustomEvent('projects:changed', { detail: { deleted: p.id } }));
  return true;
}

// Finestra de projecte fora del tauler (perfil de l'admin). root: on es mostren els avisos (.pj-toast).
// Opcions: { id } per editar-ne un, { clients: [id] } per crear-ne un amb aquests clients ja marcats.
async function loadLite(root) {
  const [clients, projects, links] = await Promise.all([
    q(sb.from('clients').select('id,name,email,company,user_id').order('name')),
    q(sb.from('projects').select('id,client_id,title,description,status,icon,icon_path,color,created_at').order('created_at', { ascending: false })),
    q(sb.from('project_clients').select('project_id,client_id')),
  ]);
  Object.assign(S, { clients, projects, links, admin: true });
  if (root) S.root = root;
  await signUrls(projects.map((p) => p.icon_path).filter(Boolean));
}
function ensureCss() {
  if (!document.querySelector('link[href="/clients/projectes.css"]')) {
    document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/clients/projectes.css">');
  }
}
export async function openProjectWindow(opts = {}, root = null) {
  ensureCss();
  if (!S.board) await loadLite(root);
  openModal({ mode: 'project', ...opts });
}
export async function deleteProjectById(id, root = null) {
  if (!S.board) await loadLite(root);
  return deleteProject(byId(S.projects, id));
}

function clearImg(m) {
  if (m.img) URL.revokeObjectURL(m.img.url);
  m.img = null;
  m.imgRemove = true;
}
function keepProjectDraft() {
  const form = dlg.querySelector('form');
  const v = formValues(form);
  S.modal.draft = { ...v, clients: new FormData(form).getAll('clients').map(String) };
}

function keepDraft() {
  const form = dlg.querySelector('form');
  if (!form) return;
  const v = formValues(form);
  if (S.modal.mode === 'new') Object.assign(S.modal, { project_id: v.project_id, title: v.title, description: v.description, due_date: v.due_date, due_time: v.due_time, type_id: v.type_id === '__new' ? '' : v.type_id });
  if (S.modal.mode === 'view') S.modal.draft = v;
}

async function onModalChange(e) {
  const el = e.target;
  if (S.modal?.mode === 'project') {
    if ('iconFile' in el.dataset && el.files[0]) {
      const f = el.files[0];
      if (f.size > 5 * 1024 * 1024) return toast(`${t('too_big').replace('50', '5')} ${f.name}`, true);
      keepProjectDraft();
      if (S.modal.img) URL.revokeObjectURL(S.modal.img.url);
      S.modal.img = { file: f, url: URL.createObjectURL(f) };
      S.modal.imgRemove = false;
      return drawModal();
    }
    return paintProjectPreview();
  }
  if (el.matches('[data-type-select]')) {
    const box = el.parentElement.querySelector('.pj-newtype');
    box.hidden = el.value !== '__new';
    if (!box.hidden) box.querySelector('input').focus();
    return;
  }
  if (el.dataset.upload) {
    const files = [...el.files];
    el.value = '';
    if (!files.length) return;
    keepDraft();
    if (S.modal.mode === 'new') {
      S.modal.previews.push(...files.map((f) => ({ id: uid(), name: f.name, file: f, url: URL.createObjectURL(f) })));
      return drawModal();
    }
    const o = byId(S.orders, S.modal.id);
    el.closest('label').classList.add('busy');
    await uploadFiles(o, files, el.dataset.upload);
    drawModal();
    draw();
  }
}

function restoreDraft() {
  const v = S.modal?.draft;
  if (!v) return;
  for (const [k, val] of Object.entries(v)) {
    const f = dlg.querySelector(`[name="${k}"]`);
    if (f && k !== 'new_type') f.value = val;
  }
}

async function onModalSubmit(e) {
  const form = e.target;
  const m = S.modal;
  const v = formValues(form);
  if (v.type_id === '__new') v.type_id = v.new_type ? (await createType(v.new_type))?.id || '' : '';
  const btn = form.querySelector('footer .btn.primary, .pj-save .btn');
  if (!form.reportValidity()) return;
  if (btn) btn.disabled = true;
  try {
    if (m.mode === 'new') {
      const row = {
        project_id: v.project_id, title: v.title, description: v.description || null, type_id: v.type_id || null,
        status: S.admin ? (v.status || 'pending') : 'pending',
      };
      // El client ha de posar la data d'entrega en crear-lo; l'hora és opcional (després només les canvia en Pau).
      if (!S.admin && !v.due_date) { toast(t('need_due'), true); return; }
      if (v.due_date) row.due_date = v.due_date;
      if (v.due_time) row.due_time = v.due_time;
      const o = await q(sb.from('orders').insert(row).select().single());
      S.orders = [...S.orders, o];
      if (m.previews.length) await uploadFiles(o, m.previews.map((x) => x.file), 'reference');
      dlg.close();
      toast(S.admin ? t('saved') : t('order_sent'));
      document.dispatchEvent(new CustomEvent('orders:changed', { detail: { from: 'tablero' } }));
    } else if (m.mode === 'view') {
      const patch = { title: v.title, description: v.description || null, type_id: v.type_id || null };
      if (S.admin) { patch.due_date = v.due_date || null; patch.due_time = v.due_time || null; patch.status = v.status; }
      await patchOrder(m.id, patch);
      m.draft = null;
      toast(t('saved'));
      drawModal();
    } else if (m.mode === 'client') {
      const row = { name: v.name, email: v.email ? v.email.toLowerCase() : null, company: v.company || null };
      const c = await q(sb.from('clients').insert(row).select().single());
      S.clients = [...S.clients, c].sort((a, b) => a.name.localeCompare(b.name));
      dlg.close();
    } else if (m.mode === 'project') {
      if (!(await saveProject(form, m))) return;
      dlg.close();
      toast(t('saved'));
    }
    draw();
  } finally { if (btn) btn.disabled = false; }
}

// ---------- Eventos del tablero ----------
function bind(root) {
  root.addEventListener('click', (e) => {
    const el = e.target.closest('button, .pj-card');
    if (!el) return;
    if (el.dataset.chat) return openChat(el.dataset.chat);
    if ('client' in el.dataset) { S.client = el.dataset.client; S.project = ''; return draw(); }
    if ('project' in el.dataset && el.classList.contains('pj-side')) {
      // El nom només filtra el tauler; el desplegable s'obre amb la fletxa.
      S.project = el.dataset.project;
      return draw();
    }
    if ('group' in el.dataset) { S.group = el.dataset.group; return draw(); }
    if (el.dataset.act === 'new-order') return openModal({ mode: 'new' });
    if (el.dataset.act === 'new-client') return openModal({ mode: 'client' });
    if (el.dataset.act === 'new-project') return openModal({ mode: 'project' });
    if (el.dataset.editProject) return openModal({ mode: 'project', id: el.dataset.editProject });
    if (el.dataset.toggleProj) {
      const id = el.dataset.toggleProj;
      if (S.expanded.has(id)) S.expanded.delete(id); else S.expanded.add(id);
      return draw();
    }
    if (el.classList.contains('pj-card')) return openModal({ mode: 'view', id: el.dataset.id });
  });
  root.addEventListener('keydown', (e) => {
    const c = e.target.closest?.('.pj-card');
    if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openModal({ mode: 'view', id: c.dataset.id }); }
  });
  root.addEventListener('input', (e) => {
    if (e.target.classList.contains('pj-search')) { S.query = e.target.value; draw(); }
  });
  root.addEventListener('change', async (e) => {
    const id = e.target.dataset.pstatus;
    if (!id) return;
    try {
      const row = await q(sb.from('projects').update({ status: e.target.value }).eq('id', id).select().single());
      S.projects = S.projects.map((p) => (p.id === id ? row : p));
      draw();
    } catch (err) { fail(err); }
  });
  // Arrastrar (solo admin): soltar en otra columna cambia el estado.
  root.addEventListener('dragstart', (e) => {
    const c = e.target.closest?.('.pj-card');
    if (!c || !S.admin) return;
    S.drag = c.dataset.id;
    e.dataTransfer.setData('text/plain', c.dataset.id);
    e.dataTransfer.effectAllowed = 'move';
    c.classList.add('dragging');
  });
  root.addEventListener('dragend', () => { S.drag = null; root.querySelectorAll('.hot, .dragging').forEach((x) => x.classList.remove('hot', 'dragging')); });
  root.addEventListener('dragover', (e) => {
    const col = e.target.closest('.pj-col');
    if (!col || !S.drag) return;
    e.preventDefault();
    root.querySelectorAll('.pj-col.hot').forEach((x) => x !== col && x.classList.remove('hot'));
    col.classList.add('hot');
  });
  root.addEventListener('drop', async (e) => {
    const col = e.target.closest('.pj-col');
    const o = byId(S.orders, e.dataTransfer.getData('text/plain') || S.drag);
    if (!col || !o) return;
    e.preventDefault();
    col.classList.remove('hot');
    const to = col.dataset.col;
    if (o.status === to) return;
    const before = o.status;
    S.orders = S.orders.map((x) => (x.id === o.id ? { ...x, status: to } : x));
    draw();
    try { await patchOrder(o.id, { status: to }); draw(); } catch (err) {
      S.orders = S.orders.map((x) => (x.id === o.id ? { ...x, status: before } : x));
      draw();
      fail(err);
    }
  });
}

// Els avisos amb so dels encàrrecs nous i dels canvis d'estat els fa el xat de Notificacions (xat.js),
// que en clicar-los envia 'encarrec:obrir'. Si l'encàrrec encara no s'ha carregat, es torna a carregar.
async function openOrderById(id) {
  if (!id) return;
  if (!byId(S.orders, id)) await load();
  if (byId(S.orders, id)) openModal({ mode: 'view', id });
}

// /clients/?nou&data=AAAA-MM-DD&hora=HH:MM (des del calendari setmanal): encàrrec nou amb la data i l'hora posades.
export function newFromUrl(params, now = today()) {
  if (!params.has('nou')) return null;
  const d = params.get('data') || '';
  const hr = params.get('hora') || '';
  const m = { mode: 'new' };
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) m.due_date = d;
  if (/^\d{2}:\d{2}$/.test(hr)) m.due_time = hr;
  if (params.get('projecte')) m.project_id = params.get('projecte');
  return m;
}

export async function mount(root, { isAdmin = false, userId = null } = {}) {
  Object.assign(S, { root, admin: isAdmin, uid: userId, board: true });
  ensureCss();
  root.classList.add('pj');
  bind(root);
  document.addEventListener('clients:changed', reload);
  document.addEventListener('orders:changed', (e) => { if (e.detail?.from !== 'tablero') reload(); });
  await load();
  if (isAdmin) emptyStorageTrash().catch((e) => console.warn(e));
  // /clients/?encarrec=<id> (des del calendari setmanal o de les notificacions) obre aquest encàrrec.
  const params = new URLSearchParams(location.search);
  const want = params.get('encarrec');
  if (want && byId(S.orders, want)) openModal({ mode: 'view', id: want });
  const fresh = newFromUrl(params);
  if (fresh) {
    openModal(fresh);
    // Es treu de l'adreça perquè en tornar a carregar no s'obri un altre cop.
    ['nou', 'data', 'hora', 'projecte'].forEach((k) => params.delete(k));
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
  }
  document.addEventListener('encarrec:obrir', (e) => openOrderById(e.detail && e.detail.id).catch(fail));
  sb.channel('tablero')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_clients' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'order_files' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'order_types' }, reload)
    .subscribe();
}

if (typeof document !== 'undefined') {
  document.addEventListener('area:ready', (e) => {
    const root = document.getElementById('projectes');
    const d = e.detail || {};
    if (root) mount(root, { isAdmin: !!d.isAdmin, userId: d.session?.user?.id || null }).catch(fail);
  });
}
