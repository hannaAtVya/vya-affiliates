import * as L from './logic.js';
import { liveDb } from './db.js';

const { esc, fmtDate } = L;
const $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
let db, ALL = null, S = null, market = 'lebanon', tab = 'today', arg = '', log = null;
const picked = new Set();
const F = { q: '', tags: [], product: '', sort: 'due' }, Q = { ideas: '', videos: '', timeline: '', state: '', kit: '', order: 'due' };

/* ---------- small helpers ---------- */
const I = {
  today: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', affiliates: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.700 3 5.500"/>',
  ideas: '<path d="M9 18h6M10 21h4M8.500 15A6.500 6.500 0 1 1 15.500 15L15 18H9z"/>', videos: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
  timeline: '<path d="M4 7h9M9 12h9M6 17h7"/>', settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  alert: '<path d="M12 4l9 16H3zM12 10v4M12 17v.1"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3 2"/>', send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const NAV = [['today', 'Today'], ['timeline', 'Timeline'], ['affiliates', 'Affiliates'], ['ideas', 'Ideas'], ['videos', 'Videos'], ['settings', 'Settings']];
const COLOR = { Overdue: 'red', 'Due soon': 'amber', 'Please confirm': 'amber', 'On track': 'green', Filmed: 'green', 'Future idea': 'blue', 'Needs idea': 'violet', 'Idea not sent': 'violet', Current: 'violet', 'Waiting for video': 'blue', 'Kit finished': 'red', 'Kit likely finished': 'amber' };
const set = k => S.settings.find(s => s.key === k)?.value || '';
const aff = id => S.affiliates.find(x => x.id === id), trk = id => S.tracks.find(t => t.id === id), row = id => S.board.find(r => r.track_id === id), idea = id => S.ideas.find(i => i.id === id);
const tag = t => `<span class="tag ${COLOR[t] || ''}">${esc(t)}</span>`;
const a = (url, text, cls = '') => { const u = L.safeUrl(url); return u ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : ''; };
const opt = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`).join('');
const MARKETS = [['lebanon', 'Lebanon'], ['syria', 'Syria']], inMarket = x => (x.market || 'lebanon') === market;
/** ALL is everything; S is only the chosen country, so no page, count or bulk edit can ever mix the two */
function view() {
  const affiliates = ALL.affiliates.filter(inMarket), ids = new Set(affiliates.map(x => x.id)), mine = r => ids.has(r.affiliate_id), tracks = ALL.tracks.filter(mine), ts = new Set(tracks.map(t => t.id));
  S = { ...ALL, affiliates, tracks, board: ALL.board.filter(mine), videos: ALL.videos.filter(mine), ideas: ALL.ideas.filter(i => ts.has(i.track_id)) };
}
function goMarket(m) {
  if (m === market) return;
  market = m; picked.clear(); Object.assign(F, { q: '', tags: [], product: '' }); Object.assign(Q, { ideas: '', videos: '', timeline: '', state: '', kit: '' }); view();
}
/** A profile always opens in its own country */
const follow = () => { const x = tab === 'a' && ALL.affiliates.find(x => x.id === +arg); if (x) goMarket(x.market || 'lebanon'); };
const tpl = k => set(market === 'syria' && set(k + '_syria') ? k + '_syria' : k);
const today = () => S?.board[0]?.today || L.beirutToday();
const PRODUCTS = [['Anti-Aging', 'Skin'], ['Hair', 'Hair']], kit = L.kitName;
const ideaHtml = text => `<div class="idea">${L.ideaLines(text).map(l => l.kind === 'gap' ? '' : l.kind === 'head' ? `<h4 dir="auto">${esc(l.text)}</h4>` : `<p${l.kind === 'say' ? ' class="say"' : ''} dir="${l.rtl ? 'rtl' : 'ltr'}"${l.rtl ? ' lang="ar"' : ''}>${esc(l.text)}</p>`).join('')}</div>`;

let timer;
function toast(text, label, fn) {
  const t = $('#toast'); t.textContent = ''; t.append(text);
  if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { t.textContent = ''; fn(); }; t.append(b); }
  clearTimeout(timer); timer = setTimeout(() => { t.textContent = ''; }, label ? 15000 : 4500);
}
async function refresh() { ALL = await db.load(); view(); follow(); log = null; draw(); }
async function act(fn, done) {
  try { await fn(); await refresh(); toast(done); } catch (e) { toast(e.message || 'That did not work. Please try again.'); }
}
function showText(title, text) {
  dlg.innerHTML = `<form method="dialog"><h2 id="dlg-title">${esc(title)}</h2><textarea id="f-text" readonly rows="14" dir="auto">${esc(text)}</textarea><button type="button" data-do="close">Close</button></form>`;
  dlg.showModal(); $('#f-text').select();
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Message copied'); } catch { showText('Copy this message', text); } }

/* One form for every edit. A field is [name, label, type, options] */
function form(title, fields, values, save, { button = 'Save', note = '', remove } = {}) {
  const input = ([n, label, type = 'text', options]) => {
    const v = values[n] ?? '', at = `id="f-${n}" name="${n}"`;
    if (type === 'check') return `<label class="check"><input type="checkbox" ${at}${v ? ' checked' : ''}>${esc(label)}</label>`;
    if (type === 'area') return `<label>${esc(label)}<textarea ${at} dir="auto" rows="6">${esc(v)}</textarea></label>`;
    if (type === 'select') return `<label>${esc(label)}<select ${at}>${opt(options, String(v))}</select></label>`;
    return `<label>${esc(label)}<input ${at} type="${type}" dir="auto" value="${esc(v)}"></label>`;
  };
  dlg.innerHTML = `<form novalidate><h2 id="dlg-title">${esc(title)}</h2>${note ? `<p class="soft">${esc(note)}</p>` : ''}${fields.map(input).join('')}<p class="err" role="alert" hidden></p>
    <div class="row between"><div class="row"><button class="primary" type="submit">${esc(button)}</button><button type="button" data-do="close">Cancel</button></div>${remove ? '<button type="button" class="link danger" id="f-remove">Delete</button>' : ''}</div></form>`;
  const f = dlg.querySelector('form'), err = f.querySelector('.err'), fail = m => { err.textContent = m || 'Not saved. Please try again.'; err.hidden = false; };
  f.onsubmit = async e => {
    e.preventDefault();
    const out = {}, b = f.querySelector('[type=submit]');
    for (const [n, , type] of fields) { const el = f.elements[n]; out[n] = type === 'check' ? el.checked : (el.value.trim() || null); }
    b.disabled = true; err.hidden = true;
    try { await save(out); dlg.close(); await refresh(); toast('Saved'); } catch (x) { fail(x.message); } finally { b.disabled = false; }
  };
  if (remove) $('#f-remove').onclick = async e => {
    const r = e.target;
    if (!r.dataset.sure) { r.dataset.sure = 1; r.textContent = 'Press again to delete'; return; }
    try { await remove(); dlg.close(); await refresh(); toast('Deleted. You can undo it in the history.'); } catch (x) { fail(x.message); }
  };
  dlg.showModal();
}

/* ---------- pieces ---------- */
const due = r => r.next_due ? `${fmtDate(r.next_due)} <span class="small ${r.active && r.days_left < 0 ? 'late' : 'soft'}">${L.dueText(r)}</span>` : '<span class="soft">No date</span>';
const progress = r => {
  const on = [r.idea_id, r.sent, r.uploaded, r.posted].map(Boolean), names = ['Idea ready', 'Sent', 'On Drive', 'Posted'].filter((_, i) => on[i]);
  return `<span class="dots" role="img" title="Idea, sent, Drive, posted" aria-label="${names.join(', ') || 'No idea yet'}">${on.map(x => `<i${x ? ' class="on"' : ''}></i>`).join('')}</span>`;
};
const sendButtons = r => `<button data-do="copy" data-t="${r.track_id}">Copy message</button>${r.whatsapp ? `<button data-do="wa" data-t="${r.track_id}">WhatsApp</button>` : ''}`;
const confirmButtons = t => `<button data-do="yes" data-t="${t}">Yes, tick it</button><button data-do="no" data-t="${t}">No</button>`;
const BY = { claude: ', by Claude', sheet: ', from the sheet', you: '' };
const steps = i => `<div class="steps">${L.STEPS.map(([k, label]) => `<button class="step${i[k] ? ' on' : ''}" aria-pressed="${!!i[k]}" data-do="step" data-i="${i.id}" data-s="${k}"><b>${label}</b><span class="small">${i[k] ? (fmtDate(i[k + '_on']) || 'Done') + (BY[i[k + '_by']] || '') : 'Not yet'}</span></button>`).join('')}</div>`;

function trackCard(t) {
  const r = row(t.id), i = S.ideas.find(x => x.track_id === t.id && x.state === 'open');
  return `<section class="card"><div class="row between"><h2>${kit(t.product)}</h2><div class="row">${r ? tag(r.status) : ''}<button data-do="edittrack" data-t="${t.id}">Edit plan</button></div></div>
  ${r ? `<p>Next video: ${due(r)}${r.last_video ? `. Last video: ${fmtDate(r.last_video)}` : ''}${r.snooze_until ? `. No reminders before ${fmtDate(r.snooze_until)}` : ''}</p><p>${L.kitText(r)} ${r.tags.filter(x => x.startsWith('Kit ')).map(tag).join('')}</p>` : ''}
  ${i?.confirm_note ? `<div class="warn row between"><span>${esc(i.confirm_note)}</span><span class="row">${confirmButtons(t.id)}</span></div>` : ''}
  ${i ? `${steps(i)}<div class="box"><div class="row between"><h3>${i.moved_on ? 'Future idea' : 'Current idea'}</h3><span class="small soft">${fmtDate(i.given_on)}</span></div>${i.moved_on ? `<p class="small soft">For the next video. Moved on ${fmtDate(i.moved_on)}.</p>` : ''}${i.angle ? `<p class="small soft">Angle: ${esc(i.angle)}</p>` : ''}${ideaHtml(i.script || i.summary)}${i.reference_url ? `<p>${a(i.reference_url, 'Example video')}</p>` : ''}</div>
  <div class="row">${r ? sendButtons(r) : ''}<button data-do="editidea" data-i="${i.id}">Edit idea</button><button data-do="newidea" data-t="${t.id}">New idea</button>${i.uploaded || i.posted ? '' : `<button data-do="other" data-t="${t.id}">They filmed something else</button>`}</div>`
    : `<div class="box row between"><span>No idea is waiting.</span><button class="primary" data-do="newidea" data-t="${t.id}">Add idea</button></div>`}
  <details><summary>Kit and notes</summary><dl><dt>Kit order</dt><dd>${esc(t.kit_order || 'None')}</dd><dt>Kit sent</dt><dd>${fmtDate(t.kit_date) || 'No date'}</dd><dt>Last treatment seen</dt><dd>${fmtDate(t.treatments_on) || 'None'}</dd><dt>Contacted</dt><dd>${t.contacted ? fmtDate(t.contacted_on) || 'Yes' : 'No'}</dd></dl><p class="text box" dir="auto">${esc(t.notes || 'No notes.')}</p></details></section>`;
}
const STATE = { open: 'Current', done: 'Filmed', replaced: 'Replaced', suggested: 'Future idea' };
function ideaItem(i, x) {
  const t = trk(i.track_id), links = [a(i.posted_proof, 'Posted video'), a(i.uploaded_proof, 'Drive video'), a(i.reference_url, 'Example video')].filter(Boolean).join(' · ');
  return `<div class="hist"><div class="row between"><div>${x ? `<a class="name" href="#/a/${x.id}">${esc(x.name)}</a> ` : ''}<span class="soft">${kit(t.product)}, ${fmtDate(i.given_on)}</span> ${tag(i.state === 'open' && i.moved_on ? STATE.suggested : STATE[i.state])}</div><button class="link" data-do="editidea" data-i="${i.id}">Edit</button></div>
  ${ideaHtml(i.script || i.summary)}${i.angle ? `<p class="small soft">Angle: ${esc(i.angle)}</p>` : ''}${links ? `<p class="small">${links}</p>` : ''}${i.original_idea ? `<details><summary>Idea originally given</summary>${ideaHtml(i.original_idea)}</details>` : ''}${i.state === 'done' && !x ? steps(i) : ''}</div>`;
}
function videoItem(v, x) {
  const more = [['What they filmed', v.description], ['Idea given', v.idea_given], ['Matches the idea', v.matches_idea], ['How it was checked', v.how_checked], ['Results', v.results]].filter(p => p[1]);
  const facts = [a(v.instagram_url, 'Instagram'), a(v.tiktok_url, 'TikTok'), a(v.drive_url, 'Drive'), v.ad_name ? `Ad: ${esc(v.ad_name)}` : '', v.rating ? `Quality ${v.rating} of 5` : '', v.counts_for_cycle ? '' : 'Not counted for the due date'].filter(Boolean).join(' · ');
  return `<div class="hist"><div class="row between"><div>${x ? `<a class="name" href="#/a/${x.id}">${esc(x.name)}</a> ` : ''}<b>${fmtDate(v.video_date, { day: 'numeric', month: 'short', year: 'numeric' })}</b> <span class="soft">${esc([v.products.map(kit).join(' + '), v.where_posted].filter(Boolean).join(', '))}</span></div><button class="link" data-do="editvideo" data-i="${v.id}">Edit</button></div><p class="small">${facts}</p>${more.length ? `<details><summary>Details and results</summary>${more.map(([k, t]) => `<p class="small soft">${k}</p><p class="text" dir="auto">${esc(t)}</p>`).join('')}</details>` : ''}</div>`;
}
/* ---------- timelines ---------- */
const ago = d => { const n = Math.round((Date.parse(today()) - Date.parse(d)) / 864e5); return n <= 0 ? 'today' : n === 1 ? '1 day ago' : `${n} days ago`; };
const LEGEND = `<div class="legend small soft"><span><i class="k ig"></i>Posted</span><span><i class="k dr"></i>Drive only</span><span><i class="k kit"></i>Kit sent</span><span><i class="k due"></i>Due date</span><span><i class="k late"></i>Late</span></div>`;
const label = (x, y, text, cls = '', side) => `<text x="${x.toFixed(2)}%" y="${y}" text-anchor="${side || (x < 7 ? 'start' : x > 93 ? 'end' : 'middle')}"${cls ? ` class="${cls}"` : ''}>${text}</text>`;
const axis = w => `<svg class="tl axis" aria-hidden="true">${w.ticks.filter((_, i) => (i - w.ticks.indexOf(today())) % (w.ticks.length > 8 ? 2 : 1) === 0).map(d => label(w.at(d), 15, d === today() ? 'Today' : fmtDate(d), d === today() ? 't' : '')).join('')}</svg>`;
function chart(r, w, big) {
  const x = d => `${w.at(d).toFixed(2)}%`, now = x(today()), late = r.active && r.days_left < 0, start = r.last_video || r.kit_date, tone = late ? 'late' : r.status === 'Due soon' ? 'soon' : 'due';
  const vids = S.videos.filter(v => v.affiliate_id === r.affiliate_id && v.products.includes(r.product) && v.video_date >= w.from).sort((p, q) => p.video_date.localeCompare(q.video_date));
  let edge = -99; const dates = big ? vids.map(v => { const at = w.at(v.video_date); if (at - edge < 14) return ''; edge = at; return label(at, 13, fmtDate(v.video_date)); }).join('') : '';
  return `<svg class="tl${big ? ' big' : ''}" role="img" aria-label="${esc(r.name)} ${kit(r.product)}: last video ${fmtDate(r.last_video) || 'none yet'}, next due ${fmtDate(r.next_due) || 'no date'}">${w.ticks.map(d => `<line class="grid" x1="${x(d)}" x2="${x(d)}" y1="0" y2="100%"/>`).join('')}<line class="now" x1="${now}" x2="${now}" y1="0" y2="100%"/>
  ${start && r.next_due ? `<line class="wait" x1="${x(start)}" x2="${x(r.next_due)}" y1="50%" y2="50%"/>` : ''}${late ? `<line class="over" x1="${x(r.next_due)}" x2="${now}" y1="50%" y2="50%"/>` : ''}${r.kit_date >= w.from ? `<svg class="kitbox" x="${x(r.kit_date)}" y="50%" overflow="visible"><rect class="kit" x="-5" y="-5" width="10" height="10" rx="2"><title>Kit sent ${fmtDate(r.kit_date)}</title></rect></svg>` : ''}
  ${vids.map(v => `<circle class="${v.instagram_url || v.tiktok_url ? 'ig' : 'dr'}" cx="${x(v.video_date)}" cy="50%" r="6"><title>${fmtDate(v.video_date)}, ${esc(v.where_posted || 'video')}</title></circle>`).join('')}${r.next_due ? `<rect class="${tone}" x="${x(r.next_due)}" y="50%" width="4" height="20" rx="2" transform="translate(-2 -10)"><title>Due ${fmtDate(r.next_due)}</title></rect>` : ''}${dates}${big && r.next_due ? label(w.at(r.next_due), 65, `Due ${fmtDate(r.next_due)}`, tone, Math.abs(w.at(r.next_due) - w.at(today())) > 12 ? '' : r.days_left < 0 ? 'end' : 'start') : ''}</svg>`;
}
/** A profile always shows both kits, on the same dates, so they can be compared */
function twoTimelines(id) {
  const rows = S.board.filter(r => r.affiliate_id === id); if (!rows.length) return '';
  const dates = [...rows.map(r => r.kit_date), ...S.videos.filter(v => v.affiliate_id === id).map(v => v.video_date)].filter(Boolean).sort(), w = L.timeWindow(today(), dates[0]);
  return `<section class="card"><h2>Timelines</h2>${LEGEND}${PRODUCTS.map(([p, name]) => {
    const r = rows.find(r => r.product === p);
    return `<div class="line"><div class="row between"><h3>${name}</h3>${r ? tag(r.status) : ''}</div>${r ? `<p class="small">Last video: ${r.last_video ? `${fmtDate(r.last_video)}, ${ago(r.last_video)}` : 'none yet'}. Next due: ${r.active ? due(r) : 'on hold'}</p>${chart(r, w, true)}${axis(w)}` : `<p class="soft">No ${name} kit yet.</p>`}</div>`;
  }).join('')}</section>`;
}
const search = (value, hint) => `<input id="q" type="search" autocomplete="off" aria-label="${hint}" placeholder="${hint}" value="${esc(value)}">`;

/* ---------- pages ---------- */
const pages = {
  today() {
    const n = L.countTags(S.board.filter(r => r.active)), groups = L.todayGroups(S.board).filter(g => g.rows.length);
    const kpi = (t, label, ic, color) => `<button class="card kpi" data-do="only" data-v="${t}"><span><i class="ico ${color}">${icon(ic)}</i>${label}</span><strong>${n[t]}</strong></button>`;
    const buttons = {
      'Please confirm': r => confirmButtons(r.track_id), 'Send the idea': r => `${sendButtons(r)}<button data-do="step" data-i="${r.idea_id}" data-s="sent">Mark sent</button>`,
      'Remind today': r => `<button data-do="remind" data-t="${r.track_id}">Remind</button><button data-do="snooze" data-t="${r.track_id}">Later</button>`, 'Needs an idea': r => `<button data-do="newidea" data-t="${r.track_id}">Add idea</button>`,
    };
    return `<div class="head"><div><h1>Today</h1><p class="soft">${L.longDate(today())}</p></div></div>
    <div class="kpis">${kpi('Overdue', 'Overdue', 'alert', 'red')}${kpi('Due soon', 'Due soon', 'clock', 'amber')}${kpi('Idea not sent', 'Ideas to send', 'send', 'violet')}${kpi('Waiting for video', 'Waiting for video', 'videos', 'teal')}</div>
    ${groups.map(g => `<section class="card"><h2>${g.title} <span class="count">${g.rows.length}</span></h2><p class="soft small">${g.hint}</p>${g.rows.map(r => `<div class="item"><div><a class="name" href="#/a/${r.affiliate_id}">${esc(r.name)}</a> <span class="soft">${kit(r.product)}</span> ${r.status === 'On track' ? '' : tag(r.status)}<div class="small">${g.title === 'Please confirm' ? esc(r.confirm_note) : due(r)}</div></div><div class="row">${buttons[g.title](r)}</div></div>`).join('')}</section>`).join('') || '<p class="card empty">Nothing to do today.</p>'}`;
  },
  affiliates() {
    const rows = L.filterBoard(S.board, F), n = L.countTags(S.board);
    return `<div class="head"><h1>Affiliates <span class="count">${S.affiliates.filter(x => !x.archived).length}</span></h1></div>
    <div class="tools">${search(F.q, 'Search name, code, phone or idea')}<select id="fp" aria-label="Kit">${opt([['', 'Both kits'], ...PRODUCTS], F.product)}</select><select id="fs" aria-label="Sort">${opt([['due', 'Due date first'], ['name', 'Name A to Z'], ['last', 'Latest video first']], F.sort)}</select></div>
    <div class="chips">${L.TAGS.filter(t => n[t] || F.tags.includes(t)).map(t => `<button class="chip" data-do="tag" data-v="${t}" aria-pressed="${F.tags.includes(t)}">${t} ${n[t]}</button>`).join('')}${F.q || F.tags.length || F.product ? '<button class="link" data-do="clear">Clear filters</button>' : ''}</div>
    ${rows.length ? `<div class="card scroll stack"><table><thead><tr><th><input type="checkbox" id="pickall" aria-label="Select all shown"${rows.every(r => picked.has(r.track_id)) ? ' checked' : ''}></th><th>Affiliate</th><th>Next video</th><th>Progress</th><th>Last video</th><th>Tags</th></tr></thead><tbody>${rows.map(r => `<tr class="go" data-a="${r.affiliate_id}"><td><input type="checkbox" id="pick-${r.track_id}" data-pick="${r.track_id}" aria-label="Select ${esc(r.name)} ${kit(r.product)}"${picked.has(r.track_id) ? ' checked' : ''}></td><td><a class="name" href="#/a/${r.affiliate_id}">${esc(r.name)}</a><div class="soft small">${kit(r.product)}${r.kind === 'customer' ? ', customer' : ''}</div></td><td>${due(r)}</td><td class="full">${progress(r)}</td><td class="hide">${fmtDate(r.last_video) || '<span class="soft">None yet</span>'}</td><td class="full"><div class="row">${r.tags.map(tag).join('') || tag('On track')}</div></td></tr>`).join('')}</tbody></table></div>` : '<p class="card empty">No affiliate matches this search.</p>'}
    ${picked.size ? `<div class="bulk"><b>${picked.size} selected</b><button data-do="bulk" data-v="sent">Mark idea sent</button><button data-do="bulk" data-v="due">Set due date</button><button data-do="bulk" data-v="snooze">Remind later</button><button data-do="bulk" data-v="hold">Put on hold</button><button data-do="bulk" data-v="active">Make active</button><button class="link" data-do="unpick">Clear selection</button></div>` : ''}`;
  },
  a() {
    const x = aff(+arg); if (!x) return '<p class="card empty">This affiliate was not found. <a href="#/affiliates">Back to the list</a></p>';
    const ts = S.tracks.filter(t => t.affiliate_id === x.id), vids = S.videos.filter(v => v.affiliate_id === x.id).sort((p, q) => (q.video_date || '').localeCompare(p.video_date || ''));
    const past = S.ideas.filter(i => i.state !== 'open' && ts.some(t => t.id === i.track_id)).sort((p, q) => (q.given_on || '').localeCompare(p.given_on || '') || q.id - p.id);
    const free = PRODUCTS.map(p => p[0]).filter(p => !ts.some(t => t.product === p)), val = v => v ? esc(v) : '<span class="soft">Not filled in</span>';
    return `<p class="small"><a href="#/affiliates">All affiliates</a></p><div class="head"><h1>${esc(x.name)}</h1><div class="row">${a(L.instagramUrl(x.instagram), 'Instagram', 'btn')}${a(L.tiktokUrl(x.tiktok), 'TikTok', 'btn')}${a(L.whatsappUrl(x.whatsapp), 'WhatsApp', 'btn')}${a(x.drive_folder, 'Drive folder', 'btn')}<button data-do="editaff">Edit profile</button></div></div>
    <section class="card two"><dl><dt>WhatsApp</dt><dd>${val(x.whatsapp)}</dd><dt>Instagram</dt><dd>${val(x.instagram)}</dd><dt>TikTok</dt><dd>${val(x.tiktok)}</dd><dt>Code</dt><dd>${x.code || market === 'lebanon' ? val(x.code) : '<span class="soft">Not used in Syria</span>'}</dd></dl><dl><dt>Type</dt><dd>${x.kind === 'customer' ? 'Customer affiliate' : 'Ambassador'}</dd><dt>Partnership ads</dt><dd>${x.partnership_ok == null ? val() : x.partnership_ok ? 'Allowed' : 'Not allowed'}</dd><dt>Notes</dt><dd class="text" dir="auto">${esc(x.notes || 'None')}</dd></dl>${x.kind_note ? `<p class="small soft">${esc(x.kind_note)}</p>` : ''}</section>
    ${twoTimelines(x.id)}${ts.map(trackCard).join('')}${free.length ? `<p class="row">${free.map(p => `<button data-do="addtrack" data-v="${p}">Add ${kit(p)} plan</button>`).join('')}</p><br>` : ''}
    <section class="card"><div class="row between"><h2>Videos <span class="count">${vids.length}</span></h2><button data-do="addvideo">Add video</button></div>${vids.map(v => videoItem(v)).join('') || '<p class="soft">No video yet.</p>'}</section>
    <section class="card"><h2>Earlier ideas <span class="count">${past.length}</span></h2>${past.map(i => ideaItem(i)).join('') || '<p class="soft">None yet.</p>'}</section>
    <section class="card"><h2>History</h2><div id="log"><p class="soft">Loading…</p></div></section>`;
  },
  ideas() {
    const list = S.ideas.map(i => [i, aff(trk(i.track_id)?.affiliate_id)]).filter(([i, x]) => x && (!Q.state || i.state === Q.state) && L.matches(Q.ideas, x.name, trk(i.track_id).product, kit(trk(i.track_id).product), i.script, i.summary, i.angle, i.campaign, i.original_idea)).sort(([p], [q]) => (q.given_on || '').localeCompare(p.given_on || '') || q.id - p.id);
    return `<div class="head"><h1>Ideas <span class="count">${list.length}</span></h1></div><div class="tools">${search(Q.ideas, 'Search ideas, scripts and angles')}<select id="fi" aria-label="Which ideas">${opt([['', 'All ideas'], ...Object.entries(STATE)], Q.state)}</select></div><section class="card">${list.map(([i, x]) => ideaItem(i, x)).join('') || '<p class="empty">No idea matches.</p>'}</section>`;
  },
  videos() {
    const list = S.videos.filter(v => L.matches(Q.videos, aff(v.affiliate_id)?.name, v.products.join(' '), v.products.map(kit).join(' '), v.ad_name, v.description, v.results, v.where_posted)).sort((p, q) => (q.video_date || '').localeCompare(p.video_date || ''));
    return `<div class="head"><h1>Videos <span class="count">${list.length}</span></h1></div><div class="tools">${search(Q.videos, 'Search name, ad or results')}</div><section class="card">${list.map(v => videoItem(v, aff(v.affiliate_id))).join('') || '<p class="empty">No video matches.</p>'}</section>`;
  },
  timeline() {
    const w = L.timeWindow(today()), groups = L.timelineGroups(S.board.filter(r => L.matches(Q.timeline, r.name, r.product, kit(r.product))), { product: Q.kit, sort: Q.order });
    const line = (r, i) => `<div class="trow${i ? ' more' : ''}"><div><a class="name" href="#/a/${r.affiliate_id}">${esc(r.name)}</a><div class="small soft">${kit(r.product)}</div></div><div><span class="lab">Last video</span>${r.last_video ? `${fmtDate(r.last_video)}<div class="small soft">${ago(r.last_video)}</div>` : '<span class="soft">None yet</span>'}</div><div><span class="lab">Next due</span>${r.active ? `${fmtDate(r.next_due) || 'No date'}<div class="small ${r.days_left < 0 ? 'late' : 'soft'}">${L.dueText(r)}</div>` : '<span class="soft">On hold</span>'}</div>${chart(r, w)}</div>`;
    return `<div class="head"><div><h1>Timeline</h1><p class="soft">Last video and next due date for each person</p></div></div>
    <div class="tools">${search(Q.timeline, 'Search name')}<select id="tk" aria-label="Kit">${opt([['', 'Both kits'], ['Anti-Aging', 'Skin only'], ['Hair', 'Hair only']], Q.kit)}</select><select id="to" aria-label="Sort">${opt([['due', 'Due date first'], ['skin', 'Kit: Skin first'], ['hair', 'Kit: Hair first'], ['name', 'Name A to Z']], Q.order)}</select></div>
    <section class="card">${LEGEND}<div class="trow thead small soft"><span>Affiliate</span><span>Last video</span><span>Next due</span>${axis(w)}</div>
    ${groups.map(g => `${g.title ? `<h2 class="group">${g.title} <span class="count">${g.people.length}</span></h2>` : ''}${g.people.map(p => p.rows.map(line).join('')).join('')}`).join('') || '<p class="empty">Nobody matches this search.</p>'}</section>`;
  },
  settings() {
    const list = S.settings.filter(s => market === 'syria' ? !(s.key.endsWith('template') && set(s.key + '_syria')) : !s.key.endsWith('_syria')).sort((p, q) => (p.value || '').length - (q.value || '').length), old = S.affiliates.filter(x => x.archived);
    return `<div class="head"><h1>Settings</h1><button data-do="signout">Sign out</button></div>${list.map(s => `<section class="card"><div class="row between"><h2>${esc(s.label)}</h2><button data-do="editset" data-v="${esc(s.key)}">Edit</button></div><p class="text" dir="auto">${esc(s.value)}</p>${s.notes ? `<p class="soft small">${esc(s.notes)}</p>` : ''}</section>`).join('')}<section class="card"><h2>Archived affiliates</h2>${old.map(x => `<p><a href="#/a/${x.id}">${esc(x.name)}</a></p>`).join('') || '<p class="soft">None.</p>'}</section>`;
  },
};
async function drawLog() {
  const id = +arg, say = h => { if ($('#log') && +arg === id) $('#log').innerHTML = h; };
  try { log ||= await db.activity(); } catch { return say('<p class="soft">The history could not be loaded.</p>'); }
  const ts = S.tracks.filter(t => t.affiliate_id === id).map(t => t.id);
  const mine = log.filter(e => { const o = e.new || e.old || {}; return (e.table_name === 'affiliates' && +e.row_id === id) || o.affiliate_id === id || ts.includes(o.track_id); });
  say(mine.map(e => `<div class="item"><div>${esc(L.describeChange(e))}<div class="small soft">${new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}, by ${e.actor === 'claude' ? 'Claude' : esc(e.actor)}</div></div>${e.undone ? '<span class="soft small">Undone</span>' : `<button data-do="undo" data-i="${e.id}">Undo</button>`}</div>`).join('') || '<p class="soft">No changes since the copy from the sheet.</p>');
}
function draw() {
  const at = document.activeElement?.id, pos = at === 'q' ? $('#q').selectionStart : 0;
  $('#side').hidden = false;
  $('#market').innerHTML = MARKETS.map(([k, t]) => `<button data-do="market" data-v="${k}" aria-pressed="${k === market}">${t} <span>${ALL.affiliates.filter(x => !x.archived && (x.market || 'lebanon') === k).length}</span></button>`).join('');
  $('#nav').innerHTML = NAV.map(([k, t]) => `<a href="#/${k}"${k === tab || (k === 'affiliates' && tab === 'a') ? ' aria-current="page"' : ''}>${icon(k)}${t}</a>`).join('');
  main.innerHTML = (market === 'syria' ? '<p class="where">Syria affiliates</p>' : '') + pages[tab](); if (tab === 'a') drawLog();
  const el = at && document.getElementById(at); if (el && main.contains(el)) { el.focus(); if (at === 'q') el.setSelectionRange(pos, pos); }
}
function route() {
  const [, t, x] = location.hash.split('/'), before = tab + arg;
  tab = pages[t] ? t : 'today'; arg = x || ''; follow(); draw(); if (before !== tab + arg) scrollTo(0, 0);
}

/* ---------- edits ---------- */
const AFF = [['name', 'Full name'], ['whatsapp', 'WhatsApp number', 'tel'], ['instagram', 'Instagram link or username'], ['tiktok', 'TikTok link or username'], ['code', 'Affiliate code'], ['drive_folder', 'Drive folder link', 'url'], ['kind', 'Type', 'select', [['ambassador', 'Ambassador'], ['customer', 'Customer affiliate']]], ['partnership_ok', 'Partnership ads', 'select', [['', 'Not asked yet'], ['true', 'Allowed'], ['false', 'Not allowed']]], ['market', 'Country', 'select', MARKETS], ['notes', 'Notes', 'area']];
const IDEA = [['script', 'Script or idea for the affiliate', 'area'], ['reference_url', 'Example video link', 'url'], ['angle', 'Angle'], ['campaign', 'Campaign'], ['summary', 'Short internal summary', 'area']];
const VIDEO = [['video_date', 'Video date', 'date'], ['products', 'Product', 'select', [...PRODUCTS, ['Anti-Aging + Hair', 'Both']]], ['instagram_url', 'Instagram link', 'url'], ['tiktok_url', 'TikTok link', 'url'], ['drive_url', 'Drive link', 'url'], ['ad_name', 'Ad name'], ['rating', 'Quality', 'select', [['', 'Not rated'], ...[1, 2, 3, 4, 5].map(n => [String(n), `${n} of 5`])]], ['description', 'What they filmed', 'area'], ['results', 'Results', 'area'], ['counts_for_cycle', 'Counts for the next due date', 'check']];
const TRACK = [['active', 'Active (untick to put on hold)', 'check'], ['due_override', 'Fixed due date (empty for automatic)', 'date'], ['snooze_until', 'No reminders before', 'date'], ['kit_order', 'Kit order'], ['kit_date', 'Kit sent on', 'date'], ['kits', 'Kits received (from Shopify)', 'number'], ['treatments_done', 'Treatments seen so far', 'number'], ['treatments_on', 'Last treatment seen on', 'date'], ['contacted', 'Contacted', 'check'], ['contacted_on', 'Contacted on', 'date'], ['notes', 'Notes', 'area']];
const links = (v, ...keys) => { for (const k of keys) if (v[k] && !L.safeUrl(v[k])) throw new Error('Links must start with https://'); };
const patch = (table, before, after) => { const c = L.changed(before, after); return Object.keys(c).length ? db.update(table, table === 'settings' ? before.key : before.id, c) : null; };
function cleanAff(v, id) {
  if (!v.name) throw new Error('Please enter a name.');
  if (ALL.affiliates.some(x => x.id !== id && x.name.toLowerCase() === v.name.toLowerCase())) throw new Error('An affiliate with this name already exists.');
  const whatsapp = L.normalizePhone(v.whatsapp, v.market === 'syria' ? '963' : '961'); if (whatsapp === undefined) throw new Error('This WhatsApp number is not complete.');
  links(v, 'drive_folder'); return { ...v, whatsapp, partnership_ok: v.partnership_ok == null ? null : v.partnership_ok === 'true' };
}
function cleanVideo(v) {
  links(v, 'instagram_url', 'tiktok_url', 'drive_url'); if (!v.video_date) throw new Error('Please choose the video date.');
  return { ...v, products: v.products.split(' + '), rating: v.rating ? +v.rating : null };
}
const whatsapp = (r, text, title) => r.whatsapp ? window.open(L.whatsappUrl(r.whatsapp, text), '_blank', 'noopener') : showText(title, text);

const DO = {
  close: () => dlg.close(),
  market: d => { goMarket(d.v); if (tab === 'a') location.hash = '#/affiliates'; else draw(); },
  only: d => { Object.assign(F, { q: '', product: '', tags: [d.v] }); location.hash = '#/affiliates'; },
  tag: d => { F.tags = F.tags.includes(d.v) ? F.tags.filter(t => t !== d.v) : [...F.tags, d.v]; draw(); },
  clear: () => { Object.assign(F, { q: '', tags: [], product: '' }); draw(); },
  unpick: () => { picked.clear(); draw(); },
  signout: () => db.signOut(),
  copy: d => copy(L.fillTemplate(tpl('message_template'), row(+d.t))),
  wa(d) {
    const r = row(+d.t); whatsapp(r, L.fillTemplate(tpl('message_template'), r));
    if (!r.sent) toast(`Did you send it to ${r.name}?`, 'Mark sent', () => act(() => db.markStep({ p_idea: r.idea_id, p_step: 'sent' }), 'Marked as sent'));
  },
  remind(d) {
    const r = row(+d.t); whatsapp(r, L.fillTemplate(tpl('reminder_template'), r), 'Reminder message');
    toast(`Did you remind ${r.name}?`, 'Yes', () => act(() => db.update('tracks', r.track_id, { last_reminded_on: today() }), 'Reminder noted'));
  },
  snooze: d => form('Remind later', [['snooze_until', 'No reminders before', 'date']], { snooze_until: L.addDays(today(), 3) }, v => db.update('tracks', +d.t, v)),
  yes: d => { const i = idea(row(+d.t).idea_id); act(() => i.confirm_step ? db.markStep({ p_idea: i.id, p_step: i.confirm_step, p_on: i.confirm_on, p_proof: i.confirm_proof }) : db.update('ideas', i.id, { confirm_note: null }), 'Confirmed'); },
  no: d => act(() => db.update('ideas', row(+d.t).idea_id, { confirm_note: null, confirm_step: null, confirm_on: null, confirm_proof: null }), 'Cleared'),
  step(d) {
    const i = idea(+d.i), k = d.s, label = L.STEPS.find(s => s[0] === k)[1], film = k === 'uploaded' || k === 'posted', go = p => db.markStep({ p_idea: i.id, p_step: k, ...p });
    if (i[k]) return form(`Untick "${label}"?`, [], {}, () => go({ p_done: false }), { button: 'Untick', note: film ? 'If the video is no longer on Drive or posted, its empty entry is removed too.' : '' });
    if (k === 'sent') return act(() => go({}), 'Marked as sent');
    form(label, [['p_on', 'Date', 'date'], ['p_proof', k === 'in_ads' ? 'Ad name' : k === 'posted' ? 'Instagram or TikTok link' : 'Drive link', k === 'in_ads' ? 'text' : 'url']], { p_on: today() }, v => { if (film) links(v, 'p_proof'); return go(v); }, { note: film && i.state === 'open' ? 'This also adds the video and starts the count to the next one.' : '' });
  },
  editaff() { const x = aff(+arg); form('Edit profile', [...AFF, ['archived', 'Archived (hidden from the lists)', 'check']], x, v => patch('affiliates', x, cleanAff(v, x.id))); },
  addtrack: d => form(`Add ${kit(d.v)} plan`, [['kit_order', 'Kit order'], ['kit_date', 'Kit sent on', 'date']], { kit_date: today() }, v => db.insert('tracks', { ...v, affiliate_id: +arg, product: d.v })),
  edittrack: d => { const t = trk(+d.t); form(`${kit(t.product)} plan`, TRACK, t, v => { for (const k of ['kits', 'treatments_done']) { if (!/^\d{1,2}$/.test(v[k] || '0')) throw new Error('Please enter a whole number.'); v[k] = +(v[k] || 0); } return patch('tracks', t, v); }); },
  newidea(d) {
    const old = S.ideas.some(i => i.track_id === +d.t && i.state === 'open');
    form('New idea', old ? [...IDEA, ['keep', 'Keep the current idea as a future idea', 'check']] : IDEA, {}, v => { links(v, 'reference_url'); if (!v.script && !v.reference_url) throw new Error('Add a script, a video link, or both.'); return db.setIdea({ p_track: +d.t, p_script: v.script, p_summary: v.summary, p_angle: v.angle, p_campaign: v.campaign, p_url: v.reference_url, p_keep: !!v.keep }); }, { note: old ? 'Without the tick, the current idea is replaced.' : '' });
  },
  other(d) {
    const t = trk(+d.t);
    form('They filmed something else', [['p_on', 'Video date', 'date'], ['p_instagram', 'Instagram link', 'url'], ['p_tiktok', 'TikTok link', 'url'], ['p_drive', 'Drive link', 'url'], ['p_description', 'What they filmed', 'area'], ['p_both', 'It shows both kits', 'check']], { p_on: today() }, v => { links(v, 'p_instagram', 'p_tiktok', 'p_drive'); if (!v.p_on) throw new Error('Please choose the video date.'); return db.logOther({ p_track: t.id, ...v }); }, { note: 'The video goes on the timeline on this date. The current idea becomes the future idea for their next video.' });
  },
  editidea(d) { const i = idea(+d.i); form('Edit idea', IDEA, i, v => { links(v, 'reference_url'); if (!v.script && !v.summary && !v.reference_url) throw new Error('Add a script, a summary or a link.'); return patch('ideas', i, v); }); },
  addvideo: () => form('Add video', VIDEO, { video_date: today(), products: S.tracks.find(t => t.affiliate_id === +arg)?.product, counts_for_cycle: true }, v => db.insert('videos', { ...cleanVideo(v), affiliate_id: +arg, logged_on: today() }), { note: 'If the video follows the current idea, tick the step on the idea instead.' }),
  editvideo(d) {
    const old = S.videos.find(v => v.id === +d.i);
    form('Edit video', VIDEO, { ...old, products: old.products.join(' + ') }, v => { const n = cleanVideo(v); if (n.products.join() === old.products.join()) delete n.products; return patch('videos', old, n); }, { remove: () => db.remove('videos', old.id) });
  },
  editset(d) {
    const s = S.settings.find(s => s.key === d.v), num = /_(days|per_kit)$/.test(s.key);
    form(s.label, [['value', 'Value', num ? 'number' : 'area']], s, v => { if (num && !/^\d{1,3}$/.test(v.value || '')) throw new Error('Please enter a whole number.'); return patch('settings', s, v); }, { note: /template(_syria)?$/.test(s.key) ? 'Filled in automatically: {name} {product} {idea} {code} {due} {folder}' : '' });
  },
  undo: d => act(() => db.undo(+d.i), 'Undone'),
  bulk(d) {
    const ids = [...picked], end = async fn => { await fn(); picked.clear(); };
    if (d.v === 'sent') {
      const list = ids.map(row).filter(r => r?.idea_id && !r.sent); if (!list.length) return toast('These ideas are already sent, or there is no idea.');
      return form(`Mark ${list.length} idea${list.length === 1 ? '' : 's'} as sent?`, [], {}, () => end(async () => { for (const r of list) await db.markStep({ p_idea: r.idea_id, p_step: 'sent' }); }), { button: 'Mark sent' });
    }
    if (d.v === 'due') return form(`Set a due date for ${ids.length}`, [['due_override', 'Due date (empty for automatic)', 'date']], {}, v => end(() => db.update('tracks', ids, v)));
    if (d.v === 'snooze') return form(`Remind ${ids.length} later`, [['snooze_until', 'No reminders before', 'date']], { snooze_until: L.addDays(today(), 3) }, v => end(() => db.update('tracks', ids, v)));
    act(() => end(() => db.update('tracks', ids, { active: d.v === 'active' })), d.v === 'active' ? 'Made active' : 'Put on hold');
  },
};
$('#add').onclick = () => form('Add affiliate', [...AFF, ['product', 'Kit', 'select', [...PRODUCTS, ['both', 'Both']]], ['kit_order', 'Kit order'], ['kit_date', 'Kit sent on', 'date']], { kind: 'ambassador', market, kit_date: today() }, async v => {
  const { product, kit_order, kit_date, ...x } = cleanAff(v), n = await db.insert('affiliates', x);
  for (const p of product === 'both' ? ['Anti-Aging', 'Hair'] : [product]) await db.insert('tracks', { affiliate_id: n.id, product: p, kit_order, kit_date });
  location.hash = `#/a/${n.id}`;
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]'); if (b) return DO[b.dataset.do](b.dataset);
  const r = e.target.closest('tr.go'); if (r && !e.target.closest('a,input') && !e.target.querySelector('input')) location.hash = `#/a/${r.dataset.a}`;
});
main.addEventListener('input', e => { if (e.target.id === 'q') { if (tab === 'affiliates') F.q = e.target.value; else Q[tab] = e.target.value; draw(); } });
main.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'fp') F.product = t.value; else if (t.id === 'fs') F.sort = t.value; else if (t.id === 'fi') Q.state = t.value; else if (t.id === 'tk') Q.kit = t.value; else if (t.id === 'to') Q.order = t.value;
  else if (t.id === 'pickall') for (const r of L.filterBoard(S.board, F)) picked[t.checked ? 'add' : 'delete'](r.track_id);
  else if (t.dataset.pick) picked[t.checked ? 'add' : 'delete'](+t.dataset.pick); else return;
  draw();
});
addEventListener('hashchange', () => { if (S) route(); });
let seen = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && S && !dlg.open && Date.now() - seen > 60000) { seen = Date.now(); refresh().catch(() => {}); } });

