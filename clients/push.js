// Notificacions push: activar-les i desactivar-les en aquest dispositiu (perfil) i mantenir-ne la subscripció al dia.
// La subscripció es desa a public.push_subscriptions (supabase/migrations/20261210090000_notificacions_push.sql)
// i la funció de Supabase "push" (supabase/functions/push) és qui envia els avisos.
import { sb, SUPABASE_URL } from './supabase.js';

const FN = `${SUPABASE_URL}/functions/v1/push`;
const lang = () => (window.SiteLang && SiteLang.get ? SiteLang.get() : document.documentElement.lang || 'ca');

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// 'unsupported' | 'ios-install' (a l'iPhone cal afegir la web a la pantalla d'inici) | 'denied' | 'off' | 'on'
export async function status() {
  if (!supported()) return isIOS() && !installed() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

// Clau pública VAPID (la dona la funció "push"). null si encara no s'ha configurat.
export async function vapidKey() {
  const r = await fetch(FN, { method: 'GET' });
  if (!r.ok) throw new Error(`push ${r.status}`);
  return (await r.json()).publicKey || null;
}

const b64 = (s) => {
  const p = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};
const toB64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function save(sub) {
  const j = sub.toJSON();
  const { error } = await sb.rpc('save_push_subscription', {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_lang: lang(), p_user_agent: navigator.userAgent,
  });
  if (error) throw error;
}

// S'ha de cridar des d'un clic (l'iPhone només deixa demanar permís així).
export async function enable() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const key = await vapidKey();
  if (!key) throw Object.assign(new Error('no-key'), { code: 'no-key' });
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // Si la subscripció és d'una clau antiga, se'n fa una de nova.
  if (sub && sub.options.applicationServerKey && toB64u(sub.options.applicationServerKey) !== key) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
  await save(sub);
  return 'on';
}

export async function disable() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return 'off';
  await sb.rpc('delete_push_subscription', { p_endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
  return 'off';
}

// Envia una notificació de prova als dispositius de l'usuari. Torna quants l'han rebuda.
export async function test() {
  const { data } = await sb.auth.getSession();
  const r = await fetch(FN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` },
    body: JSON.stringify({ test: true }),
  });
  if (!r.ok) throw new Error(`push ${r.status}`);
  return (await r.json()).sent || 0;
}

// Només l'admin, un cop: genera al navegador la clau privada VAPID que s'ha de desar com a secret a Supabase.
// No surt d'aquest dispositiu fins que la copies.
export async function newVapidKey() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const j = await crypto.subtle.exportKey('jwk', kp.privateKey);
  return JSON.stringify({ kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d });
}

// En entrar a l'àrea amb les notificacions ja activades: es torna a desar la subscripció
// (pot haver canviat d'usuari, d'idioma o el navegador l'ha renovada).
if (typeof document !== 'undefined') {
  document.addEventListener('area:ready', async () => {
    try {
      if (!supported() || Notification.permission !== 'granted') return;
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = reg && (await reg.pushManager.getSubscription());
      if (sub) await save(sub);
    } catch (e) { console.warn(e); }
  });
}
