// Lee content/site.json (lo que Pau edita en Pages CMS) y rellena la página.

// Textos fijos de la web. Solo HTML nuestro, nunca contenido del CMS.
const T = {
  ca: {
    copy: 'clica per copiar', copied: 'Copiat: ', social: 'Xarxes socials',
    chat_off: 'Xat: inicia sessió per obrir-lo', chat_on: 'Obrir el xat',
    title_home: 'Pau Montejano Curiel · Miniatures per a YouTube',
    title_all: 'Totes les miniatures · Pau Montejano Curiel',
    nav_clients: 'Clients', nav_thumbs: 'Miniatures', nav_designs: 'Dissenys', nav_contact: 'Contacte', nav_login: 'Accedir',
    btn_thumbs: 'Veure miniatures', btn_contact: 'Contactar',
    worked: 'Worked with',
    h_thumbs: '<span class="hl">Miniatures</span>',
    all_thumbs: 'Totes les miniatures →',
    h_designs: '<span class="hl">Dissenys</span>',
    back_designs: '← Tornar a dissenys', next_design: 'Següent disseny', design_empty: 'Aquí aniran les imatges d’aquest disseny',
    not_found: 'Aquest disseny no existeix.',
    back: '← Tornar a l’inici',
    h_all: 'Totes les<br><span class="accent">miniatures</span>',
    all_intro: 'Ordenades per client. Cada miniatura enllaça al vídeo al canal on està publicada.',
    watch: 'Veure vídeo ↗', bad_link: 'Enllaç de vídeo no vàlid', empty: 'Aquí aniran les teves miniatures',
    count: 'miniatures', channel: 'Veure canal ↗', to_top: 'Pujar a dalt',
    more: 'Veure-les totes', less: 'Veure’n menys', no_image: 'Sense imatge',
    h_reviews: '<span class="hl">Opinions</span>', sample: 'Exemple',
    contact: 'Fem quelcom<br><span class="accent">junts?</span>',
  },
  es: {
    copy: 'pulsa para copiar', copied: 'Copiado: ', social: 'Redes sociales',
    chat_off: 'Chat: inicia sesión para abrirlo', chat_on: 'Abrir el chat',
    title_home: 'Pau Montejano Curiel · Miniaturas para YouTube',
    title_all: 'Todas las miniaturas · Pau Montejano Curiel',
    nav_clients: 'Clientes', nav_thumbs: 'Miniaturas', nav_designs: 'Diseños', nav_contact: 'Contacto', nav_login: 'Acceder',
    btn_thumbs: 'Ver miniaturas', btn_contact: 'Contactar',
    worked: 'Worked with',
    h_thumbs: '<span class="hl">Miniaturas</span>',
    all_thumbs: 'Todas las miniaturas →',
    h_designs: '<span class="hl">Diseños</span>',
    back_designs: '← Volver a diseños', next_design: 'Siguiente diseño', design_empty: 'Aquí irán las imágenes de este diseño',
    not_found: 'Este diseño no existe.',
    back: '← Volver al inicio',
    h_all: 'Todas las<br><span class="accent">miniaturas</span>',
    all_intro: 'Ordenadas por cliente. Cada miniatura enlaza al vídeo en el canal donde está publicada.',
    watch: 'Ver vídeo ↗', bad_link: 'Enlace de vídeo no válido', empty: 'Aquí irán tus miniaturas',
    count: 'miniaturas', channel: 'Ver canal ↗', to_top: 'Subir arriba',
    more: 'Ver todas', less: 'Ver menos', no_image: 'Sin imagen',
    h_reviews: '<span class="hl">Opiniones</span>', sample: 'Ejemplo',
    contact: '¿Hacemos algo<br><span class="accent">juntos?</span>',
  },
  en: {
    copy: 'click to copy', copied: 'Copied: ', social: 'Social media',
    chat_off: 'Chat: sign in to open it', chat_on: 'Open the chat',
    title_home: 'Pau Montejano Curiel · YouTube thumbnail designer',
    title_all: 'All thumbnails · Pau Montejano Curiel',
    nav_clients: 'Clients', nav_thumbs: 'Thumbnails', nav_designs: 'Designs', nav_contact: 'Contact', nav_login: 'Log in',
    btn_thumbs: 'See thumbnails', btn_contact: 'Get in touch',
    worked: 'Worked with',
    h_thumbs: '<span class="hl">Thumbnails</span>',
    all_thumbs: 'All thumbnails →',
    h_designs: '<span class="hl">Designs</span>',
    back_designs: '← Back to designs', next_design: 'Next design', design_empty: 'The images for this design will go here',
    not_found: 'This design does not exist.',
    back: '← Back to home',
    h_all: 'All<br><span class="accent">thumbnails</span>',
    all_intro: 'Sorted by client. Each thumbnail links to the video on the channel where it was published.',
    watch: 'Watch video ↗', bad_link: 'Invalid video link', empty: 'Your thumbnails will go here',
    count: 'thumbnails', channel: 'View channel ↗', to_top: 'Back to top',
    more: 'See all', less: 'See less', no_image: 'No image',
    h_reviews: '<span class="hl">Reviews</span>', sample: 'Example',
    contact: 'Let’s work<br><span class="accent">together</span>',
  },
};

