import test from 'node:test'; import assert from 'node:assert/strict'; import * as L from '../js/logic.js';
const eq = assert.deepEqual;
test('text is always escaped and only web links are allowed', () => {
  eq(L.esc(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;'); eq(L.esc(null), '');
  eq(L.safeUrl('javascript:alert(1)'), ''); eq(L.safeUrl('data:text/html,x'), ''); eq(L.safeUrl('nothing'), ''); eq(L.safeUrl('https://a.com/b'), 'https://a.com/b');
});
test('dates do not move with the time zone', () => {
  eq(L.longDate('2026-12-24'), 'Thursday 24 December'); eq(L.addDays('2026-12-30', 3), '2027-01-02'); eq(L.addDays('2028-03-01', -1), '2028-02-29');
  eq(L.beirutToday(new Date('2026-12-18T22:30:00Z')), '2026-12-19'); eq(L.beirutToday(new Date('2026-07-18T21:30:00Z')), '2026-07-19'); eq(L.fmtDate(null), '');
});
test('due text', () => {
  const d = (days_left, active = true) => L.dueText({ days_left, active }); eq([d(0), d(1), d(5), d(-1), d(-9), d(null), d(-3, false)], ['Due today', 'In 1 day', 'In 5 days', '1 day late', '9 days late', '', '']);
});
test('phone numbers', () => {
  eq(L.normalizePhone('+961 70 000 111'), '+96170000111'); eq(L.normalizePhone('70 000 111'), '+96170000111'); eq(L.normalizePhone('03 000 111'), '+9613000111'); eq(L.normalizePhone('00961 70000111'), '+96170000111'); eq(L.normalizePhone('96170000111'), '+96170000111'); eq(L.normalizePhone('+20 100 000 0000'), '+201000000000'); eq(L.normalizePhone(''), null); eq(L.normalizePhone('12'), undefined); eq(L.normalizePhone('hello'), undefined);
});
test('instagram links', () => { eq(L.instagramUrl('@a.b_c'), 'https://www.instagram.com/a.b_c/'); eq(L.instagramUrl('instagram.com/abc/?x=1'), 'https://www.instagram.com/abc/'); eq(L.instagramUrl('https://www.instagram.com/abc/'), 'https://www.instagram.com/abc/'); eq(L.instagramUrl('not a name'), ''); eq(L.instagramUrl(null), ''); });
test('message template', () => {
  const r = { name: 'Maya Example', product: 'Hair', script: 'Say {code} and $& now', code: null, next_due: '2026-12-24', drive_folder: null };
  eq(L.fillTemplate('{name}|{product}|{idea}|{code}|{due}|{folder}|{other}', r), 'Maya|Hair kit|Say {code} and $& now|coming soon|Thursday 24 December|(link coming soon)|{other}');
  eq(L.fillTemplate('{idea}', { name: 'A', reference_url: 'https://x.y' }), 'https://x.y'); eq(L.whatsappUrl('+96170000111', 'a b&c'), 'https://wa.me/96170000111?text=a%20b%26c'); eq(L.whatsappUrl(null, 'x'), '');
});
const R = (name, o = {}) => ({ name, product: 'Hair', tags: [], active: true, next_due: '2026-12-20', last_video: null, ...o });
test('search, filters and sorting', () => {
  const rows = [R('Léa B', { next_due: '2026-12-25' }), R('Adam', { tags: ['Overdue', 'Needs idea'], next_due: '2026-12-01', product: 'Anti-Aging', code: 'ADAM10' }), R('Zed', { active: false, next_due: '2026-01-01' }), R('No date', { next_due: null })], names = o => L.filterBoard(rows, o).map(r => r.name);
  eq(names({}), ['Adam', 'Léa B', 'No date', 'Zed']); eq(names({ q: 'lea' }), ['Léa B']); eq(names({ q: 'adam10 anti' }), ['Adam']); eq(names({ tags: ['Overdue', 'Needs idea'] }), ['Adam']); eq(names({ tags: ['Overdue', 'On hold'] }), []); eq(names({ product: 'Hair', sort: 'name' }), ['Léa B', 'No date', 'Zed']); eq(L.countTags(rows).Overdue, 1);
});
test('today groups leave out affiliates on hold', () => {
  const g = L.todayGroups([R('A', { tags: ['Idea not sent'] }), R('B', { tags: ['Idea not sent'], active: false }), R('C', { tags: ['Waiting for video'], remind_today: true }), R('D', { tags: ['Needs idea', 'Please confirm'] })]);
  eq(g.map(x => [x.title, x.rows.map(r => r.name).join()]), [['Please confirm', 'D'], ['Remind today', 'C'], ['Send the idea', 'A'], ['Needs an idea', 'D']]);
});
test('only changed fields are saved', () => { eq(L.changed({ a: 1, b: null, c: 'x', d: true }, { a: 1, b: null, c: null, d: false }), { c: null, d: false }); eq(L.changed({}, { a: null, b: 'n' }), { b: 'n' }); });
test('history wording', () => { eq(L.describeChange({ table_name: 'ideas', action: 'update', old: { sent: false, updated_at: 1 }, new: { sent: true, updated_at: 2 } }), 'Idea changed: sent'); eq(L.describeChange({ table_name: 'videos', action: 'insert' }), 'Video added'); });
test('timeline: by due date, name or kit, filtered by kit, on hold last', () => {
  const b = (affiliate_id, name, product, next_due, active = true) => ({ affiliate_id, name, product, next_due, active });
  const rows = [b(1, 'A', 'Hair', '2026-12-20'), b(2, 'B', 'Hair', '2026-12-01', false), b(3, 'C', 'Hair', '2026-12-25'), b(3, 'C', 'Anti-Aging', '2026-12-05'), b(4, 'D', 'Hair', null)];
  const show = o => L.timelineGroups(rows, o).map(g => g.title + ':' + g.people.map(p => p.name + p.rows.map(r => r.product[0]).join('')).join(' ')).join(' | ');
  eq(show({}), ':CAH AH DH BH'); eq(show({ sort: 'name' }), ':AH BH CAH DH'); eq(show({ sort: 'skin' }), 'Skin:CA | Hair:AH CH DH BH'); eq(show({ sort: 'hair' }), 'Hair:AH CH DH BH | Skin:CA');
  eq(show({ product: 'Anti-Aging' }), ':CA'); eq(show({ product: 'Anti-Aging', sort: 'hair' }), 'Skin:CA'); eq(L.timelineGroups([], {}), []);
});
test('timeline: the window reaches back to the kit, at most half a year', () => {
  const t = '2026-12-19', w = L.timeWindow(t); eq(w.from, '2026-11-07'); eq(w.ticks.length, 10); eq(w.ticks.includes(t), true); eq(Math.round(w.at(t)), 67); eq(w.at('2020-01-01'), 1); eq(w.at('2030-01-01'), 99);
  eq(L.timeWindow(t, '2026-12-10').from, '2026-11-07'); const k = L.timeWindow(t, '2026-09-20'); eq(k.from <= '2026-09-20', true); eq(k.ticks.includes(t), true); eq(L.timeWindow(t, '2024-01-01').from, '2026-06-20');
});
test('ideas: every Arabic sentence stands on its own line and reads from the right', () => {
  const k = s => L.ideaLines(s).map(l => [l.kind, l.rtl, l.text]);
  eq(k('Open and say «هيدا وجّي» in the first 2 seconds. End with «مع كودي».'), [['line', false, 'Open and say'], ['say', true, '«هيدا وجّي»'], ['line', false, 'in the first 2 seconds. End with'], ['say', true, '«مع كودي»']]);
  eq(k('*1. Start*\nSay:\n«session 2، 5 دقايق كل أسبوعين»\n\n\n"My code"'), [['head', false, '1. Start'], ['line', false, 'Say:'], ['say', true, '«session 2، 5 دقايق كل أسبوعين»'], ['gap', false, ''], ['say', false, '"My code"']]);
  eq(L.ideaText('*1. Start*\nSay:\n«session 2، دقايق كل أسبوعين»'), '*1. Start*\nSay:\n\u200F«session 2، دقايق كل أسبوعين»');
  eq(k('An English «Myth or fact?» stays in its line'), [['line', false, 'An English «Myth or fact?» stays in its line']]); eq(L.ideaLines(null), []); eq(L.ideaText('Plain idea'), 'Plain idea');
});
test('tiktok links', () => { eq(L.tiktokUrl('@a.b_c'), 'https://www.tiktok.com/@a.b_c'); eq(L.tiktokUrl('tiktok.com/@abc?x=1'), 'https://www.tiktok.com/@abc'); eq(L.tiktokUrl('https://www.tiktok.com/@abc'), 'https://www.tiktok.com/@abc'); eq(L.tiktokUrl('not a name'), ''); eq(L.tiktokUrl(null), ''); });
test('kit wording', () => {
  const k = (kits, treatments_done, treatments_est) => L.kitText({ kits, treatments_done, treatments_est, treatments_total: kits * 3 });
  eq([k(0, 0, 0), k(1, 0, 0), k(1, 2, 2), k(1, 2, 3), k(2, 1, 2), k(1, 3, 3), k(1, 4, 4)], ['No kit on record', '1 kit, 3 treatments, none seen yet', '1 kit, 2 of 3 treatments seen, 1 left', '1 kit, 2 of 3 treatments seen, about 0 left', '2 kits, 1 of 6 treatments seen, about 4 left', '1 kit, 3 of 3 treatments seen, 0 left', '1 kit, 4 of 3 treatments seen, 0 left']);
});

test('Syrian phone numbers', () => { eq(L.normalizePhone('0991 234 567', '963'), '+963991234567'); eq(L.normalizePhone('963991234567', '963'), '+963991234567'); eq(L.normalizePhone('+961 70 123 456', '963'), '+96170123456'); eq(L.normalizePhone('70 123 456'), '+96170123456'); });
