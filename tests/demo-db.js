// In-memory stand-in for the database, with made-up people. Only ever loaded on localhost with ?demo
import { addDays, beirutToday } from '../js/logic.js';
const day = beirutToday(), D = n => addDays(day, n), clone = x => JSON.parse(JSON.stringify(x));
function sample() {
  const people = [['Maya Example', 'Anti-Aging', -30, -5, 1], ['Rana Sample', 'Hair', -16, null, 1], ['Nour Test', 'Anti-Aging', -12, null, 0], ['Karim Demo', 'Hair', -20, -2, 1], ['Yara Placeholder', 'Anti-Aging', -14, null, 1], ['Sami Pause', 'Hair', -40, null, 0]];
  const s = { affiliates: [], tracks: [], ideas: [], videos: [], settings: [
    ['cadence_days', 'Video every (days)', '14'], ['first_video_days', 'First video due after kit (days)', '14'], ['due_soon_days', 'Due soon (days before)', '3'], ['remind_before_days', 'First reminder (days before)', '3'], ['remind_after_days', 'Last reminder (days after)', '3'],
    ['treatments_per_kit', 'Treatments in one kit', '3'], ['treatment_every_days', 'One treatment every (days)', '14'],
    ['message_template', 'Message template', 'Hi {name}\n\nYour idea ({product}):\n\n{idea}\n\nYour code: {code}\nPlease post by {due}.\nUpload: {folder}'], ['reminder_template', 'Reminder message', 'Hi {name}, a reminder about your {product} video, planned for {due}.']].map(([key, label, value]) => ({ key, label, value, notes: null })) };
  people.forEach(([name, product, kit, last, sent], k) => {
    const id = k + 1; s.affiliates.push({ id, name, instagram: k === 2 ? null : 'https://www.instagram.com/example/', whatsapp: k === 3 ? null : `+96170000${100 + k}`, code: k === 1 ? null : name.split(' ')[0].toUpperCase(), kind: k === 4 ? 'customer' : 'ambassador', kind_note: null, drive_folder: 'https://drive.google.com/drive/folders/example', partnership_ok: null, notes: null, archived: false });
    s.tracks.push({ id, affiliate_id: id, product, kit_order: `#${1000 + k}`, kit_date: D(kit), contacted: true, contacted_on: D(kit), active: k !== 5, due_override: null, snooze_until: null, last_reminded_on: null, notes: 'Sample note', kits: k === 3 ? 2 : 1, treatments_done: [3, 2, 0, 2, 1, 0][k], treatments_on: [D(-5), D(-15), null, D(-2), D(-1), null][k] });
    if (k !== 4) s.ideas.push({ id, track_id: id, state: 'open', script: `Open on your result, then your 5-minute routine. «جرّبوها مع الكود» (${name})`, summary: null, angle: 'routine', given_on: D(-3), sent: !!sent, sent_on: sent ? D(-2) : null, sent_by: sent ? 'claude' : null, confirm_note: k === 1 ? 'A new file in the Drive folder could be this video.' : null, confirm_step: k === 1 ? 'uploaded' : null, confirm_proof: k === 1 ? 'https://drive.google.com/file/d/example/view' : null, confirm_on: k === 1 ? D(-1) : null });
    if (last) { s.ideas.push({ id: 100 + id, track_id: id, state: 'done', summary: 'First use reel', given_on: D(last - 10), posted: true, posted_on: D(last), posted_by: 'sheet', posted_proof: 'https://www.instagram.com/p/example/' }); s.videos.push({ id, affiliate_id: id, products: [product], idea_id: 100 + id, video_date: D(last), where_posted: 'Instagram', instagram_url: 'https://www.instagram.com/p/example/', results: '<b>not bold</b> Good hook', counts_for_cycle: true }); }
  });
  // One made-up person in Syria: no code, own message, kept apart from Lebanon
  s.affiliates.push({ id: 7, name: 'Salma Syria', instagram: '@example', whatsapp: '+963900000107', code: null, kind: 'ambassador', kind_note: null, drive_folder: null, partnership_ok: null, notes: null, archived: false, market: 'syria' });
  s.tracks.push({ id: 7, affiliate_id: 7, product: 'Anti-Aging', kit_order: 'SY-1', kit_date: D(-3), contacted: true, contacted_on: D(-4), active: true, due_override: null, snooze_until: null, last_reminded_on: null, notes: null, kits: 1, treatments_done: 0, treatments_on: null });
  s.ideas.push({ id: 7, track_id: 7, state: 'open', script: 'Syria idea', summary: null, angle: 'routine', given_on: D(-1), sent: false });
  s.settings.push({ key: 'message_template_syria', label: 'Syria message', value: 'Marhaba {name}\n\n{idea}\n\nPlease post by {due}.', notes: null });
  return s;
}
export async function demoDb() {
  let s = sample(), next = 1000, log = [], signedIn = true, hear = () => {};
  if (new URLSearchParams(location.search).get('demo') === 'local') s = await (await fetch('local/data.json')).json(); // private preview, never in the repo
  const num = k => +s.settings.find(x => x.key === k).value, key = t => t === 'settings' ? 'key' : 'id', find = (t, id) => s[t].find(x => x[key(t)] === id);
  const note = (table_name, row_id, action, old, now) => log.unshift({ id: ++next, at: new Date().toISOString(), actor: 'you', table_name, row_id: String(row_id), action, old, new: now, undone: false });
  const ins = (t, r) => { const n = { id: ++next, ...(t === 'tracks' ? { active: true, kits: 1, treatments_done: 0, treatments_on: null } : t === 'affiliates' ? { archived: false, market: 'lebanon' } : {}), ...r }; s[t].push(n); note(t, n.id, 'insert', null, clone(n)); return n; };
  const upd = (t, id, p) => { const r = find(t, id), o = clone(r); Object.assign(r, p); note(t, id, 'update', o, clone(r)); };
  const board = () => s.tracks.flatMap(t => {
    const a = s.affiliates.find(x => x.id === t.affiliate_id); if (a.archived) return [];
    const last = s.videos.filter(v => v.affiliate_id === a.id && v.products.includes(t.product) && v.counts_for_cycle).map(v => v.video_date).sort().pop() || null, i = s.ideas.find(x => x.track_id === t.id && x.state === 'open') || {};
    const nd = t.due_override || (last ? addDays(last, num('cadence_days')) : t.kit_date ? addDays(t.kit_date, num('first_video_days')) : null), left = nd ? Math.round((Date.parse(nd) - Date.parse(day)) / 864e5) : null;
    const status = !t.active ? 'On hold' : !nd ? 'No date' : left < 0 ? 'Overdue' : left <= num('due_soon_days') ? 'Due soon' : 'On track';
    const stage = nd && [addDays(nd, num('remind_after_days')), nd, addDays(nd, -num('remind_before_days'))].find(x => day >= x);
    const total = t.kits * num('treatments_per_kit'), est = t.treatments_done && t.treatments_on ? Math.max(t.treatments_done, Math.min(total, t.treatments_done + Math.max(0, Math.floor((Date.parse(day) - Date.parse(t.treatments_on)) / 864e5 / num('treatment_every_days'))))) : t.treatments_done;
    return [{ treatments_total: total, treatments_est: est, ...a, ...t, track_id: t.id, affiliate_id: a.id, last_video: last, next_due: nd, days_left: left, status, today: day, idea_id: i.id ?? null, script: i.script, summary: i.summary, reference_url: i.reference_url, angle: i.angle, sent: !!i.sent, uploaded: !!i.uploaded, posted: !!i.posted, confirm_note: i.confirm_note ?? null,
      remind_today: !!(t.active && i.sent && !i.uploaded && !i.posted && stage && (!t.last_reminded_on || t.last_reminded_on < stage) && (!t.snooze_until || t.snooze_until <= day)),
      tags: [!i.id ? 'Needs idea' : !i.sent ? 'Idea not sent' : 'Waiting for video', status !== 'On track' && status, i.confirm_note && 'Please confirm', total > 0 && (t.treatments_done >= total ? 'Kit finished' : est >= total && 'Kit likely finished'), (!a.instagram || !a.whatsapp || (!a.code && a.market !== 'syria')) && 'Missing info'].filter(Boolean) }];
  });
  return {
    user: async () => signedIn ? { id: 'demo' } : null, onAuth: f => { hear = f; }, signIn: async () => {}, verify: async (e, code) => { if (code !== '123456') throw new Error('Token has expired or is invalid'); signedIn = true; hear('SIGNED_IN'); }, signOut: async () => { signedIn = false; hear('SIGNED_OUT'); },
    load: async () => clone({ ...s, board: board() }), activity: async () => clone(log),
    insert: async (t, r) => clone(ins(t, r)), update: async (t, ids, p) => { for (const id of [].concat(ids)) upd(t, id, p); },
    remove: async (t, id) => { note(t, id, 'delete', clone(find(t, id)), null); s[t] = s[t].filter(x => x.id !== id); },
    setIdea: async p => { const o = s.ideas.find(i => i.track_id === p.p_track && i.state === 'open'); if (o) upd('ideas', o.id, p.p_keep ? { state: 'suggested', moved_on: day } : { state: 'replaced' }); ins('ideas', { track_id: p.p_track, state: 'open', script: p.p_script, summary: p.p_summary, angle: p.p_angle, campaign: p.p_campaign, reference_url: p.p_url, given_on: day }); },
    logOther: async p => {
      const t = find('tracks', p.p_track), products = p.p_both ? ['Anti-Aging', 'Hair'] : [t.product], same = s.videos.find(v => v.affiliate_id === t.affiliate_id && [['instagram_url', p.p_instagram], ['tiktok_url', p.p_tiktok], ['drive_url', p.p_drive]].some(([k, u]) => u && v[k] === u)); if (same) return same.id;
      const v = ins('videos', { affiliate_id: t.affiliate_id, products, idea_id: null, video_date: p.p_on, where_posted: [p.p_instagram && 'Instagram', p.p_tiktok && 'TikTok', p.p_drive && 'Drive'].filter(Boolean).join(' + ') || null, instagram_url: p.p_instagram, tiktok_url: p.p_tiktok, drive_url: p.p_drive, description: p.p_description, matches_idea: 'No', counts_for_cycle: true });
      for (const k of s.tracks.filter(k => k.affiliate_id === t.affiliate_id && products.includes(k.product))) for (const i of s.ideas.filter(i => i.track_id === k.id && i.state === 'open' && (!i.given_on || i.given_on <= p.p_on))) upd('ideas', i.id, { moved_on: p.p_on });
      for (const k of s.tracks.filter(k => k.affiliate_id === t.affiliate_id && products.includes(k.product) && k.due_override && k.due_override <= addDays(p.p_on, num('cadence_days')))) upd('tracks', k.id, { due_override: null });
      return v.id;
    },
    markStep: async ({ p_idea, p_step: k, p_done = true, p_on, p_proof }) => {
      const i = find('ideas', p_idea), t = find('tracks', i.track_id), film = k === 'uploaded' || k === 'posted', url = k === 'posted' ? 'instagram_url' : 'drive_url';
      upd('ideas', p_idea, { [k]: p_done, [k + '_on']: p_done ? p_on || day : null, [k + '_by']: p_done ? 'you' : null, [k + '_proof']: p_done ? p_proof || null : null, confirm_note: null });
      const v = s.videos.find(v => v.idea_id === p_idea); if (!film) return;
      if (p_done) { if (v) upd('videos', v.id, { [url]: p_proof }); else ins('videos', { affiliate_id: t.affiliate_id, products: [t.product], idea_id: p_idea, video_date: p_on || day, where_posted: k === 'posted' ? 'Instagram' : 'Drive', [url]: p_proof, counts_for_cycle: true }); if (i.state === 'open') { upd('ideas', p_idea, { state: 'done' }); const n = s.ideas.filter(x => x.track_id === t.id && x.state === 'suggested').sort((a, b) => (a.given_on || '9').localeCompare(b.given_on || '9') || a.id - b.id)[0]; if (n) upd('ideas', n.id, { state: 'open' }); } }
      else if (!i.uploaded && !i.posted) { if (v) s.videos = s.videos.filter(x => x !== v); for (const x of s.ideas.filter(x => x.track_id === t.id && x.state === 'open' && x.moved_on)) upd('ideas', x.id, { state: 'suggested' }); upd('ideas', p_idea, { state: 'open' }); }
    },
    undo: async id => { const e = log.find(x => x.id === id), k = e.table_name; if (e.action === 'insert') s[k] = s[k].filter(x => String(x[key(k)]) !== e.row_id); else if (e.action === 'delete') s[k].push(e.old); else Object.assign(s[k].find(x => String(x[key(k)]) === e.row_id), e.old); e.undone = true; },
  };
}
