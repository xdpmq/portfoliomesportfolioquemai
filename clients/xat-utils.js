// Funcions pures del xat (sense Supabase ni DOM), per poder-les provar amb node.

export const MAX_FILE = 50 * 1024 * 1024; // igual que el límit del bucket 'project-files'

// Nom de fitxer segur per a Storage: sense accents, espais ni caràcters estranys.
export function safeName(name) {
  const clean = String(name || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+\./g, '.')
    .replace(/^[-.]+|-+$/g, '')
    .slice(-80);
  return clean || 'fitxer';
}

// <project_id>/<aleatori>-<nom>: la primera carpeta és la que miren les polítiques de Storage.
export function filePath(projectId, name, rand = crypto.randomUUID()) {
  return `${projectId}/${rand}-${safeName(name)}`;
}

export function isImage(f) {
  return /^image\//.test((f && f.type) || '') || /\.(png|jpe?g|gif|webp|avif)$/i.test((f && f.name) || '');
}

export function fmtSize(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

// Afegeix o substitueix un missatge (arriba per temps real o en recarregar) i manté l'ordre per data.
export function upsertMessage(list, m) {
  const out = list.filter((x) => x.id !== m.id);
  out.push(m);
  return out.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

// Tipus del missatge segons qui l'envia i què porta.
export function messageKind({ isAdmin, delivery, files }) {
  if (delivery && isAdmin && files.length) return 'delivery';
  return files.length ? 'reference' : 'text';
}
