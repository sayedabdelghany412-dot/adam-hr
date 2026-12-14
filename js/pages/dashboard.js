// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, time, dateLong, pill, initials, scoreBadge, pct, dateTime } from '../util.js';
import { ICON } from '../ui.js';

const charts = [];

export async function render(ctx) {
  const { root, api } = ctx;
  const d = await api.rpc('dashboard');
  charts.splice(0).forEach((c) => c.destroy());
  const kpi = (label, val, cls, sub, href) => `<a class="kpi ${cls}" ${href ? `href="${href}"` : ''}><div class="k-label">${label}</div><div class="k-val">${val}</div><div class="k-sub">${sub || '&nbsp;'}</div></a>`;
  const pending = d.pending_permissions + d.pending_leaves + d.pending_users + d.pending_devices;
  root.innerHTML = `
    <div class="page-head"><div><h1>Good ${greeting()}, ${esc((ctx.session.profile.full_name || '').split(' ')[0])}</h1>
      <p>${dateLong(d.today)}${d.working_day === false ? ' - not a working day' : ''}. Live data from the central database.</p></div>
      <div class="btn-row"><a class="btn" href="#/attendance">${ICON.clock} Today's attendance</a><a class="btn primary" href="#/reports">${ICON.report} Reports</a></div></div>
    <div class="kpis">
      ${kpi('Total Employees', d.total_employees, 'navy', 'active', '#/employees')}
      ${kpi('Present Today', d.present, 'ok', `${d.signed_out} signed out`, '#/attendance')}
      ${kpi('Absent Today', d.absent, 'bad', d.not_yet ? `${d.not_yet} not signed in yet` : '', '#/attendance')}
      ${kpi('Late Today', d.late, 'warn', '', '#/attendance')}
      ${kpi('On Leave', d.on_leave, 'info', '', '#/leave')}
      ${kpi('Pending Requests', pending, pending ? 'warn' : '', `${d.pending_permissions} perm. / ${d.pending_leaves} leave`, '#/permissions')}
    </div>
    <div class="row-2">
      <section class="card"><div class="card-h"><h3>Daily attendance - last 14 days</h3></div><div class="card-b"><div class="chart-box"><canvas data-c1></canvas></div></div></section>
      <section class="card"><div class="card-h"><h3>Pending approvals</h3>${pending ? `<span class="pill warn">${pending}</span>` : ''}</div>
        <div class="list">${d.pending.length ? d.pending.map((p) => `<a class="list-item" style="text-decoration:none;color:inherit" href="#/${{ permission: 'permissions', leave: 'leave', user: 'access', device: 'access' }[p.type]}">
          <div class="avatar">${esc(initials(p.full_name))}</div><div class="grow"><div class="t">${esc(p.full_name)}</div><div class="s">${esc(p.summary)}</div></div>
          <span class="pill ${p.type === 'leave' ? 'info' : p.type === 'permission' ? 'orange' : 'grey'}">${esc(p.type)}</span></a>`).join('') : '<div class="empty">Nothing waiting for approval.</div>'}</div></section>
    </div>
    <div class="row-2e">
      <section class="card"><div class="card-h"><h3>Monthly punctuality &amp; attendance</h3></div><div class="card-b"><div class="chart-box"><canvas data-c2></canvas></div></div></section>
      <section class="card"><div class="card-h"><h3>Employee performance - this month</h3><a class="btn sm" href="#/evaluation">Details</a></div>
        <div class="list">${d.performance.length ? d.performance.map((p) => `<div class="list-item">${scoreBadge(p.score, p.level)}
          <div class="grow"><div class="t">${esc(p.full_name)}</div><div class="s">${esc(p.level)} - attendance ${pct(p.attendance_pct)} - late ${p.late_count}x</div></div></div>`).join('') : '<div class="empty">No employees yet.</div>'}</div></section>
    </div>
    <div class="row-2e">
      <section class="card"><div class="card-h"><h3>Today</h3></div><div class="list">${d.today_rows.length ? d.today_rows.map((r) => `<div class="list-item">
          <div class="avatar">${esc(initials(r.full_name))}</div><div class="grow"><div class="t">${esc(r.full_name)}</div>
          <div class="s">In ${time(r.sign_in)} - Out ${time(r.sign_out)}${r.late > 0 ? ` - ${r.late} min late` : ''}</div></div>${pill(r.status)}</div>`).join('') : '<div class="empty">No employees.</div>'}</div></section>
      <section class="card"><div class="card-h"><h3>Recent attendance activity</h3></div><div class="list">${d.recent.length ? d.recent.map((r) => `<div class="list-item">
          <div class="${r.kind === 'in' ? 'dot-in' : 'dot-out'}"></div><div class="grow"><div class="t">${esc(r.full_name)} signed ${r.kind === 'in' ? 'in' : 'out'}</div>
          <div class="s">${dateTime(r.punched_at)}${r.device ? ' - ' + esc(r.device) : ''}</div></div></div>`).join('') : '<div class="empty">No activity yet.</div>'}</div></section>
    </div>`;
  drawCharts(root, d);
  ctx.onLive(() => render(ctx));
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false }).format(new Date()));
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

function drawCharts(root, d) {
  if (!window.Chart) { setTimeout(() => drawCharts(root, d), 200); return; }
  const C = window.Chart;
  C.defaults.font.family = getComputedStyle(document.body).fontFamily;
  C.defaults.color = '#4a5a72';
  const c1 = root.querySelector('[data-c1]'), c2 = root.querySelector('[data-c2]');
  if (!c1 || !c2) return;
  const lbl = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  charts.push(new C(c1, { type: 'bar', data: { labels: d.daily.map((x) => lbl(x.date)), datasets: [
    { label: 'Present', data: d.daily.map((x) => x.present), backgroundColor: '#17355e', borderRadius: 4, stack: 's' },
    { label: 'Late (of present)', data: d.daily.map((x) => x.late), backgroundColor: '#f08a24', borderRadius: 4, stack: 'l' },
    { label: 'Absent', data: d.daily.map((x) => x.absent), backgroundColor: '#d9dee6', borderRadius: 4, stack: 's' },
    { label: 'On leave', data: d.daily.map((x) => x.leave), backgroundColor: '#8fb1e3', borderRadius: 4, stack: 's' },
  ] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
    scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } } }));
  charts.push(new C(c2, { type: 'line', data: { labels: d.monthly.map((x) => x.month), datasets: [
    { label: 'Punctuality %', data: d.monthly.map((x) => x.punctuality), borderColor: '#f08a24', backgroundColor: '#f08a24', tension: .3 },
    { label: 'Attendance %', data: d.monthly.map((x) => x.attendance), borderColor: '#17355e', backgroundColor: '#17355e', tension: .3 },
  ] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
    scales: { y: { min: 0, max: 100, ticks: { callback: (v) => v + '%' } }, x: { grid: { display: false } } } } }));
}
