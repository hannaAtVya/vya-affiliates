// Pure functions only: no page, no network. Tested in tests/logic.test.mjs
export const STEPS = [['sent', 'Sent'], ['uploaded', 'Uploaded to Drive'], ['posted', 'Posted'], ['in_ads', 'Used in ads']];
export const TAGS = ['Please confirm', 'Overdue', 'Due soon', 'Needs idea', 'Idea not sent', 'Waiting for video', 'Kit finished', 'Kit likely finished', 'On hold', 'Missing info', 'No date'];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = u => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

const parts = iso => iso.split('-').map(Number);
const utc = iso => { const [y, m, d] = parts(iso); return new Date(Date.UTC(y, m - 1, d)); };
export const fmtDate = (iso, opt = { day: 'numeric', month: 'short' }) => iso ? new Intl.DateTimeFormat('en-GB', { ...opt, timeZone: 'UTC' }).format(utc(iso)) : '';
export const addDays = (iso, n) => { const d = utc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const beirutToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const longDate = iso => {
  if (!iso) return '';
  const f = o => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(utc(iso));
  return `${f({ weekday: 'long' })} ${f({ day: 'numeric' })} ${f({ month: 'long' })}`;
};
export const dueText = r => {
  if (!r.active || r.days_left == null) return '';
  const n = r.days_left;
  return n === 0 ? 'Due today' : n < 0 ? `${-n} day${n === -1 ? '' : 's'} late` : `In ${n} day${n === 1 ? '' : 's'}`;
};

/** Kits come from Shopify. Treatments are those seen in videos or messages; later ones are only estimated. */
export function kitText(r) {
  if (!r.kits) return 'No kit on record';
  const left = r.treatments_total - r.treatments_est, kits = `${r.kits} kit${r.kits === 1 ? '' : 's'}`;
  if (!r.treatments_done) return `${kits}, ${r.treatments_total} treatments, none seen yet`;
  return `${kits}, ${r.treatments_done} of ${r.treatments_total} treatments seen, ${r.treatments_est > r.treatments_done ? 'about ' : ''}${Math.max(0, left)} left`;
}

export function instagramUrl(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (/^https?:/i.test(s)) return safeUrl(s);
  const h = s.replace(/^@/, '').replace(/^(www\.)?instagram\.com\//i, '').replace(/[/?].*$/, '');
  return /^[\w.]+$/.test(h) ? `https://www.instagram.com/${h}/` : '';
}
export function tiktokUrl(v) {
  const s = String(v ?? '').trim(); if (!s) return '';
  if (/^https?:/i.test(s)) return safeUrl(s);
  const h = s.replace(/^(www\.)?tiktok\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
  return /^[\w.]+$/.test(h) ? `https://www.tiktok.com/@${h}` : '';
}
export const normalizePhone = (v, cc = '961') => {
  let s = String(v ?? '').trim(); if (!s) return null;
  s = s.replace(/[^\d+]/g, '').replace(/^00/, '+');
  if (!s.startsWith('+')) s = s.startsWith(cc) && s.length > 9 ? '+' + s : `+${cc}` + s.replace(/^0/, '');
  return /^\+\d{7,15}$/.test(s) ? s : undefined; // undefined = not a valid number
};

/** "Skin" is the everyday name; the database and the messages keep "Anti-Aging" */
export const kitName = p => p === 'Anti-Aging' ? 'Skin' : p;

const count = (s, re) => (s.match(re) || []).length;
export const isArabic = s => count(s, /[\u0621-\u064A]/g) > count(s, /[a-z]/gi);
/** Ideas as lines. Older ideas are one paragraph with Arabic sentences inside: each «Arabic sentence» gets its own line. */
export function ideaLines(text) {
  const s = String(text ?? '').replace(/\r/g, '').trim(); if (!s) return [];
  const lines = s.includes('\n') ? s.split('\n') : s.split(/(«[^»]*[\u0621-\u064A][^»]*»)/).map(x => x.startsWith('«') ? x : x.replace(/^[\s,.;:]+/, ''));
  return lines.map(x => x.trim()).filter((x, i, all) => x || (s.includes('\n') && all[i - 1])).map(x => {
    const head = /^\*([^*]+)\*$/.exec(x), rtl = isArabic(x);
    return { text: head ? head[1] : x, kind: head ? 'head' : !x ? 'gap' : /^[«"“].*[»"”]$/.test(x) ? 'say' : 'line', rtl };
  });
}
/** The same lines for WhatsApp: *bold* titles, and a hidden mark so Arabic lines always read from the right */
export const ideaText = text => ideaLines(text).map(l => l.kind === 'head' ? `*${l.text}*` : (l.rtl ? '\u200F' : '') + l.text).join('\n');

export function fillTemplate(tpl, r) {
  const v = {
    name: (r.name || '').split(/\s+/)[0], product: r.product === 'Hair' ? 'Hair kit' : 'Anti-Aging kit',
    idea: ideaText(r.script || r.summary) || r.reference_url || '', code: r.code || 'coming soon',
    due: longDate(r.next_due), folder: r.drive_folder || '(link coming soon)',
  };
  return String(tpl || '').replace(/\{(name|product|idea|code|due|folder)\}/g, (_, k) => v[k]);
}
export const whatsappUrl = (phone, text) => phone ? `https://wa.me/${phone.replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}` : '';

const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const matches = (q, ...fields) => { const hay = fold(fields.join(' ')); return fold(q).split(/\s+/).filter(Boolean).every(w => hay.includes(w)); };

export function filterBoard(rows, { q = '', tags = [], product = '', sort = 'due' } = {}) {
  const out = rows.filter(r => (!product || r.product === product) && tags.every(t => r.tags.includes(t)) &&
    matches(q, r.name, r.product, kitName(r.product), r.instagram, r.whatsapp, r.code, r.angle, r.script, r.summary, r.status));
  const by = {
    due: (a, b) => (b.active - a.active) || (a.next_due || '9999').localeCompare(b.next_due || '9999') || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name) || a.product.localeCompare(b.product),
    last: (a, b) => (b.last_video || '').localeCompare(a.last_video || '') || a.name.localeCompare(b.name),
  };
  return out.sort(by[sort] || by.due);
}
export const countTags = rows => Object.fromEntries(TAGS.map(t => [t, rows.filter(r => r.tags.includes(t)).length]));

export function todayGroups(rows) {
  const act = rows.filter(r => r.active), has = t => r => r.tags.includes(t);
  return [
    ['Please confirm', 'Claude found a likely match but was not sure', act.filter(has('Please confirm'))],
    ['Remind today', 'The idea was sent and the video is due', act.filter(r => r.remind_today)],
    ['Send the idea', 'An idea is ready but not sent yet', act.filter(has('Idea not sent'))],
    ['Needs an idea', 'No idea is waiting for this affiliate', act.filter(has('Needs idea'))],
  ].map(([title, hint, list]) => ({ title, hint, rows: filterBoard(list) }));
}
// Only the fields that really changed, so two people editing never overwrite each other's other fields
export const changed = (before, after) => Object.fromEntries(Object.entries(after).filter(([k, v]) => (before?.[k] ?? null) !== (v ?? null)).map(([k, v]) => [k, v ?? null]));
const HIDE = new Set(['updated_at', 'created_at', 'id']);
export function describeChange(a) {
  const what = { affiliates: 'Profile', tracks: 'Plan', ideas: 'Idea', videos: 'Video', settings: 'Setting', ads: 'Ad' }[a.table_name] || a.table_name;
  if (a.action === 'insert') return `${what} added`;
  if (a.action === 'delete') return `${what} deleted`;
  const keys = Object.keys(a.new || {}).filter(k => !HIDE.has(k) && JSON.stringify(a.old?.[k]) !== JSON.stringify(a.new[k]));
  return `${what} changed: ${keys.map(k => k.replace(/_/g, ' ')).join(', ')}`;
}

/** Timeline groups. By due date or name: one entry per person. By kit: one group per kit, each by due date. On hold last. */
export function timelineGroups(board, { product = '', sort = 'due' } = {}) {
  const key = r => (r.active ? '0' : '1') + (r.next_due || '9999'), rows = board.filter(r => !product || r.product === product);
  const people = list => {
    const by = new Map(); for (const r of list) by.set(r.affiliate_id, [...(by.get(r.affiliate_id) || []), r]);
    return [...by.values()].map(g => ({ name: g[0].name, rows: g.sort((a, b) => key(a).localeCompare(key(b))) }))
      .sort((a, b) => (sort === 'name' ? 0 : key(a.rows[0]).localeCompare(key(b.rows[0]))) || a.name.localeCompare(b.name));
  };
  if (sort !== 'skin' && sort !== 'hair') return rows.length ? [{ title: '', people: people(rows) }] : [];
  return (sort === 'skin' ? ['Anti-Aging', 'Hair'] : ['Hair', 'Anti-Aging']).map(p => ({ title: kitName(p), people: people(rows.filter(r => r.product === p)) })).filter(g => g.people.length);
}
/** Days shown: 6 weeks back and 3 ahead, or back to the kit and first video (at most half a year) when `since` is older */
export function timeWindow(today, since) {
  const floor = addDays(today, -182), want = !since || since < floor ? (since ? floor : addDays(today, -42)) : since;
  const weeks = Math.max(6, Math.ceil((Date.parse(today) - Date.parse(want)) / 6048e5)), step = weeks > 12 ? 4 : weeks > 6 ? 2 : 1;
  const from = addDays(today, -7 * weeks), span = 7 * weeks + 21, ticks = [];
  for (let d = -Math.floor(weeks / step) * step; d <= 3; d += step) ticks.push(addDays(today, 7 * d));
  return { from, ticks, at: d => Math.min(99, Math.max(1, (Date.parse(d) - Date.parse(from)) / 864e5 / span * 100)) };
}
