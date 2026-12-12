// Carrusel d'opinions de la portada (#reviews), abans del formulari de Contacte.
// Tothom veu les opinions aprovades (public.testimonials, supabase/migrations/20261212130000_opinions.sql).
// Qui té sessió i encara no n'ha enviat cap veu també una targeta buida per deixar-ne una (clients/opinio-form.js).
// Cada usuari només en pot enviar una: després la pot editar des del perfil. Les noves i les editades queden
// pendents fins que Pau les publica, i li arriben al xat de Notificacions i com a push.
// El carrusel passa sol i s'atura amb el ratolí a sobre (o el focus a dins). Supabase només es carrega amb sessió.
import { SUPABASE_URL, SUPABASE_KEY } from '/clients/config.js';
import { currentUser, displayName } from '/clients/compte.js';
import { reviewForm, h, t as ft, lang, STAR } from '/clients/opinio-form.js';

const T = {
  ca: { prev: 'Opinió anterior', next: 'Opinió següent' },
  es: { prev: 'Opinión anterior', next: 'Opinión siguiente' },
  en: { prev: 'Previous review', next: 'Next review' },
};
const t = (k) => (T[lang()] || T.es)[k];
const PREV = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
const NEXT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>';
const AUTO_MS = 5000;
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
let timer = null;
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

function render() {
  clearInterval(timer);
  if (stopResize) stopResize();
  const user = currentUser();
  const slides = list.map(card);
  if (user && !mine) slides.push(formCard(user));
  // Sense opinions publicades i sense targeta per omplir, l'apartat no surt.
  section.hidden = !slides.length;
  if (!slides.length) { box.replaceChildren(); return; }
  const track = h('div', { class: 'rev-track', tabindex: '0', 'aria-label': section.querySelector('h2').textContent }, slides);
  const step = () => track.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0);
  const atEnd = () => track.scrollLeft >= track.scrollWidth - track.clientWidth - 2;
  const move = (dir) => track.scrollBy({ left: dir * step(), behavior: 'smooth' });
  const prev = h('button', { type: 'button', class: 'rev-arrow', 'aria-label': t('prev'), html: PREV, onclick: () => move(-1) });
  const next = h('button', { type: 'button', class: 'rev-arrow', 'aria-label': t('next'), html: NEXT, onclick: () => move(1) });
  const nav = h('div', { class: 'rev-nav' }, prev, next);
  const sync = () => {
    const max = track.scrollWidth - track.clientWidth;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = atEnd();
    nav.hidden = max <= 2;
  };
  track.addEventListener('scroll', sync, { passive: true });
  addEventListener('resize', sync);
  stopResize = () => removeEventListener('resize', sync);
  box.replaceChildren(nav, track);
  requestAnimationFrame(sync);

  // Carrusel automàtic: avança una targeta cada 5 s i, al final, torna al principi.
  // S'atura amb el ratolí a sobre, amb el focus a dins (escrivint a la targeta buida) o amb la pestanya amagada.
  let paused = false;
  const pause = (on) => () => { paused = on; };
  for (const el of [track, nav]) {
    el.addEventListener('mouseenter', pause(true));
    el.addEventListener('mouseleave', () => { paused = track.contains(document.activeElement); });
  }
  track.addEventListener('focusin', pause(true));
  track.addEventListener('focusout', (e) => { if (!track.contains(e.relatedTarget)) paused = track.matches(':hover'); });
  track.addEventListener('touchstart', pause(true), { passive: true });
  track.addEventListener('touchend', () => setTimeout(() => { paused = false; }, AUTO_MS), { passive: true });
  if (!reduced()) {
    timer = setInterval(() => {
      if (paused || document.hidden || track.scrollWidth <= track.clientWidth + 2) return;
      if (atEnd()) track.scrollTo({ left: 0, behavior: 'smooth' });
      else move(1);
    }, AUTO_MS);
  }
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
