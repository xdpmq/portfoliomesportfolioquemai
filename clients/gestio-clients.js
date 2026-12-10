// Llista de clients al perfil de l'admin (section#clients-admin de /clients/perfil.html).
// Cada client és un desplegable: tancat, només l'avatar i el nom; obert, les dades, si ja té compte, els projectes on és (es poden treure i afegir-ne)
// i un botó per esborrar-lo. Esborrar fa servir public.delete_client()
// (supabase/migrations/20261210060000_notificacions_clients.sql): el treu de tots els projectes,
// no esborra els projectes ni els encàrrecs, i el seu compte deixa de poder entrar a l'àrea.
import { sb } from './supabase.js';
import { h, signIcons, projectIcon, initials } from './pagina.js';
import { avatarUrl } from './config.js';
import { openProjectWindow } from './projectes.js';

const T = {
  ca: {
    title: 'Clients', none: 'Encara no hi ha cap client.', search: 'Cercar client…', no_match: 'Cap client coincideix amb la cerca.',
    account: 'Té compte', no_account: 'Sense compte', projects: 'Projectes', no_projects: 'Sense projectes assignats.',
    assign: 'Assignar projecte…', create: '+ Crear un projecte', add: 'Assignar', unassign: 'Treure de', del: 'Eliminar client',
    confirm_del: (n) => `Vols eliminar ${n}? Es traurà de tots els seus projectes i ja no podrà entrar a l’àrea de clients. Els projectes i els encàrrecs no s’esborren.`,
    confirm_un: (c, p) => `Vols treure ${c} del projecte «${p}»? Ja no el veurà.`,
    error: 'No s’ha pogut desar. Torna-ho a provar.', need_sql: 'Falta aplicar l’actualització de la base de dades (notificacions.sql).',
    deleted: 'Client eliminat.', since: 'Client des de',
  },
  es: {
    title: 'Clientes', none: 'Todavía no hay ningún cliente.', search: 'Buscar cliente…', no_match: 'Ningún cliente coincide con la búsqueda.',
    account: 'Tiene cuenta', no_account: 'Sin cuenta', projects: 'Proyectos', no_projects: 'Sin proyectos asignados.',
    assign: 'Asignar proyecto…', create: '+ Crear un proyecto', add: 'Asignar', unassign: 'Quitar de', del: 'Eliminar cliente',
    confirm_del: (n) => `¿Eliminar a ${n}? Se quitará de todos sus proyectos y ya no podrá entrar en el área de clientes. Los proyectos y los encargos no se borran.`,
    confirm_un: (c, p) => `¿Quitar a ${c} del proyecto «${p}»? Ya no lo verá.`,
    error: 'No se ha podido guardar. Prueba otra vez.', need_sql: 'Falta aplicar la actualización de la base de datos (notificacions.sql).',
    deleted: 'Cliente eliminado.', since: 'Cliente desde',
  },
  en: {
    title: 'Clients', none: 'No clients yet.', search: 'Search clients…', no_match: 'No client matches the search.',
    account: 'Has an account', no_account: 'No account', projects: 'Projects', no_projects: 'No projects assigned.',
    assign: 'Assign project…', create: '+ Create a project', add: 'Assign', unassign: 'Remove from', del: 'Delete client',
    confirm_del: (n) => `Delete ${n}? They will be removed from all their projects and will no longer be able to sign in. Projects and orders are kept.`,
    confirm_un: (c, p) => `Remove ${c} from the project “${p}”? They will no longer see it.`,
    error: 'Could not save. Please try again.', need_sql: 'The database update (notificacions.sql) has not been applied yet.',
    deleted: 'Client deleted.', since: 'Client since',
  },
};
const lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const locale = globalThis.SiteLang ? SiteLang.locale(lang) : 'es-ES';
const t = (k) => (T[lang] || T.es)[k];
const root = document.getElementById('clients-admin');
const S = { clients: [], projects: [], links: [], urls: new Map(), avatars: new Map(), open: new Set(), query: '', note: null };

const projectsOf = (c) => S.links.filter((l) => l.client_id === c.id).map((l) => S.projects.find((p) => p.id === l.project_id)).filter(Boolean);
const changed = () => document.dispatchEvent(new CustomEvent('projects:changed'));
const say = (text, bad) => { S.note = text ? { text, bad } : null; render(); };
const sqlMissing = (e) => e && (e.code === 'PGRST202' || /delete_client/.test(e.message || ''));

async function load() {
  const [clients, projects, links, avatars] = await Promise.all([
    sb.from('clients').select('id,name,email,company,user_id,created_at').order('name'),
    sb.from('projects').select('id,title,icon,icon_path,color,status,client_id').order('title'),
    sb.from('project_clients').select('project_id,client_id'),
    sb.rpc('client_avatars'), // supabase/migrations/20261210080000_avatars_clients.sql; sense, surten les inicials
  ]);
  S.avatars = new Map((avatars.data || []).map((a) => [a.client_id, a.avatar_path]));
  const err = clients.error || projects.error || links.error;
  if (err) { console.error(err); return; }
  Object.assign(S, { clients: clients.data, projects: projects.data, links: links.data });
  S.urls = await signIcons(S.projects);
  render();
}

async function assign(c, projectId) {
  if (!projectId) return;
  const { error } = await sb.from('project_clients').insert({ project_id: projectId, client_id: c.id });
  if (error && error.code !== '23505') { console.error(error); say(t('error'), true); return; }
  S.links = [...S.links, { project_id: projectId, client_id: c.id }];
  say(null);
  changed();
}

