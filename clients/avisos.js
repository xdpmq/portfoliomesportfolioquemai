// Avisos en directe de l'àrea de clients: un toast a baix a l'esquerra, un so curt i, si la pestanya
// no és visible i el navegador ho permet, una notificació del sistema.
// L'usen xat.js (missatges nous) i projectes.js (encàrrecs nous).

const KEY = 'avisos:so';
let ctx = null;
let box = null;
const baseTitle = () => document.title.replace(/^\(\d+\)\s*/, '');

export const soundOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } };
export function setSound(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
  if (on) { unlock(); ding(); }
  // Aprofitem el clic per demanar permís per a les notificacions del sistema.
  if (on && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

// Els navegadors només deixen sonar després d'un gest de l'usuari: el primer clic desbloqueja l'àudio.
function unlock() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { ctx = null; }
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlock, { once: true, capture: true });
  document.addEventListener('keydown', unlock, { once: true, capture: true });
}

// Dues notes curtes (ding-dong suau), fetes amb WebAudio: no cal cap fitxer de so.
export function ding() {
  if (!soundOn() || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  [[880, 0], [1318.5, 0.12]].forEach(([f, at]) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, now + at);
    g.gain.exponentialRampToValueAtTime(0.18, now + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start(now + at);
    o.stop(now + at + 0.4);
  });
}

// Comptador de no llegits al títol de la pestanya: "(3) Área de clientes · PMQRIEL".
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
