// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { api, device, isTest } from './api.js';
import { esc, $, $$, COPYRIGHT, debounce, initials } from './util.js';
import { ICON, toast, ok, fail, modal, busy, formData } from './ui.js';

const app = $('#app');
const S = { session: null, page: null, unsub: null, liveHandlers: new Set() };

const ADMIN_NAV = [
  ['dashboard', 'Dashboard', 'dashboard'], ['employees', 'Employees', 'users'], ['attendance', 'Attendance', 'clock'],
  ['permissions', 'Permission Requests', 'hand'], ['leave', 'Leave Management', 'calendar'], ['evaluation', 'Employee Evaluation', 'star'],
  ['reports', 'Reports', 'report'], ['access', 'Devices & Access', 'device'], ['email', 'Email Settings', 'mail'],
  ['settings', 'System Settings', 'settings'],
];
const EMP_NAV = [
  ['home', 'Sign In / Sign Out', 'clock'], ['history', 'My Attendance History', 'history'], ['permission', 'Request Permission', 'hand'],
  ['leave', 'Request Leave', 'calendar'], ['requests', 'My Requests', 'list'], ['summary', 'My Attendance Summary', 'chart'],
  ['about', 'About ADAM HR', 'info'],
];

const copyrightHtml = () => `<div class="copyright"><b>ADAM HR</b><br>Developed &amp; Owned by <b>Sayed Abdelghany</b><br>All Rights Reserved.</div>`;
const testBanner = () => (isTest() ? '<div class="test-banner">TEST MODE - local test database, not the live system</div>' : '');

// ------------------------------------------------------------------ boot
async function boot() {
  let user;
  try { user = await api().getUser(); } catch (e) { return fatal(e.message); }
  if (!user) return authScreen();
  try { S.session = await api().rpc('session_info'); } catch (e) { return authScreen(e.message); }
  const s = S.session;
  if (!s.profile) return messageScreen('Account not found', 'Your sign-in worked, but no ADAM HR account exists for it. Contact the administrator.', true);
  if (s.profile.status === 'pending') return messageScreen('Waiting for approval', 'Your registration was received. The administrator must approve your account before you can use ADAM HR.', true, true);
  if (s.profile.status === 'rejected') return messageScreen('Registration not approved', 'The administrator did not approve this registration.' + (s.profile.review_note ? ` Note: ${esc(s.profile.review_note)}` : ''), true);
  if (s.profile.status !== 'active') return messageScreen('Account disabled', 'Your account is not active. Contact the administrator.', true);
  if (s.profile.role === 'admin') return adminShell();
  if (!s.employee) return messageScreen('Not linked to an employee', 'Your account is approved but not linked to an employee record yet. Contact the administrator.', true, true);
  if (s.device.status !== 'approved') return deviceGate();
  return employeeShell();
}

function fatal(msg) {
  app.innerHTML = `${testBanner()}<div class="gate"><div class="card"><div class="card-b" style="display:grid;gap:14px">
    <div class="brand-mark lg"></div><h2>ADAM HR cannot start</h2><div class="notice bad">${esc(msg)}</div>${copyrightHtml()}</div></div></div>`;
}

function messageScreen(title, text, withSignOut, withRefresh) {
  app.innerHTML = `${testBanner()}<div class="gate"><div class="card"><div class="card-b" style="display:grid;gap:16px">
    <div style="display:flex;gap:12px;align-items:center"><div class="brand-mark lg">A</div><div><b>ADAM HR</b><div class="muted small">${esc(S.session?.profile?.email || '')}</div></div></div>
    <h2>${esc(title)}</h2><p style="margin:0;color:var(--ink-2)">${text}</p>
    <div class="btn-row">${withRefresh ? `<button class="btn primary" data-refresh>${ICON.refresh} Check again</button>` : ''}
    ${withSignOut ? `<button class="btn" data-signout>${ICON.logout} Sign out</button>` : ''}</div>
    ${copyrightHtml()}</div></div></div>`;
  const r = $('[data-refresh]'); if (r) r.onclick = () => boot();
  const so = $('[data-signout]'); if (so) so.onclick = signOut;
}

