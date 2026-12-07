// Función de Vercel (/api/youtube): pide a YouTube la fecha y el título de cada vídeo
// y, para los creadores exclusivos, sus vídeos nuevos. Necesita la variable YOUTUBE_API_KEY en Vercel.
// Vercel la vuelve a crear en cada publicación, así que siempre lee el site.json actual.
const site = require('../content/site.json');

const API = 'https://www.googleapis.com/youtube/v3/';
const ID = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

async function yt(path, params) {
  const r = await fetch(API + path + '?' + new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY }));
  if (!r.ok) throw Object.assign(new Error(`${path} ${r.status}`), { status: r.status });
  return r.json();
}

// youtube.com/@handle o youtube.com/channel/UC...
function channelQuery(url) {
  let m = /youtube\.com\/(@[\w.-]+)/.exec(url || '');
  if (m) return { forHandle: m[1] };
  m = /youtube\.com\/channel\/(UC[\w-]{22})/.exec(url || '');
  return m ? { id: m[1] } : null;
}

// Vídeos largos del canal publicados desde `desde`. La lista UULF solo trae vídeos normales
// (sin Shorts ni directos); si un canal no la tiene, se usan todas sus subidas (UU).
async function newVideos(c) {
  const q = channelQuery(c.enlace);
  if (!q) return [];
  const ch = await yt('channels', { part: 'id', ...q });
  const id = ch.items && ch.items[0] && ch.items[0].id;
  if (!id) return [];
  const desde = c.exclusivo_desde || '';
  const out = [];
  for (const list of ['UULF' + id.slice(2), 'UU' + id.slice(2)]) {
    try {
      let pageToken = '';
      // ponytail: como mucho 500 vídeos por canal; de sobra para un portfolio.
      for (let p = 0; p < 10; p++) {
        const r = await yt('playlistItems', { part: 'contentDetails', playlistId: list, maxResults: 50, pageToken });
        const items = r.items.map((i) => i.contentDetails).filter((x) => x.videoPublishedAt);
        out.push(...items.filter((x) => x.videoPublishedAt >= desde).map((x) => x.videoId));
        if (!r.nextPageToken || items.some((x) => x.videoPublishedAt < desde)) break;
        pageToken = r.nextPageToken;
      }
      return out;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
  }
  return out;
}

module.exports = async (req, res) => {
  if (!process.env.YOUTUBE_API_KEY) return res.status(503).json({ error: 'Falta YOUTUBE_API_KEY en Vercel' });
  try {
    const nuevos = {};
    const ids = new Set();
    for (const c of site.clientes || []) {
      for (const v of c.miniaturas || []) { const m = ID.exec(v.video || ''); if (m) ids.add(m[1]); }
      if (c.exclusivo) {
        nuevos[c.nombre] = await newVideos(c);
        nuevos[c.nombre].forEach((id) => ids.add(id));
      }
    }
    const videos = {};
    const all = [...ids];
    for (let i = 0; i < all.length; i += 50) {
      const r = await yt('videos', { part: 'snippet', id: all.slice(i, i + 50).join(',') });
      for (const v of r.items) videos[v.id] = { fecha: v.snippet.publishedAt, titulo: v.snippet.title };
    }
    // Una hora en caché: YouTube se consulta como mucho una vez por hora.
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.json({ videos, nuevos });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
};
