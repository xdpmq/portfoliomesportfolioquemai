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

// El camp "Canal" (columna role) sol ser l'adreça d'un canal de YouTube: si ho sembla, surt com a enllaç.
function channel(v) {
  const s = (v || '').trim();
  if (!s) return null;
  const url = /^(https?:\/\/)?([\w-]+\.)*(youtube\.com|youtu\.be)\/\S*$/i.test(s) ? (/^https?:/i.test(s) ? s : 'https://' + s) : null;
  return url ? h('a', { class: 'muted rev-chan', href: url, target: '_blank', rel: 'noopener noreferrer' }, s.replace(/^https?:\/\/(www\.)?/i, ''))
    : h('span', { class: 'muted' }, s);
}

function card(o) {
  const own = mine && o.id === mine.id;
  return h('figure', { class: 'review' + (own ? ' rev-own' : ''), ...(own ? { 'data-own': '' } : {}) },
    own ? h('button', { type: 'button', class: 'rev-edit', 'data-edit': '', 'aria-label': ta('edit'), title: ta('edit'), html: PENCIL }) : null,
    stars(o.rating),
    h('blockquote', null, h('p', null, o.body)),
    h('figcaption', null,
      h('span', { class: 'rev-ava', 'aria-hidden': 'true' }, (o.name || '?').trim()[0] || '?'),
      h('span', null, h('b', null, o.name), channel(o.role))));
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
    // Primer cal que supabase-js hagi recuperat la sessió: si no, la consulta va sense usuari i no troba res.
    const { data: ses } = await sb.auth.getSession();
    if (!ses || !ses.session) { mine = null; return; }
    const { data, error } = await sb.from('testimonials').select('id,name,role,rating,body,approved').eq('user_id', ses.session.user.id).limit(1);
    if (error) throw error;
    mine = (data && data[0]) || null;
    mineFor = user.id;
  } catch (e) { console.error(e); mine = null; }
}

const PX_PER_S = 40;
const TA = {
  ca: { add: 'Afegeix la teva opinió', edit: 'Edita la teva opinió', close: 'Tancar', prev: 'Opinió anterior', next: 'Opinió següent' },
  es: { add: 'Añade tu opinión', edit: 'Edita tu opinión', close: 'Cerrar', prev: 'Opinión anterior', next: 'Opinión siguiente' },
  en: { add: 'Add your review', edit: 'Edit your review', close: 'Close', prev: 'Previous review', next: 'Next review' },
};
const ta = (k) => (TA[lang()] || TA.es)[k];
const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const ARROW_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
const ARROW_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>';
const NUDGE_PX_PER_S = 1600; // velocitat del salt quan es clica una fletxa
const PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// Targeta fosca amb un + i "Afegeix la teva opinió" (només amb sessió i si encara no n'has enviat cap).
// En clicar-la, la cinta s'atura i la targeta s'eixampla amb el formulari a dins.
function addCard() {
  return h('button', { type: 'button', class: 'review rev-add', 'data-add': '' },
    h('span', { class: 'rev-add-plus', html: PLUS }), h('span', { class: 'rev-add-txt' }, ta('add')));
}

