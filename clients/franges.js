// Funcions pures del calendari setmanal (sense Supabase ni DOM), per poder-les provar amb node.
// Franges (public.calendar_blocks): { day: 'AAAA-MM-DD', start_hour, end_hour (exclusiva), kind: 'off' | 'reply' }.

const pad = (n) => String(n).padStart(2, '0');

// La franja que cobreix aquell dia i hora, o null.
export function blockAt(blocks, day, hr) {
  if (hr == null) return null;
  return blocks.find((b) => b.day === day && b.start_hour <= hr && hr < b.end_hour) || null;
}

// Les franges d'un dia després de marcar les hores from..to (incloses) amb kind (null = treure la marca).
// Les hores que no es toquen conserven el que tenien; les seguides del mateix tipus s'ajunten.
export function rebuildDay(blocks, day, from, to, kind) {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const hours = new Array(24).fill(null);
  for (const x of blocks) if (x.day === day) for (let hr = x.start_hour; hr < x.end_hour; hr++) hours[hr] = x.kind;
  for (let hr = a; hr <= b; hr++) hours[hr] = kind || null;
  const out = [];
  for (let hr = 0; hr < 24; hr++) {
    const k = hours[hr];
    if (!k) continue;
    const last = out[out.length - 1];
    if (last && last.kind === k && last.end_hour === hr) last.end_hour = hr + 1;
    else out.push({ day, start_hour: hr, end_hour: hr + 1, kind: k });
  }
  return out;
}

// Hora nova d'un encàrrec que s'arrossega a una altra hora: es conserven els minuts (17:30 a les 10 → 10:30).
// A la fila "Sense hora" (hr = null), queda sense hora.
export function movedTime(oldTime, hr) {
  if (hr == null) return null;
  const mm = /^\d{2}:(\d{2})/.exec(String(oldTime || ''));
  return `${pad(hr)}:${mm ? mm[1] : '00'}:00`;
}