async function unassign(c, p) {
  if (!confirm(t('confirm_un')(c.name, p.title))) return;
  const { error } = await sb.from('project_clients').delete().eq('project_id', p.id).eq('client_id', c.id);
  if (error) { console.error(error); say(t('error'), true); return; }
  // Si era el client principal del projecte, també es treu d'allà.
  if (p.client_id === c.id) await sb.from('projects').update({ client_id: null }).eq('id', p.id);
  S.links = S.links.filter((l) => !(l.project_id === p.id && l.client_id === c.id));
  say(null);
  changed();
}

async function remove(c, btn) {
  if (!confirm(t('confirm_del')(c.name))) return;
  btn.disabled = true;
  const { error } = await sb.rpc('delete_client', { client: c.id });
  if (error) { console.error(error); btn.disabled = false; say(t(sqlMissing(error) ? 'need_sql' : 'error'), true); return; }
  S.clients = S.clients.filter((x) => x.id !== c.id);
  S.links = S.links.filter((l) => l.client_id !== c.id);
  say(t('deleted'));
  changed();
  document.dispatchEvent(new CustomEvent('clients:changed'));
}

function row(c) {
  const mine = projectsOf(c);
  const others = S.projects.filter((p) => !mine.includes(p));
  const pick = h('select', { class: 'cl-pick', 'aria-label': `${t('assign')} ${c.name}` },
    h('option', { value: '' }, t('assign')), others.map((p) => h('option', { value: p.id }, p.title)),
    h('option', { value: '__new' }, t('create')));
  pick.addEventListener('change', () => {
    // "+ Crear un projecte": la mateixa finestra del tauler d'encàrrecs, amb aquest client ja marcat.
    if (pick.value === '__new') {
      pick.value = '';
      openProjectWindow({ clients: [c.id] }, document.getElementById('projectes-admin')).catch((e) => { console.error(e); say(t('error'), true); });
      return;
    }
    assign(c, pick.value);
  });
  const url = avatarUrl(S.avatars.get(c.id));
  const det = h('details', { class: 'cl', open: S.open.has(c.id) },
    h('summary', { class: 'cl-sum' },
      h('span', { class: 'acc-ava cl-ava' + (url ? ' img' : ''), 'aria-hidden': 'true' }, url ? h('img', { src: url, alt: '' }) : initials(c.name)),
      h('strong', null, c.name),
      // Etiquetes amb els projectes on és, a la dreta del nom.
      h('span', { class: 'cl-tags' }, mine.map((p) => h('span', { class: 'cl-tag', style: p.color ? `--pc:${p.color}` : null, title: p.title }, p.title))),
      h('span', { class: 'cl-chev', 'aria-hidden': 'true' }, '▾')),
    h('div', { class: 'cl-in' },
    h('div', { class: 'cl-body' },
      h('div', { class: 'cl-top' },
        h('span', { class: 'cl-acc' + (c.user_id ? ' on' : '') }, t(c.user_id ? 'account' : 'no_account'))),
      c.email ? h('p', null, h('a', { href: 'mailto:' + c.email }, c.email)) : null,
      c.company ? h('p', null, c.company) : null,
      h('p', { class: 'muted cl-since' }, `${t('since')} ${new Date(c.created_at).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}`),
      h('div', { class: 'cl-projects' },
        h('span', { class: 'label' }, t('projects')),
        mine.length
          ? h('ul', { class: 'cl-chips' }, mine.map((p) => h('li', { class: 'cl-chip', style: p.color ? `--pc:${p.color}` : null },
              projectIcon(p, S.urls, 'pg-picon sm'), h('span', null, p.title),
              h('button', { type: 'button', 'aria-label': `${t('unassign')} ${p.title}`, title: `${t('unassign')} ${p.title}`, onclick: () => unassign(c, p) }, '×'))))
          : h('p', { class: 'muted' }, t('no_projects')),
        pick)),
    h('div', { class: 'btns cl-btns' },
      h('button', { type: 'button', class: 'btn cl-del', onclick: (e) => remove(c, e.currentTarget) }, t('del')))));
  // Es recorda quins estan oberts perquè no es tanquin en tornar a pintar.
  det.addEventListener('toggle', () => { if (det.open) S.open.add(c.id); else S.open.delete(c.id); });
  return h('li', { class: 'sol cl-li' }, det);
}

function render() {
  const q = S.query.trim().toLowerCase();
  const list = S.clients.filter((c) => !q || [c.name, c.email, c.company, ...projectsOf(c).map((p) => p.title)].some((x) => String(x || '').toLowerCase().includes(q)));
  const search = h('input', { type: 'search', class: 'cl-search', placeholder: t('search'), 'aria-label': t('search'), value: S.query });
  search.addEventListener('input', () => {
    S.query = search.value;
    render();
    const s = root.querySelector('.cl-search');
    if (s) { s.focus(); s.setSelectionRange(S.query.length, S.query.length); }
  });
  root.replaceChildren(...[
    h('div', { class: 'block-head cl-head' },
      h('h2', { class: 'display' }, t('title'), S.clients.length ? h('span', { class: 'sol-count' }, S.clients.length) : null),
      S.clients.length > 4 || S.query ? search : null),
    S.note ? h('p', { class: 'form-msg ' + (S.note.bad ? 'err' : 'ok'), role: 'status' }, S.note.text) : null,
    !S.clients.length ? h('p', { class: 'muted' }, t('none'))
      : list.length ? h('ul', { class: 'sol-list' }, list.map(row)) : h('p', { class: 'muted' }, t('no_match')),
  ].filter(Boolean));
}

let timer;
const reload = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(console.error), 300); };

if (root) document.addEventListener('area:ready', (e) => {
  if (!(e.detail && e.detail.isAdmin)) return;
  load().catch(console.error);
  document.addEventListener('projects:changed', reload);
  sb.channel('gestio-clients')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, reload)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_clients' }, reload)
    .subscribe();
});
