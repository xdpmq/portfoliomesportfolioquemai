// Biblioteca (/clients/biblioteca.html): totes les imatges dels encàrrecs que ja són a "Entregat",
// separades per projecte. Pau veu les de tothom; cada client, les dels projectes on és (ho decideix la RLS).
// Només hi surten les imatges del treball (kind = 'work'), no les referències.
// Es guarden 30 dies des de l'entrega; després la base de dades les treu (supabase/migrations/20261210040000_biblioteca.sql)
// i en Pau les esborra del bucket en obrir l'àrea. Les miniatures del portfolio (images/, content/) no es toquen mai.
import { sb, emptyStorageTrash } from './supabase.js';
import { start, lang, locale, h, signIcons, projectIcon } from './pagina.js';

export const KEEP_DAYS = 30;
const BUCKET = 'project-files';

const T = {
  ca: {
    title: 'Biblioteca · pmq', h: 'Biblio<span class="accent">teca</span>',
    intro: 'Les imatges dels encàrrecs entregats, per projecte.',
    notice_h: 'Les imatges es guarden 30 dies',
    notice: 'Cada imatge es queda aquí 30 dies des que l’encàrrec passa a “Entregat”. Passats els 30 dies s’elimina de la web, però sempre me la pots tornar a demanar.',
    all: 'Tots', none: 'Encara no hi ha imatges d’encàrrecs entregats.', error: 'No s’han pogut carregar les imatges.',
    delivered: (d) => `Entregat el ${d}`, until: (d, n) => `Es guarda fins al ${d} · ${n === 1 ? 'queda 1 dia' : `queden ${n} dies`}`,
    today: 'S’elimina avui', download: 'Descarregar', open: 'Veure més gran', close: 'Tancar', prev: 'Anterior', next: 'Següent',
    count: (n) => (n === 1 ? '1 imatge' : `${n} imatges`),
  },
  es: {
    title: 'Biblioteca · pmq', h: 'Biblio<span class="accent">teca</span>',
    intro: 'Las imágenes de los encargos entregados, por proyecto.',
    notice_h: 'Las imágenes se guardan 30 días',
    notice: 'Cada imagen se queda aquí 30 días desde que el encargo pasa a “Entregado”. Pasados los 30 días se elimina de la web, pero siempre me la puedes volver a pedir.',
    all: 'Todos', none: 'Todavía no hay imágenes de encargos entregados.', error: 'No se han podido cargar las imágenes.',
    delivered: (d) => `Entregado el ${d}`, until: (d, n) => `Se guarda hasta el ${d} · ${n === 1 ? 'queda 1 día' : `quedan ${n} días`}`,
    today: 'Se elimina hoy', download: 'Descargar', open: 'Ver más grande', close: 'Cerrar', prev: 'Anterior', next: 'Siguiente',
    count: (n) => (n === 1 ? '1 imagen' : `${n} imágenes`),
  },
  en: {
    title: 'Library · pmq', h: 'Lib<span class="accent">rary</span>',
    intro: 'Images from delivered orders, by project.',
    notice_h: 'Images are kept for 30 days',
    notice: 'Each image stays here for 30 days after its order moves to “Delivered”. After 30 days it is deleted from the site, but you can always ask me for it again.',
    all: 'All', none: 'There are no images from delivered orders yet.', error: 'Could not load the images.',
    delivered: (d) => `Delivered on ${d}`, until: (d, n) => `Kept until ${d} · ${n === 1 ? '1 day left' : `${n} days left`}`,
    today: 'Deleted today', download: 'Download', open: 'View larger', close: 'Close', prev: 'Previous', next: 'Next',
    count: (n) => (n === 1 ? '1 image' : `${n} images`),
  },
};
const t = (k) => (T[lang] || T.es)[k];
const root = document.getElementById('biblioteca');

// Data en què caduquen les imatges d'un encàrrec i dies que queden (exportat per a les proves).
export const expiry = (deliveredAt) => new Date(new Date(deliveredAt).getTime() + KEEP_DAYS * 864e5);
export const daysLeft = (deliveredAt, now = Date.now()) => Math.max(0, Math.ceil((expiry(deliveredAt) - now) / 864e5));

const S = { orders: [], files: [], projects: new Map(), icons: new Map(), view: new Map(), down: new Map(), filter: '', error: false };

