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

const PX_PER_S = 40;
const TA = {
  ca: { add: 'Afegeix la teva opinió', close: 'Tancar' },
  es: { add: 'Añade tu opinión', close: 'Cerrar' },
  en: { add: 'Add your review', close: 'Close' },
};
const ta = (k) => (TA[lang()] || TA.es)[k];
const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// Targeta fosca amb un + i "Afegeix la teva opinió" (només amb sessió i si encara no n'has enviat cap).
// En clicar-la, la cinta s'atura i la targeta s'eixampla amb el formulari a dins.
function addCard() {
  return h('button', { type: 'button', class: 'review rev-add', 'data-add': '' },
    h('span', { class: 'rev-add-plus', html: PLUS }), h('span', { class: 'rev-add-txt' }, ta('add')));
}

function openForm(slot, user, run, onClose) {
  // Atura la cinta allà on és (guardant la posició de l'animació) per poder-la moure a mà.
  const x = new DOMMatrix(getComputedStyle(run).transform).m41;
  run.classList.add('stopped');
  run.style.animation = 'none';
  run.style.transform = `translateX(${x}px)`;
  const close = h('button', { type: 'button', class: 'rev-x', 'aria-label': ta('close'), html: CLOSE, onclick: () => onClose() });
  const form = reviewForm({
    name: displayName(user),
    cls: 'review rev-new',
    onSave: async (row) => {
      const sb = await sbClient();
      const { data, error } = await sb.from('testimonials').insert(row).select('id').single();
      if (error) throw error;
      mine = data; mineFor = user.id;
      // Es veu el "Gràcies!" un moment i després la targeta desapareix: només queda la cinta.
      setTimeout(render, 1800);
    },
  });
  form.prepend(close);
  slot.replaceWith(form);
  // Si el formulari queda tallat per un costat, la cinta llisca fins que es vegi sencer.
  const m = run.parentElement.getBoundingClientRect();
  const f = form.getBoundingClientRect();
  const pad = Math.min(48, m.width * 0.05);
  let dx = 0;
  if (f.right > m.right - pad) dx = m.right - pad - f.right;
  if (f.left + dx < m.left + pad) dx = m.left + pad - f.left;
  if (dx) {
    run.style.transition = 'transform .45s ease';
    run.style.transform = `translateX(${x + dx}px)`;
  }
  const first = form.querySelector('input[name="role"]') || form.querySelector('input');
  if (first) first.focus({ preventScroll: true });
}

// Cinta contínua (com la de "Worked with"): les opinions es mouen cap a l'esquerra tota l'estona.
// Amb el ratolí a sobre d'una targeta, la cinta s'atura, aquella targeta s'amplia i les del costat queden en segon pla.
// La llista es repeteix fins a omplir l'amplada i després es duplica perquè el bucle no tingui tall
// (la còpia queda oculta per a lectors de pantalla).
function render() {
  if (stopResize) stopResize();
  const user = currentUser();
  const canAdd = !!user && !mine;
  // Sense opinions publicades i sense targeta per afegir-ne, l'apartat no surt.
  section.hidden = !list.length && !canAdd;
  if (section.hidden) { box.replaceChildren(); return; }

  const run = h('div', { class: 'rev-run' });
  const marquee = h('div', { class: 'rev-marquee', role: 'region', 'aria-label': section.querySelector('h2').textContent }, run);
  const still = !list.length || reduced(); // amb només la targeta del +, o amb moviment reduït, no es mou
  const fill = () => {
    const first = h('div', { class: 'rev-set' }, list.map(card), canAdd ? addCard() : null);
    run.replaceChildren(first);
    run.classList.remove('stopped');
    run.style.animation = ''; run.style.transform = ''; run.style.transition = '';
    if (still) { run.classList.add('still'); return; }
    // Repeteix les opinions dins del primer bloc fins que ocupi com a mínim l'amplada de la cinta.
    let guard = 0;
    while (first.scrollWidth < marquee.clientWidth && guard++ < 20) {
      list.forEach((o) => { const c = card(o); c.setAttribute('aria-hidden', 'true'); first.append(c); });
    }
    // Còpia exacta del primer bloc: l'animació el desplaça -50% i el bucle no es nota.
    const copy = first.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    copy.querySelectorAll('button').forEach((b) => { b.tabIndex = -1; });
    run.append(copy);
    run.style.setProperty('--rev-dur', `${Math.max(20, first.getBoundingClientRect().width / PX_PER_S)}s`);
  };
  run.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add && user) openForm(add, user, run, render);
  });
  box.replaceChildren(marquee);
  requestAnimationFrame(fill);
  let lastW = 0;
  const onResize = () => {
    const w = marquee.clientWidth;
    if (Math.abs(w - lastW) > 40 && !run.classList.contains('stopped')) { lastW = w; fill(); }
  };
  addEventListener('resize', onResize);
  stopResize = () => removeEventListener('resize', onResize);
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