async function signOut() {
  if (S.unsub) { S.unsub(); S.unsub = null; }
  await api().signOut();
  S.session = null;
  location.hash = '';
  boot();
}

// ------------------------------------------------------------------ sign in / register / reset
function authScreen(errorMsg) {
  let tab = 'signin';
  const render = () => {
    app.innerHTML = `${testBanner()}<div class="auth">
      <aside class="auth-side">
        <div style="display:flex;gap:12px;align-items:center"><div class="brand-mark lg" style="background:#fff;color:var(--navy-800)">A</div>
          <div><h1>ADAM HR</h1><div style="color:#9fb3cf">HR Management &amp; Attendance</div></div></div>
        <div><p class="lead">One central system for attendance, permissions, leave, evaluations and reports - on every authorized device, in real time.</p>
          <ul><li>Sign in / sign out with exact server time (Cairo)</li><li>Permission &amp; leave requests with approvals</li>
          <li>Automatic attendance &amp; punctuality evaluation</li><li>Daily and monthly reports by e-mail, PDF and Excel</li></ul></div>
        ${copyrightHtml()}
      </aside>
      <main class="auth-main"><div class="auth-card">
        <h2>${tab === 'signin' ? 'Sign in' : tab === 'signup' ? 'Create your account' : 'Reset password'}</h2>
        <p class="muted" style="margin:0">${tab === 'signup' ? 'Only e-mail addresses authorized by the administrator can register.' : tab === 'reset' ? 'We will e-mail you a reset link.' : 'Welcome to ADAM HR.'}</p>
        <div class="auth-tabs"><button data-tab="signin" class="${tab === 'signin' ? 'on' : ''}">Sign in</button><button data-tab="signup" class="${tab === 'signup' ? 'on' : ''}">Register</button></div>
        <form novalidate>
          ${tab === 'signup' ? '<label class="field">Full name<input name="name" type="text" autocomplete="name" required></label>' : ''}
          <label class="field">E-mail<input name="email" type="email" autocomplete="username" required></label>
          ${tab !== 'reset' ? `<label class="field">Password<input name="password" type="password" autocomplete="${tab === 'signup' ? 'new-password' : 'current-password'}" required minlength="8"></label>` : ''}
          ${tab === 'signup' ? '<label class="field">Confirm password<input name="password2" type="password" autocomplete="new-password" required></label>' : ''}
          <div class="err" data-err>${esc(errorMsg || '')}</div>
          <button class="btn primary block" type="submit">${tab === 'signin' ? ICON.login + ' Sign in' : tab === 'signup' ? 'Register' : 'Send reset link'}</button>
          ${tab === 'signin' ? '<button class="btn ghost block" type="button" data-tab="reset">Forgot password?</button>' : ''}
          ${tab === 'reset' ? '<button class="btn ghost block" type="button" data-tab="signin">Back to sign in</button>' : ''}
        </form>
        <div class="copyright" style="margin-top:28px;text-align:center">ADAM HR - Developed &amp; Owned by Sayed Abdelghany - All Rights Reserved.</div>
      </div></main></div>`;
    $$('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; errorMsg = ''; render(); }; });
    const form = $('form');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = formData(form);
      const err = $('[data-err]');
      err.textContent = '';
      const btn = form.querySelector('[type=submit]');
      await busy(btn, async () => {
        try {
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) throw new Error('Enter a valid e-mail address.');
          if (tab === 'signin') {
            await api().signIn(f.email, f.password);
            return boot();
          }
          if (tab === 'reset') { await api().resetPassword(f.email); err.innerHTML = '<span style="color:var(--ok)">If the address has an account, a reset link was sent.</span>'; return; }
          if (f.name.length < 2) throw new Error('Enter your full name.');
          if (f.password.length < 8) throw new Error('The password must be at least 8 characters.');
          if (f.password !== f.password2) throw new Error('The passwords do not match.');
          const r = await api().signUp(f.email, f.password, f.name);
          if (r && r.session) return boot();
          tab = 'signin';
          render();
          $('[data-err]').innerHTML = '<span style="color:var(--ok)">Registration received. Sign in now - the administrator must approve your account before you can use ADAM HR.</span>';
          $('[name=email]').value = f.email;
        } catch (e2) { err.textContent = e2.message; }
      });
    };
  };
  render();
}