async function load() {
  S.error = false;
  const [orders, projects] = await Promise.all([
    sb.from('orders').select('id,project_id,title,delivered_at').eq('status', 'delivered').order('delivered_at', { ascending: false }),
    sb.from('projects').select('id,title,icon_path,color'),
  ]);
  if (orders.error || projects.error) { console.error(orders.error || projects.error); S.error = true; return draw(); }
  // Les que ja han caducat no es mostren (la RLS tampoc no en dona les imatges).
  S.orders = (orders.data || []).filter((o) => o.delivered_at && expiry(o.delivered_at) > new Date());
  S.projects = new Map((projects.data || []).map((p) => [p.id, p]));
  const ids = S.orders.map((o) => o.id);
  const files = [];
  for (let i = 0; i < ids.length; i += 100) {
    const r = await sb.from('order_files').select('id,order_id,path,name,kind,created_at').eq('kind', 'work').in('order_id', ids.slice(i, i + 100)).order('created_at');
    if (r.error) { console.error(r.error); S.error = true; break; }
    files.push(...r.data);
  }
  S.files = files;
  await sign(files.map((f) => f.path));
  S.icons = await signIcons([...new Set(S.orders.map((o) => o.project_id))].map((id) => S.projects.get(id)).filter(Boolean));
  draw();
}

// URLs signades per veure i per descarregar (el bucket és privat).
async function sign(paths) {
  const todo = [...new Set(paths)].filter((p) => !S.view.has(p));
  if (!todo.length) return;
  const st = sb.storage.from(BUCKET);
  const [view, down] = await Promise.all([st.createSignedUrls(todo, 3600), st.createSignedUrls(todo, 3600, { download: true })]);
  for (const d of view.data || []) if (d.signedUrl) S.view.set(d.path, d.signedUrl);
  for (const d of down.data || []) if (d.signedUrl) S.down.set(d.path, d.signedUrl);
}

const fmt = (d) => new Date(d).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

function tile(f) {
  const view = S.view.get(f.path);
  if (!view) return null;
  return h('figure', { class: 'bb-tile', 'data-id': f.id },
    h('button', { type: 'button', class: 'bb-open', title: t('open'), 'aria-label': `${t('open')}: ${f.name || ''}`, onclick: () => openViewer(f) },
      h('img', { src: view, alt: f.name || '', loading: 'lazy' })),
    h('figcaption', null,
      h('span', { class: 'bb-name' }, f.name || ''),
      S.down.get(f.path) ? h('a', { class: 'pj-btn bb-dl', href: S.down.get(f.path), 'aria-label': `${t('download')} ${f.name || ''}` }, '↓') : null));
}

// ---------- Visor: la imatge més gran, en una finestra dins de la mateixa pàgina ----------
let viewer;
function shown() {
  // Les imatges en l'ordre en què surten a la pàgina (amb el filtre de projecte aplicat).
  const ids = [...root.querySelectorAll('.bb-tile')].map((el) => el.dataset.id);
  return ids.map((id) => S.files.find((f) => f.id === id)).filter(Boolean);
}
function openViewer(f) {
  if (!viewer) {
    viewer = h('dialog', { class: 'bb-viewer', 'aria-label': t('open') });
    viewer.addEventListener('click', (e) => {
      if (e.target === viewer || e.target.classList.contains('bb-stage')) viewer.close();
    });
    viewer.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    });
    viewer.addEventListener('close', () => { document.body.style.overflow = ''; });
    document.body.append(viewer);
  }
  viewer.current = f;
  paintViewer();
  if (!viewer.open) { viewer.showModal(); document.body.style.overflow = 'hidden'; }
}
function step(n) {
  const list = shown();
  if (list.length < 2) return;
  const i = list.findIndex((x) => x.id === viewer.current.id);
  viewer.current = list[(i + n + list.length) % list.length];
  paintViewer();
}
function paintViewer() {
  const f = viewer.current;
  const o = S.orders.find((x) => x.id === f.order_id) || {};
  const p = S.projects.get(o.project_id) || {};
  const many = shown().length > 1;
  const dl = S.down.get(f.path);
  viewer.replaceChildren(
    h('div', { class: 'bb-stage' },
      many ? h('button', { type: 'button', class: 'bb-nav prev', 'aria-label': t('prev'), onclick: () => step(-1) }, '‹') : null,
      h('img', { src: S.view.get(f.path), alt: f.name || '' }),
      many ? h('button', { type: 'button', class: 'bb-nav next', 'aria-label': t('next'), onclick: () => step(1) }, '›') : null),
    h('div', { class: 'bb-vbar' },
      h('span', { class: 'bb-vinfo' }, h('b', null, f.name || ''), h('span', { class: 'muted' }, [p.title, o.title].filter(Boolean).join(' · '))),
      dl ? h('a', { class: 'pj-btn', href: dl }, '↓ ' + t('download')) : null,
      h('button', { type: 'button', class: 'pj-btn bb-x', 'aria-label': t('close'), onclick: () => viewer.close() }, '×')));
  viewer.querySelector('.bb-x').focus();
}

