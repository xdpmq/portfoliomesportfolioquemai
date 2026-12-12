// Funció "push": envia les notificacions push als dispositius on cada usuari les ha activat.
// - GET: torna la clau pública VAPID (la web la necessita per subscriure's). Si encara no hi ha clau, publicKey és null.
// - POST { table, id }: la criden els triggers de supabase/migrations/20261210090000_notificacions_push.sql.
//   public.push_claim() decideix a qui s'envia; cada avís només surt un cop, així que no cal cap secret per cridar-la.
// - POST { test: true } amb la sessió de l'usuari (Authorization: Bearer …): envia una notificació de prova als seus dispositius.
// Secret necessari (Edge Functions → Secrets): VAPID_PRIVATE_KEY, la clau privada en format JWK (el perfil de l'admin la genera).
// Opcional: VAPID_CONTACT (per defecte https://pmq.cat).
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

type Jwk = { kty: string; crv: string; x: string; y: string; d: string };
function privateKey(): Jwk | null {
  try {
    const k = JSON.parse(Deno.env.get('VAPID_PRIVATE_KEY') || 'null');
    return k && k.d && k.x && k.y ? k : null;
  } catch {
    return null;
  }
}
// La clau pública és el punt (x, y) de la privada: 0x04 || x || y, en base64url.
function publicKey(k: Jwk): string {
  const dec = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const raw = new Uint8Array([4, ...dec(k.x), ...dec(k.y)]);
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Textos (els mateixos que els avisos de dins de la web, clients/xat.js).
const T: Record<string, Record<string, string>> = {
  ca: {
    n_review_new: 'Opinió nova', n_project: 'Projecte nou', n_project_b: 'T’han afegit al projecte', n_review_edit: 'Opinió editada',
    n_status: 'Encàrrec actualitzat', n_new: 'Encàrrec nou', n_request: 'Sol·licitud de client nova', new_msg: 'Missatge nou', file: 'Fitxer',
    pending: 'Pendent', in_progress: 'En curs', review: 'En revisió', delivered: 'Entregat', requested: 'Sol·licitud', rejected: 'Rebutjat',
    thumbnails: 'Miniatures', posters: 'Cartelleria', branding: 'Branding', other: 'Altres',
    delivery: 'Entrega', test_t: 'Notificacions activades', test_b: 'Així t’arribaran els avisos de pmq.',
  },
  es: {
    n_review_new: 'Opinión nueva', n_project: 'Proyecto nuevo', n_project_b: 'Te han añadido al proyecto', n_review_edit: 'Opinión editada',
    n_status: 'Encargo actualizado', n_new: 'Encargo nuevo', n_request: 'Solicitud de cliente nueva', new_msg: 'Mensaje nuevo', file: 'Archivo',
    pending: 'Pendiente', in_progress: 'En curso', review: 'En revisión', delivered: 'Entregado', requested: 'Solicitud', rejected: 'Rechazado',
    thumbnails: 'Miniaturas', posters: 'Cartelería', branding: 'Branding', other: 'Otros',
    delivery: 'Entrega', test_t: 'Notificaciones activadas', test_b: 'Así te llegarán los avisos de pmq.',
  },
  en: {
    n_review_new: 'New review', n_project: 'New project', n_project_b: 'You’ve been added to the project', n_review_edit: 'Review edited',
    n_status: 'Order updated', n_new: 'New order', n_request: 'New client request', new_msg: 'New message', file: 'File',
    pending: 'Pending', in_progress: 'In progress', review: 'In review', delivered: 'Delivered', requested: 'Request', rejected: 'Rejected',
    thumbnails: 'Thumbnails', posters: 'Posters', branding: 'Branding', other: 'Other',
    delivery: 'Delivery', test_t: 'Notifications on', test_b: 'This is how pmq alerts will reach you.',
  },
};

type Row = {
  endpoint: string; p256dh: string; auth: string; lang: string; kind: string;
  project_id: string | null; project: string | null; order_id: string | null;
  data: Record<string, unknown> | null; author: string | null;
};
type Payload = { title: string; body: string; url: string; tag?: string; test?: boolean };

const cut = (s: string, n = 140) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function payloadFor(r: Row, sourceId: string): Payload {
  const t = (k: unknown) => (T[r.lang] || T.ca)[String(k)] ?? String(k ?? '');
  const d = (r.data || {}) as Record<string, any>;
  if (r.kind === 'message') {
    const text = d.body ? String(d.body) : `📎 ${d.file || t('file')}`;
    // Títol: qui l'envia (i a quin projecte); text: el missatge.
    return {
      title: [r.author, r.project].filter(Boolean).join(' · ') || t('new_msg'),
      body: cut(`${d.kind === 'delivery' ? t('delivery') + ' · ' : ''}${text}`),
      url: `/clients/?projecte=${r.project_id}`,
      tag: `xat-${r.project_id}`,
    };
  }
  if (r.kind === 'request') {
    const svcs = Array.isArray(d.services) ? d.services.map(t).join(', ') : '';
    return { title: t('n_request'), body: cut([d.name, svcs].filter(Boolean).join(' · ')), url: '/clients/?notificacions', tag: `req-${sourceId}` };
  }
  if (r.kind === 'review_new' || r.kind === 'review_edit') {
    const stars = '★'.repeat(Number(d.rating) || 0);
    return { title: t('n_' + r.kind), body: cut(`${d.name || ''} ${stars}${d.body ? ' · ' + d.body : ''}`), url: '/clients/?notificacions', tag: `rev-${sourceId}` };
  }
  if (r.kind === 'project_added') {
    return { title: t('n_project'), body: cut(`${t('n_project_b')} «${d.project || r.project || ''}»`), url: `/clients/?projecte=${r.project_id}`, tag: `prj-${r.project_id}` };
  }
  const what = `«${d.title || ''}»${d.project || r.project ? ' · ' + (d.project || r.project) : ''}`;
  const url = r.order_id ? `/clients/?encarrec=${r.order_id}` : '/clients/?notificacions';
  if (r.kind === 'order_new') return { title: t('n_new'), body: cut(what), url, tag: `ord-${r.order_id || sourceId}` };
  return { title: t('n_status'), body: cut(`${what}: ${d.from ? t(d.from) + ' → ' : ''}${t(d.to)}`), url, tag: `ord-${r.order_id || sourceId}` };
}

async function send(k: Jwk, rows: Row[], make: (r: Row) => Payload) {
  if (!rows.length) return 0;
  const alg = { name: 'ECDSA', namedCurve: 'P-256' };
  const vapidKeys = {
    privateKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, d: k.d }, alg, true, ['sign']),
    publicKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x, y: k.y }, alg, true, ['verify']),
  };
  const server = await webpush.ApplicationServer.new({
    contactInformation: Deno.env.get('VAPID_CONTACT') || 'https://pmq.cat',
    vapidKeys,
  });
  let ok = 0;
  await Promise.all(rows.map(async (r) => {
    try {
      await server.subscribe({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } })
        .pushTextMessage(JSON.stringify(make(r)), { urgency: webpush.Urgency.High, ttl: 60 * 60 * 24 });
      ok++;
    } catch (e) {
      const status = e instanceof webpush.PushMessageError ? e.response.status : 0;
      // 404/410: el dispositiu ja no vol notificacions (s'ha desinstal·lat l'app o s'ha tret el permís).
      if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('endpoint', r.endpoint);
      else console.error('push', String(e));
    }
  }));
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const key = privateKey();
  if (req.method === 'GET') return json({ publicKey: key ? publicKey(key) : null });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!key) return json({ error: 'VAPID_PRIVATE_KEY no configurada' }, 503);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return json({ error: 'json' }, 400); }

  // Prova des del perfil: només als dispositius de qui ho demana.
  if (body.test) {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: 'auth' }, 401);
    const { data, error } = await db.from('push_subscriptions').select('endpoint,p256dh,auth,lang').eq('user_id', u.user.id);
    if (error) return json({ error: error.message }, 500);
    const rows = (data || []).map((r) => ({ ...r, kind: 'test', project_id: null, project: null, order_id: null, data: null, author: null }));
    const sent = await send(key, rows, (r) => {
      const t = T[r.lang] || T.ca;
      return { title: t.test_t, body: t.test_b, url: '/clients/perfil.html', tag: 'test', test: true };
    });
    return json({ sent, devices: rows.length });
  }

  const table = String(body.table || '');
  const id = String(body.id || '');
  if (!['notifications', 'project_messages'].includes(table) || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'bad request' }, 400);
  const { data, error } = await db.rpc('push_claim', { src: table, rid: id });
  if (error) { console.error(error); return json({ error: error.message }, 500); }
  const rows = (data || []) as Row[];
  const sent = await send(key, rows, (r) => payloadFor(r, id));
  return json({ sent, devices: rows.length });
});
