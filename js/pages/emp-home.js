// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
// Employee home: two large buttons - SIGN IN and SIGN OUT. Time always comes from the server.
import { esc, time, timeS, dateLong, mins, pill, uuid } from '../util.js';
import { ICON, ok, fail, confirmBox } from '../ui.js';

export async function render(ctx) {
  const { root, api, session } = ctx;
  let t = await api.rpc('my_today');
  let timer;

  const draw = () => {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false }).format(new Date()));
    const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const info = t.leave_name ? `<div class="notice">You are on approved leave today (${esc(t.leave_name)}).</div>`
      : t.holiday_name ? `<div class="notice">Today is an official holiday: ${esc(t.holiday_name)}.</div>`
      : !t.is_workday ? '<div class="notice">Today is not a scheduled working day.</div>' : '';
    const openOld = t.open_session && t.open_session.work_date !== t.today;
    root.innerHTML = `
      <div class="hello"><h1>${greet}, ${esc(session.employee.full_name.split(' ')[0])}</h1>
        <p>${esc(session.employee.employee_code)}${t.schedule ? ' - working hours ' + t.schedule.start_time.slice(0, 5) + ' to ' + t.schedule.end_time.slice(0, 5) : ''}</p></div>
      <section class="card">
        <div class="clock-card"><div class="clock" data-clock>${timeS()}</div><div class="clock-date">${dateLong(t.today)}</div></div>
        <div class="punch-grid">
          <button class="punch in" data-punch="in" ${t.can_sign_in ? '' : 'disabled'} aria-label="Sign in">${ICON.signin}SIGN IN
            <small>${t.sign_in ? 'Signed in at ' + time(t.sign_in) : 'Start your day'}</small></button>
          <button class="punch out" data-punch="out" ${t.can_sign_out ? '' : 'disabled'} aria-label="Sign out">${ICON.signout}SIGN OUT
            <small>${t.sign_out ? 'Signed out at ' + time(t.sign_out) : openOld ? 'Open session from ' + esc(t.open_session.work_date) : 'End your day'}</small></button>
        </div>
        <div class="today-strip">
          <div><b>${time(t.sign_in)}</b><span>Sign in</span></div>
          <div><b>${time(t.sign_out)}</b><span>Sign out</span></div>
          <div><b>${t.sign_in && t.sign_out ? mins(t.worked_minutes) : t.status ? pill(t.status) : '-'}</b><span>${t.sign_in && t.sign_out ? 'Worked today' : 'Status'}</span></div>
        </div>
      </section>
      ${t.late_minutes > 0 ? `<div class="notice warn">You were ${t.late_minutes} minutes late today. If you had a reason, <a href="#/permission">request a permission</a>.</div>` : ''}
      ${info}
      ${t.location_required ? '<div class="muted small" style="text-align:center">Sign in and sign out work only at the workplace. Your location is checked when you press the button.</div>' : ''}
      <div class="mini-stats">
        <a class="ms" href="#/history" style="text-decoration:none;color:inherit"><b>${ICON.history.replace('<svg', '<svg style="width:20px;height:20px"')}</b><span>My attendance history</span></a>
        <a class="ms" href="#/requests" style="text-decoration:none;color:inherit"><b>${ICON.list.replace('<svg', '<svg style="width:20px;height:20px"')}</b><span>My requests</span></a>
      </div>`;
    root.querySelectorAll('[data-punch]').forEach((b) => { b.onclick = () => punch(b.dataset.punch, b); });
    clearInterval(timer);
    timer = setInterval(() => { const c = root.querySelector('[data-clock]'); if (!c) return clearInterval(timer); c.textContent = timeS(); }, 1000);
  };

  async function punch(kind, btn) {
    if (btn.classList.contains('busy')) return;           // ignore double clicks
    if (kind === 'out' && !(await confirmBox('Sign out', `Sign out now? Your sign-out time will be recorded as the current server time.`, 'Yes, sign out', 'accent'))) return;
    const key = uuid();                                    // same key on retry = never a duplicate punch
    root.querySelectorAll('[data-punch]').forEach((b) => { b.disabled = true; });
    btn.classList.add('busy');
    const args = { p_kind: kind, p_request_key: key, p_user_agent: navigator.userAgent };
    if (t.location_required) {
      try {
        const pos = await currentPosition();
        Object.assign(args, { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_accuracy: pos.coords.accuracy });
      } catch (e) {
        fail(e); btn.classList.remove('busy'); draw(); return;
      }
    }
    let r;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { r = await api.rpc('punch', args); break; }
      catch (e) {
        if (/reach the server/i.test(e.message) && attempt < 2) { await new Promise((res) => setTimeout(res, 1200)); continue; }
        fail(e); break;
      }
    }
    if (r && r.ok) ok(kind === 'in' ? `Signed in at ${r.local_time}. Have a good day!` : `Signed out at ${r.local_time}. Thank you!`);
    try { t = await api.rpc('my_today'); } catch (e) { fail(e); }
    draw();
  }

  draw();
}

// the device's current position (GPS on phones); a clear message when it is not available
export function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser cannot share its location. Use a phone with location turned on.'));
    navigator.geolocation.getCurrentPosition(resolve, (err) => {
      reject(new Error(err.code === 1
        ? 'Location access is blocked. Allow location for this site in your browser settings, then try again.'
        : err.code === 3 ? 'Your location could not be found in time. Turn on GPS / location and try again.'
        : 'Your location is not available. Turn on GPS / location and try again.'));
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}
