// Cinta d'opinions de la portada (#reviews), abans del formulari de Contacte.
// Tothom veu les opinions aprovades (public.testimonials, supabase/migrations/20261212130000_opinions.sql).
// Qui té sessió i encara no n'ha enviat cap veu també una targeta buida per deixar-ne una (clients/opinio-form.js).
// Cada usuari només en pot enviar una: després la pot editar des del perfil. Les noves i les editades queden
// pendents fins que Pau les publica, i li arriben al xat de Notificacions i com a push.
// La cinta es mou sola i s'atura amb el ratolí a sobre (o el focus a dins). Supabase només es carrega amb sessió.
import { SUPABASE_URL, SUPABASE_KEY } from '/clients/config.js';
import { currentUser, displayName } from '/clients/compte.js';
import { reviewForm, h, t as ft, lang, STAR } from '/clients/opinio-form.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const stars = (n) => h('span', { class: 'rev-stars', role: 'img', 'aria-label': ft('stars')(n) },
  [1, 2, 3, 4, 5].map((i) => h('span', { class: i <= n ? 'on' : '', html: STAR })));

function card(o) {
  return h('figure', { class: 'review' },
    stars(o.rating),
    h('blockquote', null, h('p', null, o.body)),
    h('figcaption', null,
      h('span', { class: 'rev-ava', 'aria-hidden': 'true' }, (o.name || '?').trim()[0] || '?'),
      h('span', null, h('b', null, o.name), o.role ? h('span', { class: 'muted' }, o.role) : null)));
}

let list = [];
let mine = null;      // la teva opinió (si ja n'has enviat una), o null
let mineFor = null;   // usuari per al qual s'ha mirat
const box = document.getElementById('reviews');
const section = document.getElementById('opiniones');
let stopResize = null;

async function sbClient() { return (await import('/clients/supabase.js')).sb; }

// Amb sessió: mira si ja n'has enviat una (llavors no surt la targeta buida).
async function loadMine(user) {
  if (!user) { mine = null; mineFor = null; return; }
  if (mineFor === user.id) return;
  try {
    const sb = await sbClient();
    const { data, error } = await sb.from('testimonials').select('id').eq('user_id', user.id).limit(1);
    if (error) throw error;
    mine = (data && data[0]) || null;
    mineFor = user.id;
  } catch (e) { console.error(e); mine = null; }
}

function formCard(user) {
  return reviewForm({
    name: displayName(user),
    cls: 'review rev-new',
    onSave: async (row) => {
      const sb = await sbClient();
      const { data, error } = await sb.from('testimonials').insert(row).select('id').single();
      if (error) throw error;
      mine = data; mineFor = user.id;
      // Es veu el "Gràcies!" un moment i després la targeta desapareix: només queda el carrusel.
      setTimeout(render, 1800);
    },
  });
}

// Cinta contínua (com la de "Worked with"): les opinions es mouen cap a l'esquerra tota l'estona i
// s'aturen amb el ratolí a sobre o el focus a dins. La llista es repeteix fins a omplir l'amplada,
// i després es duplica perquè el bucle no tingui tall; les còpies queden ocultes per a lectors de pantalla.
// La targeta buida (amb sessió) no es mou: queda fixa al costat de la cinta (a sota, al mòbil).
const PX_PER_S = 40;

function render() {
  if (stopResize) stopResize();
  const user = currentUser();
  const form = user && !mine ? formCard(user) : null;
  // Sense opinions publicades i sense targeta per omplir, l'apartat no surt.
  section.hidden = !list.length && !form;
  if (section.hidden) { box.replaceChildren(); return; }
  const parts = [];
  if (list.length) {
    const run = h('div', { class: 'rev-run' });
    const marquee = h('div', { class: 'rev-marquee', role: 'region', 'aria-label': section.querySelector('h2').textContent }, run);
    parts.push(marquee);
    const fill = () => {
      run.replaceChildren(h('div', { class: 'rev-set' }, list.map(card)));
      if (reduced()) { run.style.animation = 'none'; return; }
      // Repeteix la llista dins del primer bloc fins que ocupi com a mínim l'amplada de la cinta.
      const first = run.firstElementChild;
      let guard = 0;
      while (first.scrollWidth < marquee.clientWidth && guard++ < 20) {
        list.forEach((o) => { const c = card(o); c.setAttribute('aria-hidden', 'true'); first.append(c); });
      }
      // Còpia exacta del primer bloc: l'animació el desplaça -50% i el bucle no es nota.
      const copy = first.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      run.append(copy);
      const w = first.getBoundingClientRect().width;
      run.style.setProperty('--rev-dur', `${Math.max(20, w / PX_PER_S)}s`);
    };
    requestAnimationFrame(fill);
    let lastW = 0;
    const onResize = () => { const w = marquee.clientWidth; if (Math.abs(w - lastW) > 40) { lastW = w; fill(); } };
    addEventListener('resize', onResize);
    stopResize = () => removeEventListener('resize', onResize);
  }
  if (form) parts.push(h('div', { class: 'rev-side' }, form));
  box.classList.toggle('with-form', !!form && !!list.length);
  box.replaceChildren(...parts);
}

async function load() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/testimonials?select=id,name,role,rating,body,created_at&order=created_at.desc&limit=50`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    const d = r.ok ? await r.json() : null;
    if (Array.isArray(d)) list = d;
  } catch (e) { console.error(e); }
  await loadMine(currentUser());
  render();
}

if (box && section) {
  section.hidden = true;
  load();
  document.addEventListener('lang:canvi', render);
  // En entrar o sortir des de la finestra d'Accedir
  document.addEventListener('compte:canvi', async () => { await loadMine(currentUser()); render(); });
}
