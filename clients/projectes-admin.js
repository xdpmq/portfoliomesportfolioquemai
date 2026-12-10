// Llista de projectes al perfil de l'admin (section#projectes-admin de /clients/perfil.html).
// Cada projecte mostra la icona, el nom, l'estat i els clients. "Editar" i "+ Projecte nou" obren
// la mateixa finestra que el tauler d'encàrrecs (projectes.js); "Eliminar" esborra el projecte amb tot el que té.
import { sb } from './supabase.js';
import { h, signIcons, projectIcon } from './pagina.js';
import { openProjectWindow, deleteProjectById } from './projectes.js';

const T = {
  ca: {
    title: 'Projectes', none: 'Encara no hi ha cap projecte.', add: '+ Projecte nou', search: 'Cercar projecte…', no_match: 'Cap projecte coincideix amb la cerca.',
    edit: 'Editar', del: 'Eliminar', no_clients: 'Sense clients', error: 'No s’ha pogut fer. Torna-ho a provar.',
    active: 'Actiu', paused: 'En pausa', done: 'Acabat',
  },
  es: {
    title: 'Proyectos', none: 'Todavía no hay ningún proyecto.', add: '+ Nuevo proyecto', search: 'Buscar proyecto…', no_match: 'Ningún proyecto coincide con la búsqueda.',
    edit: 'Editar', del: 'Eliminar', no_clients: 'Sin clientes', error: 'No se ha podido hacer. Prueba otra vez.',
    active: 'Activo', paused: 'En pausa', done: 'Terminado',
  },
  en: {
    title: 'Projects', none: 'No projects yet.', add: '+ New project', search: 'Search projects…', no_match: 'No project matches the search.',
    edit: 'Edit', del: 'Delete', no_clients: 'No clients', error: 'Something went wrong. Please try again.',
    active: 'Active', paused: 'Paused', done: 'Done',
  },
};
// Icones dels botons (llapis i paperera), SVG en línia amb el color del text.
const ICON = {
  edit: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  del: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
};
const iconBtn = (kind, label, cls, onclick) => {
  const b = h('button', { type: 'button', class: `pa-ibtn ${cls}`, 'aria-label': label, title: label, onclick });
  b.innerHTML = ICON[kind];
  return b;
};
const lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => (T[lang] || T.es)[k] ?? k;
const root = document.getElementById('projectes-admin');
const S = { projects: [], clients: [], links: [], urls: new Map(), query: '', note: null };
// Es reaprofita el mateix element perquè l'avís no desaparegui en tornar a pintar la llista.
const toastEl = h('p', { class: 'pj-toast', role: 'status', hidden: true });

const clientsOf = (p) => S.links.filter((l) => l.project_id === p.id).map((l) => S.clients.find((c) => c.id === l.client_id)).filter(Boolean);
const oops = (e) => { console.error(e); S.note = t('error'); render(); };

async function load() {
  const [projects, clients, links] = await Promise.all([
    sb.from('projects').select('id,title,icon,icon_path,color,status,created_at').order('created_at', { ascending: false }),
    sb.from('clients').select('id,name').order('name'),
    sb.from('project_clients').select('project_id,client_id'),
  ]);
  const err = projects.error || clients.error || links.error;
  if (err) { console.error(err); return; }
  Object.assign(S, { projects: projects.data, clients: clients.data, links: links.data });
  S.urls = await signIcons(S.projects);
  render();
}

function row(p) {
  const names = clientsOf(p).map((c) => c.name);
  return h('li', { class: 'sol pa-li', style: p.color ? `--pc:${p.color}` : null },
    projectIcon(p, S.urls, 'pg-picon pa-icon'),
    h('div', { class: 'pa-body' },
      h('div', { class: 'pa-top' },
        h('strong', null, p.title),
        h('span', { class: `pj-pill pj-${p.status}` }, t(p.status))),
      h('p', { class: names.length ? '' : 'muted' }, names.length ? names.join(', ') : t('no_clients'))),
    h('div', { class: 'pa-btns' },
      iconBtn('edit', `${t('edit')} ${p.title}`, '', () => openProjectWindow({ id: p.id }, root).catch(oops)),
      iconBtn('del', `${t('del')} ${p.title}`, 'bad', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try { await deleteProjectById(p.id, root); } catch (err) { oops(err); } finally { b.disabled = false; }
      })));
}

function render() {
  const q = S.query.trim().toLowerCase();
  const list = S.projects.filter((p) => !q || [p.title, ...clientsOf(p).map((c) => c.name)].some((x) => String(x || '').toLowerCase().includes(q)));
  const search = h('input', { type: 'search', class: 'cl-search', placeholder: t('search'), 'aria-label': t('search'), value: S.query });
  search.addEventListener('input', () => {
    S.query = search.value;
    render();
    const s = root.querySelector('.cl-search');
    if (s) { s.focus(); s.setSelectionRange(S.query.length, S.query.length); }
  });
  root.replaceChildren(...[
    h('div', { class: 'block-head cl-head' },
      h('h2', { class: 'display' }, t('title'), S.projects.length ? h('span', { class: 'sol-count' }, S.projects.length) : null),
      h('div', { class: 'pa-tools' },
        S.projects.length > 4 || S.query ? search : null,
        h('button', { type: 'button', class: 'btn primary', onclick: () => openProjectWindow({}, root).catch(oops) }, t('add')))),
    // Avisos de la finestra de projecte (projectes.js els escriu aquí).
    toastEl,
    S.note ? h('p', { class: 'form-msg err', role: 'status' }, S.note) : null,
    !S.projects.length ? h('p', { class: 'muted' }, t('none'))
      : list.length ? h('ul', { class: 'sol-list' }, list.map(row)) : h('p', { class: 'muted' }, t('no_match')),
  ].filter(Boolean));
}

let timer;
const reload = () => { clearTimeout(timer); timer = setTimeout(() => { S.note = null; load().catch(console.error); }, 300); };

if (root) document.addEventListener('area:ready', (e) => {
  if (!(e.detail && e.detail.isAdmin)) return;
  load().catch(console.error);
  document.addEventListener('projects:changed', reload);
  sb.channel('projectes-admin')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_clients' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, reload)
    .subscribe();
});
