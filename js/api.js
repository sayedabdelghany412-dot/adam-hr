// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
// Data access. Production = Supabase (central PostgreSQL + Auth + Realtime + Storage + Edge Function).
// Test mode = the local test server (tests/dev_server.py) running the SAME SQL files.
// The browser keeps NO business data: every read and write goes to the central database.
// The only thing stored on the device is its device token (a credential, like a session).

const CFG = window.APP_CONFIG || {};
const DEVICE_KEY = 'adamhr_device_token';
const PAGE = 1000;

export class ApiError extends Error {
  constructor(msg, code, hint) { super(clean(msg)); this.code = code; this.hint = hint; }
}
function clean(m) {
  if (!m) return 'Unexpected error';
  m = String(m);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Cannot reach the server. Check the internet connection and try again.';
  if (/JWT expired/i.test(m)) return 'Your session has expired. Please sign in again.';
  if (/Database error saving new user|not authorized to register/i.test(m)) return 'This e-mail address is not authorized to register. Ask the administrator to add it first.';
  if (/Invalid login credentials/i.test(m)) return 'Wrong e-mail or password.';
  if (/Email not confirmed/i.test(m)) return 'Please confirm your e-mail address first (check your inbox).';
  return m.replace(/^.*?ERROR:\s*/, '');
}

export const device = {
  token() { try { return localStorage.getItem(DEVICE_KEY) || ''; } catch { return ''; } },
  set(t) { localStorage.setItem(DEVICE_KEY, t); },
  clear() { localStorage.removeItem(DEVICE_KEY); },
};

// ------------------------------------------------------------------ Supabase backend
function supabaseBackend() {
  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey || /YOUR-/.test(CFG.supabaseUrl + CFG.supabaseAnonKey)) {
    throw new ApiError('ADAM HR is not configured yet: enter the Supabase URL and anon key in js/config.js (see docs/DEPLOYMENT_GUIDE.md).');
  }
  // every request carries this device's token so the database can check the device
  const fetchWithDevice = (url, opts = {}) => {
    const headers = new Headers(opts.headers || {});
    const t = device.token();
    if (t) headers.set('x-device-token', t);
    return fetch(url, { ...opts, headers });
  };
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
    global: { fetch: fetchWithDevice },
  });
  const unwrap = ({ data, error }) => { if (error) throw new ApiError(error.message, error.code, error.hint); return data; };
  const bucket = CFG.attachmentsBucket || 'hr-attachments';
  return {
    mode: 'supabase',
    async getUser() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; },
    async signIn(email, password) { return unwrap(await sb.auth.signInWithPassword({ email, password })).user; },
    async signUp(email, password, name) {
      return unwrap(await sb.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: location.origin + location.pathname } }));
    },
    async resetPassword(email) { unwrap(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
    async updatePassword(password) { unwrap(await sb.auth.updateUser({ password })); },
    async signOut() { await sb.auth.signOut(); },
    onAuth(cb) { sb.auth.onAuthStateChange((event, session) => cb(event, session ? session.user : null)); },
    async select(table, o = {}) {
      const out = [];
      for (let from = 0; ; from += PAGE) {
        let q = sb.from(table).select(o.columns || '*');
        for (const [k, v] of Object.entries(o.eq || {})) q = q.eq(k, v);
        q = q.order(o.order || 'id', { ascending: o.ascending !== false }).range(from, from + PAGE - 1);
        const rows = unwrap(await q);
        out.push(...rows);
        if (rows.length < PAGE || (o.limit && out.length >= o.limit)) break;
      }
      return o.limit ? out.slice(0, o.limit) : out;
    },
    async rpc(fn, args = {}) { return unwrap(await sb.rpc(fn, args)); },
    subscribe(tables, onChange) {
      let ch = sb.channel('adamhr-live-' + Math.random().toString(36).slice(2));
      for (const t of tables) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => onChange(t, p));
      ch.subscribe();
      return () => sb.removeChannel(ch);
    },
    async upload(path, file) { unwrap(await sb.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type })); return path; },
    async fileUrl(path) { return unwrap(await sb.storage.from(bucket).createSignedUrl(path, 300)).signedUrl; },
    // the Edge Function (e-mail reports, test e-mail, password reset by admin)
    async fn(body) {
      const { data, error } = await sb.functions.invoke(CFG.functionName || 'adam-hr', { body });
      if (error) {
        let msg = error.message;
        try { const j = await error.context.json(); msg = j.error || msg; } catch { /* keep */ }
        throw new ApiError(msg);
      }
      if (data && data.error) throw new ApiError(data.error);
      return data;
    },
  };
}

// ------------------------------------------------------------------ Local test backend
function testBackend() {
  const KEY = 'adamhr_test_session'; // only the TEST login id (stand-in for Supabase's session token)
  let user = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  const listeners = [];
  async function post(path, body, raw) {
    const headers = { 'X-User-Id': user ? user.id : '', 'x-device-token': device.token() };
    if (!raw) headers['Content-Type'] = 'application/json';
    const r = await fetch(path, { method: 'POST', headers, body: raw ? body : JSON.stringify(body) });
    const j = await r.json().catch(() => ({ error: 'Bad response from the test server' }));
    if (!r.ok || j.error) throw new ApiError(j.error || r.statusText, j.code, j.hint);
    return j;
  }
  return {
    mode: 'test',
    async getUser() { return user; },
    async signIn(email, password) {
      user = (await post('/__test/login', { email, password })).user;
      sessionStorage.setItem(KEY, JSON.stringify(user));
      listeners.forEach((cb) => cb('SIGNED_IN', user));
      return user;
    },
    async signUp(email, password, name) { return { user: (await post('/__test/signup', { email, password, name })).user, session: null }; },
    async resetPassword() { throw new ApiError('Password reset e-mails are only available with Supabase.'); },
    async updatePassword() { throw new ApiError('Not available in test mode.'); },
    async signOut() { user = null; sessionStorage.removeItem(KEY); listeners.forEach((cb) => cb('SIGNED_OUT', null)); },
    onAuth(cb) { listeners.push(cb); },
    async select(table, o = {}) { return (await post('/__test/select', { table, ...o })).data; },
    async rpc(fn, args = {}) { return (await post('/__test/rpc', { fn, args })).data; },
    subscribe(tables, onChange) {
      let last = null;
      const t = setInterval(async () => {
        try {
          const v = (await (await fetch('/__test/version')).json()).version;
          if (last !== null && v !== last) onChange('*', {});
          last = v;
        } catch { /* server stopped */ }
      }, 2000);
      return () => clearInterval(t);
    },
    async upload(path, file) { await post('/__test/upload?path=' + encodeURIComponent(path), file, true); return path; },
    async fileUrl(path) { return '/__test/file?path=' + encodeURIComponent(path) + '&uid=' + encodeURIComponent(user ? user.id : ''); },
    async fn(body) { return (await post('/__test/function', body)).data; },
  };
}

let backend;
export function api() {
  if (!backend) backend = CFG.mode === 'test' ? testBackend() : supabaseBackend();
  return backend;
}
export const isTest = () => CFG.mode === 'test';