// initial: la teva opinió, per editar-la (si no, és una de nova).
function openForm(slot, user, tk, onClose, initial) {
  // La cinta s'atura allà on és i, si cal, llisca fins que el formulari es vegi sencer.
  tk.stopped = true;
  tk.run.classList.add('stopped');
  const close = h('button', { type: 'button', class: 'rev-x', 'aria-label': ta('close'), html: CLOSE, onclick: () => onClose() });
  const form = reviewForm({
    name: displayName(user),
    initial,
    title: initial ? ta('edit') : true,
    cls: 'review rev-new',
    onSave: async (row) => {
      const sb = await sbClient();
      if (initial) {
        // Editar-la la torna a deixar pendent (ho fa la base de dades) i Pau l'ha de tornar a publicar.
        const { error } = await sb.from('testimonials').update(row).eq('id', initial.id);
        if (error) throw error;
        mine = { ...initial, ...row, approved: false };
        list = list.filter((o) => o.id !== initial.id);
      } else {
        const { data, error } = await sb.from('testimonials').insert(row).select('id,name,role,rating,body,approved').single();
        if (error) throw error;
        mine = data;
      }
      mineFor = user.id;
      // Es veu el "Gràcies!" un moment i després la targeta desapareix: només queda la cinta.
      setTimeout(render, 1800);
    },
  });
  form.prepend(close);
  slot.replaceWith(form);
  const m = tk.run.parentElement.getBoundingClientRect();
  const f = form.getBoundingClientRect();
  const pad = Math.min(48, m.width * 0.05);
  let dx = 0;
  if (f.right > m.right - pad) dx = m.right - pad - f.right;
  if (f.left + dx < m.left + pad) dx = m.left + pad - f.left;
  if (dx) {
    tk.run.style.transition = 'transform .45s ease';
    tk.offset += dx;
    tk.apply();
  }
  const first = form.querySelector('input[name="role"]') || form.querySelector('input');
  if (first) first.focus({ preventScroll: true });
}