// lang.js (SiteLang) decide el idioma: ca, es o en. En node (test.js) no está y se queda en español.
const SL = typeof SiteLang !== 'undefined' ? SiteLang : null;
let lang = SL ? SL.get() : 'es';
const t = (k) => T[lang][k];
// Campo del CMS en el idioma actual (titular_ca, titular_en…); si falta, usa el español.
const pick = (o, f) => (lang !== 'es' && o && o[f + '_' + lang]) || (o && o[f]) || '';

function ytId(url) {
  const m = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url || '');
  return m ? m[1] : null;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Solo enlaces http(s), mailto o rutas propias; cualquier otra cosa se queda en '#'.
function safeUrl(u) {
  return /^(https?:\/\/|mailto:|\/)/i.test(u || '') ? esc(u) : '#';
}

function slug(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Junta lo del panel con lo de /api/youtube (y = null si no responde):
// rellena fecha y título, añade los vídeos nuevos de los creadores exclusivos y quita los de "ocultar".
// Cada creador queda del más nuevo al más antiguo; los que no tienen fecha van al final.
// Sin datos de YouTube se queda el orden del panel al revés (la última añadida, arriba).
function sortClients(clientes, y) {
  const info = (y && y.videos) || {};
  return (clientes || []).map((c) => {
    const own = (c.miniaturas || []).slice().reverse();
    const have = new Set(own.map((v) => ytId(v.video)));
    const hide = new Set((c.ocultar || []).map(ytId));
    const extra = ((y && y.nuevos && y.nuevos[c.nombre]) || [])
      .filter((id) => info[id] && !have.has(id)).map((id) => ({ video: `https://youtu.be/${id}` }));
    const list = own.concat(extra).filter((v) => !hide.has(ytId(v.video))).map((v) => {
      const i = info[ytId(v.video)] || {};
      // La fecha manual solo vale para miniaturas sin vídeo: el panel rellena "Fecha" con el día de hoy al guardar.
      return { ...v, titulo: v.titulo || i.titulo || '', fecha: i.fecha || (v.video ? '' : v.fecha) || '' };
    });
    list.sort((a, b) => (b.fecha > a.fecha) - (b.fecha < a.fecha));
    return { ...c, miniaturas: list };
  });
}

// Imágenes subidas por Pau: en Vercel se piden reducidas y en WebP/AVIF (vercel.json);
// el original no se toca. En local y para SVG/GIF se usa el archivo tal cual.
const OPT = typeof location !== 'undefined' && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
const opt = (src, w) => (OPT && /^\/[^/].*\.(jpe?g|png|webp|avif)$/i.test(src)
  ? `/_vercel/image?url=${encodeURIComponent(src)}&w=${w}&q=75` : src);
// Atributos src + srcset para que cada pantalla descargue solo el tamaño que necesita.
function pic(src, sizes) {
  const set = [640, 1080, 1920].map((w) => `${opt(src, w)} ${w}w`);
  return opt(src, 640) === src
    ? `src="${safeUrl(src)}"`
    : `src="${safeUrl(opt(src, 1080))}" srcset="${esc(set.join(', '))}" sizes="${sizes}"`;
}

// Miniatura: usa la imagen subida si la hay; si no, la de YouTube. El vídeo es opcional (vídeos sin publicar).
function thumbCard(v, client) {
  const id = ytId(v.video);
  const alt = esc(v.titulo || client);
  const img = v.imagen
    ? `<img class="img" loading="lazy" alt="${alt}" ${pic(v.imagen, '(max-width: 640px) 85vw, 400px')}>`
    : id
      ? `<img class="img" loading="lazy" alt="${alt}" src="https://i.ytimg.com/vi/${id}/maxresdefault.jpg" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${id}/hqdefault.jpg'">`
      : `<span class="img">${t(v.video ? 'bad_link' : 'no_image')}</span>`;
  if (!v.video) return `<div class="card">${img}<span class="meta"><b>${esc(v.titulo || client)}</b></span></div>`;
  return `<a class="card" href="${safeUrl(v.video)}" target="_blank" rel="noopener">${img}
    <span class="meta"><b>${esc(v.titulo || client)}</b><span class="muted">${t('watch')}</span></span></a>`;
}

// Página de miniaturas: 6 por creador y el resto plegado (se despliega sin JS con <details>).
const PREVIEW = 6;
function clientGrid(c) {
  const cards = c.miniaturas.map((v) => thumbCard(v, c.nombre));
  const rest = cards.slice(PREVIEW);
  return `<div class="grid">${cards.slice(0, PREVIEW).join('')}</div>` + (rest.length
    ? `<details class="more"><summary class="btn"><span class="o">${t('more')} (${cards.length})</span><span class="c">${t('less')}</span></summary><div class="grid">${rest.join('')}</div></details>`
    : '');
}

const placeholders = (n) => Array.from({ length: n }, () => `<div class="card"><span class="img">${t('empty')}</span></div>`).join('');

// Bombolla del xat a les pàgines del portfolio. No carrega Supabase: només mira si hi ha sessió desada
// (la clau que fa servir supabase-js). Amb sessió obre el xat de l'àrea de clients; sense, porta a entrar.
const SB_KEY = 'sb-mybpxhhpuptovfudjdky-auth-token';
const ROLE_KEY = 'compte:rol'; // 'admin' o 'client' quan la sessió té accés (clients/config.js)
function chatFab() {
  const el = document.getElementById('chat-fab');
  if (!el) return;
  let on = false;
  try { on = !!JSON.parse(localStorage.getItem(SB_KEY) || 'null') && !!localStorage.getItem(ROLE_KEY); } catch (e) {}
  el.classList.toggle('off', !on);
  document.documentElement.classList.toggle('sessio', on); // amb sessió s'amaga l'apartat de Contacte
  el.href = on ? '/clients/?xat' : '/?accedir';
  el.setAttribute('aria-label', t(on ? 'chat_on' : 'chat_off'));
  el.title = t(on ? 'chat_on' : 'chat_off');
}

function render(d) {
  const $ = (id) => document.getElementById(id);
  const set = (id, html) => { if ($(id)) $(id).innerHTML = html; };
  const clients = sortClients(d.clientes, d.yt);
  const withThumbs = clients.filter((c) => (c.miniaturas || []).length);

  document.documentElement.lang = lang;
  const page = document.body.dataset.page;
  if (page !== 'design') document.title = t(page === 'all' ? 'title_all' : 'title_home');
  document.querySelectorAll('[data-t]').forEach((el) => { el.innerHTML = t(el.dataset.t); });
  document.querySelectorAll('.to-top').forEach((el) => el.setAttribute('aria-label', t('to_top')));
  chatFab();

  if (/^#[0-9a-f]{6}$/i.test(d.color_acento || '')) document.documentElement.style.setProperty('--accent', d.color_acento);

  // Portada
  set('status', d.disponible ? `<span class="dot"></span>${esc(pick(d, 'disponible_texto'))}` : '');
  set('t1', esc(pick(d, 'titular_1')));
  set('t2', esc(pick(d, 'titular_2')));
  set('intro', esc(pick(d, 'intro')));

  // Worked with: cinta de logos en bucle. La lista va dos veces seguidas para que el bucle no tenga corte;
  // la copia está oculta para lectores de pantalla y teclado.
  const logos = (copy) => clients.map((c) => {
    const logo = c.logo ? `<img src="${safeUrl(opt(c.logo, 256))}" alt="${copy ? '' : esc(c.nombre)}">` : `<span class="noimg">${esc((c.nombre || '?')[0])}</span>`;
    const tag = c.enlace ? 'a' : 'div';
    const href = c.enlace ? ` href="${safeUrl(c.enlace)}" target="_blank" rel="noopener"${copy ? ' tabindex="-1"' : ''}` : '';
    return `<${tag} class="client"${href}>${logo}${c.nombre ? `<span class="name">${esc(c.nombre)}</span>` : ''}</${tag}>`;
  }).join('');
  set('clients', clients.length ? `<div class="clients-track"><div class="clients-set">${logos(false)}</div><div class="clients-set" aria-hidden="true">${logos(true)}</div></div>` : '');

  const all = withThumbs.flatMap((c) => c.miniaturas.map((v) => ({ v, c: c.nombre })));
  const starred = all.filter((x) => x.v.destacada);
  const featured = (starred.length ? starred : all).slice(0, 9);
  set('featured', featured.length ? featured.map((x) => thumbCard(x.v, x.c)).join('') : placeholders(3));

  const designs = d.disenos || [];
  set('designs', designs.map((p) => `<a class="card" href="/diseno.html?p=${slug(p.nombre)}">
    ${p.portada ? `<img class="img r43" loading="lazy" ${pic(p.portada, '(max-width: 640px) 85vw, 600px')} alt="${esc(p.nombre)}">` : `<span class="img r43">${esc(p.nombre)}</span>`}
    <span class="meta stack"><span class="project">${esc(p.nombre)}</span><span class="tag">${esc(pick(p, 'etiqueta'))}</span></span></a>`).join(''));

  // Página de un diseño (diseno.html?p=nombre-del-diseno)
  if (page === 'design') {
    const s = new URLSearchParams(location.search).get('p');
    const i = designs.findIndex((p) => slug(p.nombre) === s);
    const p = designs[i];
    if (!p) {
      set('d-name', t('not_found'));
      set('d-gallery', '');
      if ($('d-next')) $('d-next').remove();
    } else {
      document.title = `${p.nombre} · Pau Montejano Curiel`;
      set('d-tag', esc(pick(p, 'etiqueta')));
      set('d-name', esc(p.nombre));
      set('d-desc', esc(pick(p, 'descripcion')));
      const imgs = (p.imagenes && p.imagenes.length) ? p.imagenes : (p.portada ? [p.portada] : []);
      set('d-gallery', imgs.length
        ? imgs.map((src, k) => `<img ${pic(src, '(max-width: 1280px) 100vw, 1216px')} alt="${esc(p.nombre)} ${k + 1}" loading="${k ? 'lazy' : 'eager'}">`).join('')
        : `<div class="card"><span class="img r43">${t('design_empty')}</span></div>`);
      const next = designs[(i + 1) % designs.length];
      const nx = $('d-next');
      if (nx && designs.length > 1) {
        nx.href = `/diseno.html?p=${slug(next.nombre)}`;
        nx.innerHTML = `<span class="label muted">${t('next_design')}</span><span class="display">${esc(next.nombre)} <span class="accent">→</span></span>`;
      } else if (nx) nx.remove();
    }
  }

  // Página de todas las miniaturas
  set('chips', withThumbs.map((c) => `<a class="chip" href="#${slug(c.nombre)}">${esc(c.nombre)} <span class="muted">${c.miniaturas.length}</span></a>`).join(''));
  set('by-client', withThumbs.length ? withThumbs.map((c) => `<section class="block" id="${slug(c.nombre)}">
    <div class="block-head" style="align-items: baseline"><h2 class="display" style="font-size: clamp(36px, 5vw, 56px)">${esc(c.nombre)}</h2>
    <span class="muted">${c.miniaturas.length} ${t('count')}${c.enlace ? ` · <a href="${safeUrl(c.enlace)}" target="_blank" rel="noopener">${t('channel')}</a>` : ''}</span></div>
    ${clientGrid(c)}</section>`).join('')
    : `<section class="block"><div class="grid">${placeholders(3)}</div></section>`);

  // Opiniones de clientes (antes del formulario). Sin opiniones en el CMS, el apartado no sale.
  // Si no hay foto y el nombre coincide con un cliente de "Worked with", se usa su logo.
  const reviews = (d.opiniones || []).filter((o) => pick(o, 'texto'));
  if ($('opiniones')) $('opiniones').hidden = !reviews.length;
  set('reviews', reviews.map((o) => {
    const c = clients.find((x) => x.nombre && x.nombre === o.nombre);
    const src = o.foto || (c && c.logo);
    const ava = src
      ? `<img class="rev-ava" src="${safeUrl(opt(src, 256))}" alt="" loading="lazy">`
      : `<span class="rev-ava" aria-hidden="true">${esc((o.nombre || '?')[0])}</span>`;
    const name = o.enlace ? `<a href="${safeUrl(o.enlace)}" target="_blank" rel="noopener">${esc(o.nombre)}</a>` : esc(o.nombre);
    return `<figure class="review${o.ejemplo ? ' sample' : ''}">${o.ejemplo ? `<span class="tag rev-sample">${t('sample')}</span>` : ''}
      <blockquote><p>${esc(pick(o, 'texto'))}</p></blockquote>
      <figcaption>${ava}<span><b>${name}</b>${pick(o, 'rol') ? `<span class="muted">${esc(pick(o, 'rol'))}</span>` : ''}</span></figcaption></figure>`;
  }).join(''));

  // Contacto: el título; el formulario lo pinta contacte.js en #contact-form.
  set('contact-title', t('contact'));

  // Pie de página: iconos de las redes (las que tengan enlace en el CMS) y el correo.
  const r = d.redes || {};
  const I = (typeof ICONS !== 'undefined' && ICONS) || {};
  const disc = (r.discord || '').replace(/^@/, '');
  const links = [
    d.email && ['mail', `mailto:${d.email}`, d.email],
    r.twitter && ['twitter', r.twitter, 'X / Twitter'],
    disc && ['discord', null, `Discord: ${disc}`],
    r.behance && ['behance', r.behance, 'Behance'],
    r.instagram && ['instagram', r.instagram, 'Instagram'],
    r.youtube && ['youtube', r.youtube, 'YouTube'],
  ].filter(Boolean).map(([k, href, label]) => (href
    ? `<a class="foot-ico" href="${safeUrl(href)}"${k === 'mail' ? ` data-copy="${esc(d.email)}"` : ' target="_blank" rel="noopener"'} aria-label="${esc(label)}" title="${esc(label)}">${I[k] || ''}</a>`
    : `<button type="button" class="foot-ico" data-copy="${esc(disc)}" aria-label="${esc(label)} · ${t('copy')}" title="${esc(label)} · ${t('copy')}">${I[k] || ''}</button>`)).join('');
  set('site-foot', `<div class="wrap foot-in">
    <a class="logo" href="/">pmq</a>
    <nav class="foot-icons" aria-label="${t('social')}">${links}</nav>
    <small>© ${new Date().getFullYear()} Pau Montejano Curiel</small></div>`);
}

if (typeof document !== 'undefined') {
  // Al cerrar "Ver todas" desde abajo, vuelve al título del creador en vez de dejarte perdido.
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d.classList || !d.classList.contains('more') || d.open) return;
    const s = d.closest('section');
    if (s && s.getBoundingClientRect().top < 0) s.scrollIntoView();
  }, true);
  window.addEventListener('storage', (e) => { if (e.key === SB_KEY || e.key === ROLE_KEY) chatFab(); });
  document.addEventListener('compte:canvi', chatFab); // en entrar o sortir des de la finestra d'Accedir
  // Discord no tiene enlace de perfil público: el icono copia el usuario. El correo abre la app de correo y además se copia.
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    const v = b.dataset.copy;
    const done = () => { b.dataset.tip = t('copied') + v; setTimeout(() => { delete b.dataset.tip; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(done, done); else done();
  });
  // Selector de idioma: vuelve a pintar la página en cuanto llegan los datos.
  let data = null;
  if (SL) SL.picker(document.getElementById('lang'), (v) => { lang = v; if (data) render(data); });
  // Si /api/youtube.js falla o tarda más de 4 s, la web sale igual con el orden del panel.
  const timeout = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined;
  const youtube = fetch('/api/youtube.js', { signal: timeout }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([fetch('/content/site.json', { cache: 'no-cache' }).then((r) => r.json()), youtube]).then(([d, y]) => {
    d.yt = y;
    data = d;
    render(d);
  }).finally(() => document.body.classList.add('ready')); // quita la pantalla de carga
}
if (typeof module !== 'undefined') module.exports = { ytId, safeUrl, slug, sortClients };
