// Avisos en directe de l'àrea de clients: un toast a baix a l'esquerra, un so curt i, si la pestanya
// no és visible i el navegador ho permet, una notificació del sistema.
// L'usen xat.js (missatges nous) i projectes.js (encàrrecs nous).

const KEY = 'avisos:so';
const VOL_KEY = 'avisos:volum';
// Volum de 0 a 2 (0 % a 200 %). 1 és el volum per defecte, el triple de l'antic (pic 0,18 → 0,54).
const BASE = 0.54;
export const VOL_MAX = 2;
let ctx = null;
let out = null;
let box = null;
const baseTitle = () => document.title.replace(/^\(\d+\)\s*/, '');

export const soundOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } };
export function setSound(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
  if (on) { unlock(); ding(); }
  // Aprofitem el clic per demanar permís per a les notificacions del sistema.
  if (on && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

// Volum de les notificacions de cada usuari: es desa a les metadades del compte (user_metadata.notif_volume)
// perquè el segueixi a qualsevol dispositiu, i es copia a localStorage per poder sonar sense esperar la xarxa.
const clampVol = (v) => Math.min(VOL_MAX, Math.max(0, Number.isFinite(+v) ? +v : 1));
export function volume() {
  try { const v = localStorage.getItem(VOL_KEY); return v === null ? 1 : clampVol(v); } catch (e) { return 1; }
}
export function setVolume(v) {
  try { localStorage.setItem(VOL_KEY, String(clampVol(v))); } catch (e) {}
}
// Quan hi ha sessió, agafem el volum del compte (si n'ha triat un).
const fromUser = (u) => { const v = u?.user_metadata?.notif_volume; if (v !== undefined && v !== null) setVolume(v); };
import('./supabase.js').then(({ sb }) => {
  sb.auth.getSession().then(({ data }) => fromUser(data.session?.user)).catch(() => {});
  sb.auth.onAuthStateChange((_e, s) => fromUser(s?.user));
}).catch(() => {});

// Els navegadors només deixen sonar després d'un gest de l'usuari: el primer clic desbloqueja l'àudio.
function unlock() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    if (!out) {
      // Limitador a la sortida: per sobre del 100 % el so puja sense que la suma de les dues notes saturi.
      out = ctx.createDynamicsCompressor();
      out.threshold.value = -3;
      out.knee.value = 0;
      out.ratio.value = 20;
      out.attack.value = 0.002;
      out.release.value = 0.1;
      out.connect(ctx.destination);
    }
  } catch (e) { ctx = null; out = null; }
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlock, { once: true, capture: true });
  document.addEventListener('keydown', unlock, { once: true, capture: true });
}

// Dues notes curtes (ding-dong suau), fetes amb WebAudio: no cal cap fitxer de so.
// force: el botó de prova del perfil sona encara que la campaneta del xat estigui silenciada.
export function ding({ force = false, vol = volume() } = {}) {
  if (force) {
    unlock();
    if (ctx && ctx.state !== 'running') { ctx.resume().then(() => ctx.state === 'running' && ding({ force, vol })).catch(() => {}); return; }
  }
  if ((!force && !soundOn()) || !ctx || ctx.state !== 'running') return;
  const peak = BASE * clampVol(vol);
  if (peak < 0.001) return;
  const now = ctx.currentTime;
  [[880, 0], [1318.5, 0.12]].forEach(([f, at]) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, now + at);
    g.gain.exponentialRampToValueAtTime(peak, now + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.35);
    o.connect(g).connect(out);
    o.start(now + at);
    o.stop(now + at + 0.4);
  });
}

// Comptador de no llegits al títol de la pestanya: "(3) Área de clientes · pmq".
export function setBadge(n) {
  document.title = (n > 0 ? `(${n > 99 ? '99+' : n}) ` : '') + baseTitle();
}

function container() {
  if (box && box.isConnected) return box;
  box = document.createElement('div');
  box.className = 'av-box';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  document.body.append(box);
  return box;
}

/**
 * Mostra un avís.
 * @param {{ title: string, body?: string, icon?: string, color?: string, onclick?: () => void, sound?: boolean }} a
 */
export function notify({ title, body = '', icon = '', color = '', onclick = null, sound = true }) {
  if (sound) ding();
  const el = document.createElement(onclick ? 'button' : 'div');
  el.className = 'av';
  if (onclick) el.type = 'button';
  if (color) el.style.setProperty('--c', color);
  const ic = document.createElement('span');
  ic.className = 'av-ic';
  ic.textContent = icon || '•';
  const txt = document.createElement('span');
  txt.className = 'av-txt';
  const b = document.createElement('b');
  b.textContent = title;
  const p = document.createElement('span');
  p.textContent = body.length > 120 ? body.slice(0, 117) + '…' : body;
  txt.append(b, p);
  el.append(ic, txt);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  el.addEventListener('click', () => { close(); if (onclick) onclick(); });
  const c = container();
  c.append(el);
  while (c.children.length > 4) c.firstElementChild.remove();
  setTimeout(close, 7000);

  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification(title, { body, tag: title });
      n.onclick = () => { window.focus(); n.close(); if (onclick) onclick(); };
    } catch (e) {}
  }
}