// ------------------------------------------------------------------ device registration (employees)
function deviceGate() {
  const d = S.session.device;
  const st = d.status;
  const text = {
    none: 'This device is not registered for ADAM HR yet. Register it below; the administrator must approve it before you can sign in or sign out.',
    pending: `This device ("${esc(d.name)}") is waiting for administrator approval.`,
    rejected: 'The administrator rejected this device. You can register it again or use an authorized device.',
    revoked: 'Access from this device was revoked by the administrator. You can request it again.',
    other_user: 'This device is registered to another employee. Use your own authorized device.',
  }[st] || 'This device is not authorized.';
  app.innerHTML = `${testBanner()}<div class="gate"><div class="card"><div class="card-b" style="display:grid;gap:16px">
    <div style="display:flex;gap:12px;align-items:center"><div class="brand-mark lg">A</div><div><b>${esc(S.session.employee.full_name)}</b>
      <div class="muted small">${esc(S.session.employee.employee_code)} - ${esc(S.session.profile.email)}</div></div></div>
    <h2>${ICON.device.replace('<svg', '<svg style="width:20px;height:20px;vertical-align:-4px"')} Device authorization</h2>
    <div class="notice ${st === 'pending' ? '' : 'warn'}">${text}</div>
    ${['none', 'rejected', 'revoked', 'other_user'].includes(st) ? `<form class="grid" style="display:grid;gap:12px">
      <label class="field">Device name<input name="name" type="text" placeholder="e.g. Ahmed's phone" value="${esc(guessDeviceName())}" required></label>
      <button class="btn primary" type="submit">${ICON.shield} Register this device</button></form>` : ''}
    <div class="btn-row">${st === 'pending' ? `<button class="btn primary" data-refresh>${ICON.refresh} Check approval</button>` : ''}
      <button class="btn" data-signout>${ICON.logout} Sign out</button></div>
    ${copyrightHtml()}</div></div></div>`;
  const form = $('form');
  if (form) form.onsubmit = async (e) => {
    e.preventDefault();
    await busy(form.querySelector('button'), async () => {
      const r = await api().rpc('register_device', { p_name: form.name.value.trim(), p_user_agent: navigator.userAgent });
      device.set(r.token);
      ok(r.message);
      boot();
    });
  };
  const r = $('[data-refresh]'); if (r) r.onclick = () => boot();
  $('[data-signout]').onclick = signOut;
  if (st === 'pending') {   // notice the administrator's decision without the employee having to tap anything
    const timer = setInterval(async () => {
      if (!$('[data-refresh]')) return clearInterval(timer);
      try {
        const s = await api().rpc('session_info');
        if (s?.device?.status !== 'pending') { clearInterval(timer); boot(); }
      } catch { /* offline for a moment: try again next time */ }
    }, 10000);
  }
}

function guessDeviceName() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android phone' : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Windows/.test(ua) ? 'Windows PC' : /Mac/.test(ua) ? 'Mac' : 'Device';
  return `${(S.session.employee?.full_name || S.session.profile.full_name || '').split(' ')[0]} - ${os}`.trim();
}

// ------------------------------------------------------------------ page context
function makeCtx(content, setTitle) {
  return {
    root: content, session: S.session, api: api(), setTitle,
    onLive(fn) { S.liveHandlers.add(fn); },
    reloadSession: async () => { S.session = await api().rpc('session_info'); return S.session; },
    go: (r) => { location.hash = '#/' + r; },
  };
}