// Cinta contínua (com la de "Worked with"): les opinions es mouen cap a l'esquerra tota l'estona.
// Es mou amb JavaScript: quan la primera targeta surt del tot per l'esquerra, passa al final de la cua,
// de manera que sempre van seguides i mai queda cap buit. Si n'hi ha poques, es repeteixen fins a omplir l'amplada
// (les repeticions queden ocultes per a lectors de pantalla).
// Amb el ratolí a sobre d'una targeta (o el focus a dins), la cinta s'atura, aquella targeta s'amplia
// i les del costat queden en segon pla.
let tick = null;
function render() {
  if (stopResize) stopResize();
  if (tick) cancelAnimationFrame(tick);
  const user = currentUser();
  const canAdd = !!user && !mine;
  // Sense opinions publicades i sense targeta per afegir-ne, l'apartat no surt.
  section.hidden = !list.length && !canAdd;
  if (section.hidden) { box.replaceChildren(); return; }

  const run = h('div', { class: 'rev-run' });
  const marquee = h('div', { class: 'rev-marquee', role: 'region', 'aria-label': section.querySelector('h2').textContent }, run);
  const still = !list.length || reduced(); // amb només la targeta del +, o amb moviment reduït, no es mou
  const tk = {
    run, offset: 0, stopped: false, hover: false, focus: false, boost: 0,
    apply() { run.style.transform = `translateX(${tk.offset}px)`; },
  };
  const gap = () => parseFloat(getComputedStyle(run).columnGap) || 0;
  const fill = () => {
    run.replaceChildren(...list.map(card), ...(canAdd ? [addCard()] : []));
    tk.offset = 0; tk.stopped = false; run.classList.remove('stopped'); run.style.transition = '';
    tk.apply();
    run.classList.toggle('still', still);
    if (still) return;
    // Repeteix les opinions fins que la cua ocupi l'amplada de la cinta més una targeta de marge.
    const need = () => marquee.clientWidth + (run.firstElementChild ? run.firstElementChild.offsetWidth : 0) + 2 * gap();
    let guard = 0;
    while (run.scrollWidth < need() && guard++ < 30) {
      list.forEach((o) => { const c = card(o); c.setAttribute('aria-hidden', 'true'); run.append(c); });
    }
  };
  let last = 0;
  const step = () => (run.firstElementChild ? run.firstElementChild.offsetWidth + gap() : 0);
  // Fletxes: salta una targeta (boost en píxels; negatiu = cap a l'esquerra, és a dir, la següent).
  tk.nudge = (dir) => { if (!tk.stopped && list.length) tk.boost += -dir * step(); };
  const loop = (now) => {
    const dt = last ? Math.min(now - last, 100) / 1000 : 0;
    last = now;
    if (!still && !tk.stopped) {
      let dx = 0;
      if (tk.boost) {
        const m = Math.min(Math.abs(tk.boost), NUDGE_PX_PER_S * dt) * Math.sign(tk.boost);
        tk.boost -= m;
        if (Math.abs(tk.boost) < 0.5) tk.boost = 0;
        dx = m;
      } else if (!tk.hover && !tk.focus && !document.hidden) dx = -PX_PER_S * dt;
      if (dx) {
        tk.offset += dx;
        // La primera targeta ja ha sortit del tot per l'esquerra: passa al final i es compensa la posició.
        let w = step();
        while (w && -tk.offset >= w) { run.append(run.firstElementChild); tk.offset += w; w = step(); }
        // Cap enrere: l'última passa al davant.
        while (tk.offset > 0 && run.lastElementChild) {
          const lastEl = run.lastElementChild;
          run.prepend(lastEl);
          tk.offset -= lastEl.offsetWidth + gap();
        }
        tk.apply();
      }
    }
    tick = requestAnimationFrame(loop);
  };
  run.addEventListener('mouseover', (e) => { tk.hover = !!e.target.closest('.rev-run > .review'); });
  run.addEventListener('mouseleave', () => { tk.hover = false; });
  marquee.addEventListener('focusin', () => { tk.focus = true; });
  marquee.addEventListener('focusout', (e) => { if (!marquee.contains(e.relatedTarget)) tk.focus = false; });
  run.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add && user) { openForm(add, user, tk, render); return; }
    const ed = e.target.closest('[data-edit]');
    if (ed && user && mine) openForm(ed.closest('.review'), user, tk, render, mine);
  });
  const arrow = (dir) => h('button', {
    type: 'button', class: `rev-arrow rev-arrow-${dir < 0 ? 'l' : 'r'}`, 'aria-label': ta(dir < 0 ? 'prev' : 'next'),
    html: dir < 0 ? ARROW_L : ARROW_R, onclick: () => tk.nudge(dir),
  });
  const wrap = h('div', { class: 'rev-wrap' + (still ? ' still' : '') }, marquee, still ? null : arrow(-1), still ? null : arrow(1));
  box.replaceChildren(wrap);
  requestAnimationFrame(() => { fill(); tick = requestAnimationFrame(loop); });

  // Botó blau a dalt a la dreta, només amb sessió: "+ Afegeix la teva opinió" obre la targeta del formulari;
  // si ja n'has enviat una, "Edita la teva opinió" l'obre ja omplerta (sobre la teva targeta, si és a la cinta).
  const top = document.getElementById('rev-top');
  if (top) {
    // Sense sessió no hi ha botó (replaceChildren(null) escriuria «null» a la pàgina).
    top.replaceChildren(...(user ? [h('button', {
      type: 'button', class: 'btn primary rev-top-btn', html: canAdd ? PLUS : PENCIL,
      onclick: () => {
        if (tk.stopped) return;
        if (canAdd) {
          const add = run.querySelector('[data-add]');
          if (add) openForm(add, user, tk, render);
          return;
        }
        if (!mine) return;
        // La teva targeta, si es veu; si no (pendent de revisió), s'obre al principi de la part visible.
        const m = marquee.getBoundingClientRect();
        const cards = [...run.children];
        const own = cards.find((c) => c.matches('[data-own]') && c.getBoundingClientRect().right > m.left && c.getBoundingClientRect().left < m.right)
          || cards.find((c) => c.getBoundingClientRect().right > m.left);
        if (!own) return;
        let slot = own;
        if (!own.matches('[data-own]')) { slot = h('div'); own.before(slot); }
        openForm(slot, user, tk, render, mine);
      },
    }, ta(canAdd ? 'add' : 'edit'))] : []));
  }
  let lastW = 0;
  const onResize = () => {
    const w = marquee.clientWidth;
    if (Math.abs(w - lastW) > 40 && !tk.stopped) { lastW = w; fill(); }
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
