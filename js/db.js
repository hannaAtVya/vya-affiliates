import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
export function liveDb() {
  const c = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const all = async (table, order) => {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const page = ok(await c.from(table).select('*').order(order).range(from, from + 999));
      out.push(...page); if (page.length < 1000) return out;
    }
  };
  return {
    async user() { return (await c.auth.getSession()).data.session?.user ?? null; },
    onAuth(fn) { c.auth.onAuthStateChange((e) => setTimeout(() => fn(e), 0)); },
    async signIn(email) { ok(await c.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } })); },
    async verify(email, token) { ok(await c.auth.verifyOtp({ email, token, type: 'email' })); },
    async signOut() { await c.auth.signOut(); },
    async load() {
      const [board, affiliates, tracks, ideas, videos, settings] = await Promise.all([all('board', 'track_id'), all('affiliates', 'id'), all('tracks', 'id'), all('ideas', 'id'), all('videos', 'id'), all('settings', 'key')]);
      return { board, affiliates, tracks, ideas, videos, settings };
    },
    async insert(table, row) { return ok(await c.from(table).insert(row).select().single()); },
    async update(table, ids, patch) {
      const k = table === 'settings' ? 'key' : 'id', list = [].concat(ids);
      const rows = ok(await c.from(table).update(patch).in(k, list).select(k));
      if (rows.length !== list.length) throw new Error('Not everything was saved. Refresh and try again.');
    },
    async remove(table, id) { if (!ok(await c.from(table).delete().eq('id', id).select('id')).length) throw new Error('Nothing was deleted. Refresh and try again.'); },
    async setIdea(p) { return ok(await c.rpc('set_idea', p)); },
    async logOther(p) { return ok(await c.rpc('log_other_video', p)); },
    async markStep(p) { ok(await c.rpc('mark_step', p)); },
    async undo(id) { ok(await c.rpc('undo', { p_activity: id })); },
    async activity() { return ok(await c.from('activity').select('*').neq('actor', 'import').order('id', { ascending: false }).limit(300)); },
  };
}