/* ---------- start ---------- */
const PENDING = 'vya-sign-in-email';
const pending = () => { try { const p = JSON.parse(localStorage.getItem(PENDING)); return p && Date.now() - p.at < 36e5 ? p.email : ''; } catch { return ''; } };
const signInError = m => /expired|invalid/i.test(m) ? 'That code is wrong or too old. Use the code in the newest email, or ask for a new one.'
  : /rate limit|security purposes|only request/i.test(m) ? 'A code was sent a moment ago. Wait a minute, then try again.'
  : /not authorized/i.test(m) ? 'Codes cannot be emailed to this address yet.' : m;
function login(msg = '', email = pending()) {
  S = null; $('#side').hidden = true; if (dlg.open) dlg.close();
  if (email) return codeStep(email, msg);
  main.innerHTML = `<section class="card login"><h1>VYA Affiliates</h1><form id="login" novalidate><label>Email<input id="email" type="email" autocomplete="email" inputmode="email"></label><button class="primary">Email me a sign-in code</button><p id="lmsg" role="status" class="soft">${esc(msg)}</p></form></section>`;
  $('#login').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('button'), to = $('#email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { $('#lmsg').textContent = 'Please enter your email.'; return; }
    b.disabled = true;
    try { await db.signIn(to); localStorage.setItem(PENDING, JSON.stringify({ email: to, at: Date.now() })); codeStep(to); } catch (x) { $('#lmsg').textContent = signInError(x.message); b.disabled = false; }
  };
}
function codeStep(email, msg = '') {
  main.innerHTML = `<section class="card login"><h1>VYA Affiliates</h1><form id="code" novalidate><p>We emailed a sign-in code to <b>${esc(email)}</b>. Type it here.</p><label>Code<input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9]*"></label><button class="primary">Sign in</button><p id="lmsg" role="status" class="soft">${esc(msg)}</p><p class="small soft">The code works on any phone or computer. If the email only has a link, open it on this device.</p><p><button type="button" class="link" id="again">Send a new code</button> <button type="button" class="link" id="other">Use another email</button></p></form></section>`;
  $('#otp').focus();
  $('#code').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.primary'), code = $('#otp').value.replace(/\D/g, '');
    if (code.length < 6) { $('#lmsg').textContent = 'Please type the code from the email.'; return; }
    b.disabled = true; $('#lmsg').textContent = 'Signing in…';
    try { await db.verify(email, code); localStorage.removeItem(PENDING); } catch (x) { $('#lmsg').textContent = signInError(x.message); b.disabled = false; }
  };
  $('#again').onclick = async () => { try { await db.signIn(email); localStorage.setItem(PENDING, JSON.stringify({ email, at: Date.now() })); $('#lmsg').textContent = 'A new code is on its way. Use the newest email.'; } catch (x) { $('#lmsg').textContent = signInError(x.message); } };
  $('#other').onclick = () => { localStorage.removeItem(PENDING); login('', ''); };
}
async function start() {
  if (!await db.user()) return login();
  try { ALL = await db.load(); view(); } catch (e) {
    main.innerHTML = `<div class="card empty"><p>The data could not be loaded: ${esc(e.message)}</p><br><button id="retry">Try again</button></div>`; $('#retry').onclick = start; return;
  }
  if (!S.settings.length) { await db.signOut(); return login('This email does not have access.'); }
  route();
}
db = local && new URLSearchParams(location.search).has('demo') ? await (await import('../tests/demo-db.js')).demoDb() : liveDb();
db.onAuth(e => { if (e === 'SIGNED_OUT') login('', ''); else if (e === 'SIGNED_IN' && !S) { localStorage.removeItem(PENDING); start(); } });
start();