async function loadPage(mod, ctx) {
  S.liveHandlers.clear();
  ctx.root.innerHTML = '<div class="empty">Loading...</div>';
  try { await mod.render(ctx); }
  catch (e) { ctx.root.innerHTML = `<div class="notice bad">${esc(e.message)}</div>`; console.error(e); }
}

// ------------------------------------------------------------------ admin shell
const ADMIN_PAGES = {
  dashboard: () => import('./pages/dashboard.js'), employees: () => import('./pages/employees.js'),
  attendance: () => import('./pages/attendance.js'), permissions: () => import('./pages/permissions.js'),
  leave: () => import('./pages/leave.js'), evaluation: () => import('./pages/evaluation.js'),
  reports: () => import('./pages/reports.js'), access: () => import('./pages/access.js'),
  email: () => import('./pages/email.js'), settings: () => import('./pages/settings.js'), about: () => import('./pages/about.js'),
};

function adminShell() {
  const s = S.session;
  app.innerHTML = `${testBanner()}<div class="shell">
    <aside class="sidebar">
      <div class="brand"><div class="brand-mark">A</div><div><b>ADAM HR</b><small>Owner Dashboard</small></div></div>
      <nav class="nav">${ADMIN_NAV.map(([r, l, i]) => `<a href="#/${r}" data-r="${r}">${ICON[i]}<span>${l}</span><span class="badge hidden" data-badge="${r}"></span></a>`).join('')}
        <div class="nav-sep"></div><a href="#/about" data-r="about">${ICON.info}<span>About ADAM HR</span></a></nav>
      <div class="side-foot">ADAM HR v1.0<br>Developed &amp; Owned by Sayed Abdelghany<br>All Rights Reserved.</div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="icon-btn menu-btn" data-menu aria-label="Menu">${ICON.menu}</button>
        <div class="title" data-title>Dashboard</div><div class="spacer"></div>
        <button class="icon-btn" data-bell aria-label="Notifications">${ICON.bell}<span class="dot hidden" data-bell-n></span></button>
        <div class="who"><b>${esc(s.profile.full_name || 'Administrator')}</b><span>Administrator</span></div>
        <button class="icon-btn" data-account aria-label="Account">${ICON.key}</button>
        <button class="icon-btn" data-signout aria-label="Sign out" title="Sign out">${ICON.logout}</button>
      </header>
      <div data-device-banner></div>
      <main class="content" data-content></main>
      <footer class="app-foot"><span class="copyright"><b>ADAM HR</b> - Developed &amp; Owned by <b>Sayed Abdelghany</b> - All Rights Reserved.</span>
        <span class="copyright no-print">Time zone: Africa/Cairo</span></footer>
    </div></div>`;
  const shell = $('.shell');
  $('[data-menu]').onclick = () => shell.classList.toggle('nav-open');
  shell.addEventListener('click', (e) => { if (e.target === shell) shell.classList.remove('nav-open'); });
  $('[data-signout]').onclick = signOut;
  $('[data-account]').onclick = changePassword;
  $('[data-bell]').onclick = showNotifications;
  adminDeviceBanner();
  const content = $('[data-content]');
  const setTitle = (t) => { $('[data-title]').textContent = t; document.title = `${t} - ADAM HR`; };
  const route = async () => {
    const r = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'dashboard';
    const key = ADMIN_PAGES[r] ? r : 'dashboard';
    $$('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === key));
    shell.classList.remove('nav-open');
    const label = (ADMIN_NAV.find((n) => n[0] === key) || [0, 'About ADAM HR'])[1];
    setTitle(label);
    loadPage(await ADMIN_PAGES[key](), makeCtx(content, setTitle));
  };
  window.onhashchange = route;
  route();
  refreshBadges();
  // real-time: any change in the central database refreshes the open page and the badges
  if (S.unsub) S.unsub();
  const live = debounce(() => { refreshBadges(); S.liveHandlers.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }, 600);
  S.unsub = api().subscribe(['attendance_punches', 'attendance_corrections', 'permission_requests', 'leave_requests', 'notifications', 'devices', 'profiles', 'employees'], live);
}

async function refreshBadges() {
  try {
    const unread = (await api().rpc('admin_badges')) || {};
    const set = (k, v) => { const b = $(`[data-badge="${k}"]`); if (b) { b.textContent = v; b.classList.toggle('hidden', !v); } };
    set('permissions', unread.pending_permissions); set('leave', unread.pending_leaves);
    set('access', (unread.pending_users || 0) + (unread.pending_devices || 0));
    const bell = $('[data-bell-n]');
    if (bell) { bell.textContent = unread.unread_notifications; bell.classList.toggle('hidden', !unread.unread_notifications); }
  } catch { /* offline: badges stay */ }
}

async function adminDeviceBanner() {
  const box = $('[data-device-banner]');
  const st = S.session.device.status;
  if (st === 'approved') { box.innerHTML = ''; return; }
  box.innerHTML = `<div style="padding:12px 24px 0"><div class="notice warn" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
    <span style="flex:1">This device is ${st === 'none' ? 'not registered' : 'not authorized (' + esc(st) + ')'}. As administrator you can still manage ADAM HR here, but registering your main device lets you sign in/out and counts toward the 7-device limit.</span>
    <button class="btn sm primary" data-reg>${ICON.device} Register this device</button></div></div>`;
  $('[data-reg]').onclick = (e) => busy(e.currentTarget, async () => {
    const r = await api().rpc('register_device', { p_name: 'Owner - ' + guessDeviceName().split(' - ').pop(), p_user_agent: navigator.userAgent });
    device.set(r.token);
    toast(r.message, r.status === 'approved' ? 'ok' : '');
    S.session = await api().rpc('session_info');
    adminDeviceBanner();
  });
}

async function showNotifications() {
  const rows = await api().select('notifications', { order: 'id', ascending: false, limit: 50 });
  const { dateTime } = await import('./util.js');
  modal({ title: 'Notifications', body: rows.length ? `<div class="list" style="margin:-20px">${rows.map((n) => `<div class="list-item">
      <div class="${n.read_at ? 'dot-out' : 'dot-in'}" style="${n.read_at ? 'background:#cfd6e0' : 'background:var(--orange)'}"></div>
      <div class="grow"><div class="t">${esc(n.title)}</div><div class="s">${esc(n.body || '')}</div><div class="s">${dateTime(n.created_at)}</div></div>
      <a class="btn sm" href="#/${{ permission: 'permissions', leave: 'leave', registration: 'access', device: 'access' }[n.kind] || 'dashboard'}" data-close>Open</a></div>`).join('')}</div>`
      : '<div class="empty">No notifications.</div>',
    buttons: [{ label: 'Close' }, { label: 'Mark all as read', cls: 'primary', onClick: async () => { await api().rpc('mark_notifications_read', {}); refreshBadges(); } }],
    onOpen: (el) => el.querySelectorAll('[data-close]').forEach((a) => a.addEventListener('click', () => el.remove())),
  });
}

function changePassword() {
  modal({ title: 'Change my password', body: `<label class="field">New password<input type="password" name="p1" autocomplete="new-password"></label>
      <label class="field">Confirm new password<input type="password" name="p2" autocomplete="new-password"></label><div class="err" data-e></div>`,
    buttons: [{ label: 'Cancel' }, { label: 'Save password', cls: 'primary', onClick: async (el) => {
      const p1 = el.querySelector('[name=p1]').value, p2 = el.querySelector('[name=p2]').value;
      if (p1.length < 8) { el.querySelector('[data-e]').textContent = 'At least 8 characters.'; return false; }
      if (p1 !== p2) { el.querySelector('[data-e]').textContent = 'The passwords do not match.'; return false; }
      await api().updatePassword(p1); ok('Password changed.');
    } }] });
}

// ------------------------------------------------------------------ employee shell
const EMP_PAGES = {
  home: () => import('./pages/emp-home.js'), history: () => import('./pages/emp-history.js'),
  permission: () => import('./pages/emp-requests.js'), leave: () => import('./pages/emp-requests.js'),
  requests: () => import('./pages/emp-requests.js'), summary: () => import('./pages/emp-history.js'),
  about: () => import('./pages/about.js'),
};

function employeeShell() {
  const s = S.session;
  app.innerHTML = `${testBanner()}<div class="emp">
    <header class="emp-top"><button class="icon-btn" data-drawer aria-label="Menu">${ICON.menu}</button>
      <div class="brand-mark">A</div><b>ADAM HR</b><div class="spacer"></div>
      <button class="icon-btn" data-signout aria-label="Sign out" title="Sign out">${ICON.logout}</button></header>
    <main class="emp-body" data-content></main>
    <footer class="emp-foot copyright">ADAM HR - Developed &amp; Owned by Sayed Abdelghany - All Rights Reserved.</footer>
  </div>`;
  const content = $('[data-content]');
  $('[data-signout]').onclick = signOut;
  $('[data-drawer]').onclick = () => openDrawer();
  const setTitle = (t) => { document.title = `${t} - ADAM HR`; };
  const route = async () => {
    const r = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'home';
    const key = EMP_PAGES[r] ? r : 'home';
    const ctx = makeCtx(content, setTitle);
    ctx.route = key;
    setTitle((EMP_NAV.find((n) => n[0] === key) || [])[1] || 'ADAM HR');
    window.scrollTo(0, 0);
    loadPage(await EMP_PAGES[key](), ctx);
  };
  window.onhashchange = route;
  route();
  // real-time: decisions by the administrator show up without reloading (RLS limits this to the employee's own rows)
  if (S.unsub) S.unsub();
  const live = debounce(async () => {
    try {
      const fresh = await api().rpc('session_info');
      if (fresh?.profile?.status !== 'active' || fresh?.device?.status !== 'approved') { S.session = fresh; return boot(); }
    } catch { return; }
    const r = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'home';
    if (!['permission', 'leave'].includes(r) && !document.querySelector('.modal-bg')) route();   // never wipe a form being filled in
  }, 800);
  S.unsub = api().subscribe(['employee_signals'], live);
  function openDrawer() {
    const cur = (location.hash.replace(/^#\/?/, '') || 'home');
    const bg = document.createElement('div');
    bg.innerHTML = `<div class="emp-drawer-bg"></div><aside class="emp-drawer" role="dialog" aria-label="Menu">
      <div class="d-head"><div class="avatar" style="background:#fff;margin-bottom:10px">${esc(initials(s.employee.full_name))}</div>
        <b>${esc(s.employee.full_name)}</b><br><small>${esc(s.employee.employee_code)}${s.employee.department ? ' - ' + esc(s.employee.department) : ''}</small></div>
      <nav>${EMP_NAV.map(([r, l, i]) => `<a href="#/${r}" class="${r === cur ? 'on' : ''}">${ICON[i]}${l}</a>`).join('')}
        <a href="#" data-pw>${ICON.key}Change password</a></nav>
      <div class="d-foot">${copyrightHtml()}</div></aside>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('.emp-drawer-bg').onclick = close;
    bg.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', close));
    bg.querySelector('[data-pw]').onclick = (e) => { e.preventDefault(); close(); changePassword(); };
  }
}

window.addEventListener('unhandledrejection', (e) => { if (e.reason && e.reason.message) fail(e.reason); });
api().onAuth?.((event) => { if (event === 'SIGNED_OUT' && S.session) { S.session = null; boot(); } if (event === 'PASSWORD_RECOVERY') changePassword(); });
boot();
export { COPYRIGHT };
