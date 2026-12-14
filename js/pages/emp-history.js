// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
// Employee: My Attendance History (#/history) and My Attendance Summary (#/summary). Read-only.
import { esc, time, date, mins, pill, pct, todayCairo, monthStart, addDays, scoreBadge } from '../util.js';
import { table } from '../ui.js';

export async function render(ctx) {
  return ctx.route === 'summary' ? summary(ctx) : history(ctx);
}

async function history(ctx) {
  const { root, api } = ctx;
  const today = todayCairo();
  let from = monthStart(today), to = today;
  root.innerHTML = `<div class="hello"><h1>My Attendance History</h1><p>Your sign-in and sign-out records. Only the administrator can correct a record.</p></div>
    <section class="card"><div class="card-h"><div class="filters">
      <label class="field">From<input type="date" data-from value="${from}"></label>
      <label class="field">To<input type="date" data-to value="${to}" max="${today}"></label>
      <button class="btn" data-month="0">This month</button><button class="btn" data-month="1">Last month</button></div></div>
      <div class="card-b flush" data-list></div></section>`;
  const load = async () => {
    const list = root.querySelector('[data-list]');
    list.innerHTML = '<div class="empty">Loading...</div>';
    const rows = (await api.rpc('attendance_days', { p_from: from, p_to: to })).slice().reverse();
    list.innerHTML = table([
      { label: 'Date', html: (r) => `<b>${date(r.work_date)}</b><div class="sub">${esc(r.day_name)}</div>` },
      { label: 'Sign in', html: (r) => time(r.sign_in) },
      { label: 'Sign out', html: (r) => time(r.sign_out) },
      { label: 'Hours', html: (r) => (r.worked_minutes ? mins(r.worked_minutes) : '-'), cls: 'num' },
      { label: 'Late', html: (r) => (r.late_minutes - r.late_excused > 0 ? `${r.late_minutes - r.late_excused}m` : '-'), cls: 'num' },
      { label: 'Status', html: (r) => pill(r.status) + (r.notes ? `<div class="sub">${esc(r.notes)}</div>` : '') },
    ], rows, { empty: 'No attendance days in this period.' });
  };
  root.querySelector('[data-from]').onchange = (e) => { from = e.target.value; load(); };
  root.querySelector('[data-to]').onchange = (e) => { to = e.target.value; load(); };
  root.querySelectorAll('[data-month]').forEach((b) => { b.onclick = () => {
    if (b.dataset.month === '0') { from = monthStart(today); to = today; }
    else { to = addDays(monthStart(today), -1); from = monthStart(to); }
    root.querySelector('[data-from]').value = from; root.querySelector('[data-to]').value = to; load();
  }; });
  await load();
}

async function summary(ctx) {
  const { root, api } = ctx;
  const today = todayCairo();
  const year = Number(today.slice(0, 4));
  const [ev, bal, trend] = await Promise.all([
    api.rpc('evaluation', { p_from: monthStart(today), p_to: today }),
    api.rpc('leave_balances', { p_year: year }),
    api.rpc('evaluation_trend', { p_months: 6 }),
  ]);
  const s = ev[0] || {};
  const e = s.evaluation || {};
  root.innerHTML = `<div class="hello"><h1>My Attendance Summary</h1><p>This month, ${date(monthStart(today))} to ${date(today)}.</p></div>
    <section class="card"><div class="card-b" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
      ${scoreBadge(e.score, e.level)}<div><h2>${esc(e.level || 'Not rated')}</h2><div class="muted">Attendance &amp; punctuality score${e.score != null ? `: <b>${e.score}</b> / 100` : ''}</div></div></div></section>
    <div class="mini-stats">
      <div class="ms"><b>${pct(s.attendance_pct)}</b><span>Attendance</span></div>
      <div class="ms"><b>${s.present_days ?? 0} / ${s.expected_days ?? 0}</b><span>Days present / expected</span></div>
      <div class="ms"><b>${s.late_count ?? 0}</b><span>Late arrivals (${s.late_minutes ?? 0} min)</span></div>
      <div class="ms"><b>${s.absent_days ?? 0}</b><span>Absence days</span></div>
      <div class="ms"><b>${s.early_count ?? 0}</b><span>Early departures</span></div>
      <div class="ms"><b>${mins(s.worked_minutes)}</b><span>Total working hours</span></div>
    </div>
    <section class="card"><div class="card-h"><h3>How your score is calculated</h3></div><div class="card-b">
      <ul class="explain">${(e.explanation || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></section>
    <section class="card"><div class="card-h"><h3>Leave balance ${year}</h3></div><div class="card-b flush">
      ${table([{ label: 'Leave type', key: 'leave_name' }, { label: 'Entitled', key: 'entitled', cls: 'num' }, { label: 'Used', key: 'used', cls: 'num' },
        { label: 'Pending', key: 'pending', cls: 'num' }, { label: 'Remaining', html: (r) => `<b>${r.remaining}</b>`, cls: 'num' }], bal)}</div></section>
    <section class="card"><div class="card-h"><h3>Monthly trend</h3></div><div class="card-b flush">
      ${table([{ label: 'Month', key: 'month' }, { label: 'Score', html: (r) => (r.score ?? '-') }, { label: 'Level', key: 'level' },
        { label: 'Attendance', html: (r) => pct(r.attendance_pct) }, { label: 'Late', key: 'late_count' }], trend.slice().reverse())}</div></section>`;
}