function orderBlock(o) {
  const files = S.files.filter((f) => f.order_id === o.id);
  const tiles = files.map(tile).filter(Boolean);
  if (!tiles.length) return null;
  const n = daysLeft(o.delivered_at);
  return h('article', { class: 'bb-order' },
    h('header', { class: 'bb-oh' },
      h('a', { href: `/clients/?encarrec=${encodeURIComponent(o.id)}` }, h('b', null, o.title)),
      h('span', { class: 'muted' }, t('delivered')(fmt(o.delivered_at))),
      h('span', { class: 'bb-left' + (n <= 5 ? ' soon' : '') }, n === 0 ? t('today') : t('until')(fmt(expiry(o.delivered_at)), n))),
    h('div', { class: 'bb-grid' }, tiles));
}

function draw() {
  const hero = h('section', { class: 'hero area-hero' }, h('h1', { class: 'display' }), h('p', null, t('intro')));
  hero.firstChild.innerHTML = t('h');
  const notice = h('aside', { class: 'bb-notice', role: 'note' }, h('b', null, t('notice_h')), h('p', null, t('notice')));
  // Projectes amb alguna imatge, en l'ordre de l'entrega més recent.
  const withFiles = new Set(S.files.map((f) => f.order_id));
  const byProject = new Map();
  for (const o of S.orders) {
    if (!withFiles.has(o.id)) continue;
    if (!byProject.has(o.project_id)) byProject.set(o.project_id, []);
    byProject.get(o.project_id).push(o);
  }
  if (S.filter && !byProject.has(S.filter)) S.filter = '';
  const chips = byProject.size > 1 ? h('div', { class: 'bb-chips', role: 'toolbar' },
    [['', t('all')], ...[...byProject.keys()].map((id) => [id, S.projects.get(id)?.title || '…'])].map(([id, label]) =>
      h('button', { type: 'button', class: 'pj-btn' + (S.filter === id ? ' on' : ''), 'aria-pressed': String(S.filter === id), onclick: () => { S.filter = id; draw(); } },
        id ? projectIcon(S.projects.get(id), S.icons, 'pg-picon sm') : null, label))) : null;
  const sections = [...byProject].filter(([id]) => !S.filter || id === S.filter).map(([id, list]) => {
    const p = S.projects.get(id) || {};
    const count = S.files.filter((f) => list.some((o) => o.id === f.order_id)).length;
    return h('section', { class: 'bb-project', style: p.color ? `--pc:${p.color}` : null },
      h('header', { class: 'bb-ph' }, projectIcon(p, S.icons, 'pg-picon'), h('h2', { class: 'pg-h' }, p.title || ''), h('span', { class: 'muted' }, t('count')(count))),
      list.map(orderBlock));
  });
  root.replaceChildren(...[hero, notice,
    S.error ? h('p', { class: 'form-msg err' }, t('error')) : null,
    chips,
    sections.length ? sections : (S.error ? null : h('p', { class: 'muted bb-empty' }, t('none')))].flat().filter(Boolean));
}

if (root) {
  (async () => {
    const ctx = await start({ ca: T.ca.title, es: T.es.title, en: T.en.title });
    if (!ctx) return;
    await load();
    if (ctx.isAdmin) emptyStorageTrash().catch((e) => console.warn(e));
    let timer;
    const again = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(console.error), 300); };
    sb.channel('biblioteca')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, again)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_files' }, again)
      .subscribe();
  })().catch((e) => { console.error(e); document.body.classList.add('ready'); });
}
