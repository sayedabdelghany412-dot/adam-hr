// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, date, pct, mins, todayCairo, monthStart, addDays, scoreBadge, LEVEL_COLOR } from '../util.js';
import { ICON, modal, table, busy } from '../ui.js';
import * as X from '../export.js';

export async function render(ctx) {
  const { root, api } = ctx;
  const today = todayCairo();
  const st = { from: monthStart(today), to: today };
  const w = (await api.select('settings', { eq: { key: 'evaluation' }, order: 'key', pk: 'key' }))[0]?.value || {};
  root.innerHTML = `<div class="page-head"><div><h1>Employee Evaluation</h1>
      <p>Attendance &amp; punctuality score out of 100: punctuality ${w.punctuality}, consistency ${w.consistency}, working hours ${w.hours}, discipline ${w.discipline}.
      Approved leave, approved permissions and holidays are never penalized. <a href="#/settings">Change weights</a></p></div></div>
    <section class="card"><div class="card-h"><div class="filters">
      <label class="field">From<input type="date" data-from value="${st.from}"></label><label class="field">To<input type="date" data-to value="${st.to}" max="${today}"></label>
      <button class="btn" data-m="0">This month</button><button class="btn" data-m="1">Last month</button></div>
      <div class="btn-row"><button class="btn sm" data-pdf>${ICON.pdf} PDF</button><button class="btn sm" data-xls>${ICON.excel} Excel</button></div></div>
      <div class="card-b flush" data-list></div></section>`;
  let rows = [];
  const draw = async () => {
    rows = (await api.rpc('evaluation', { p_from: st.from, p_to: st.to })).sort((a, b) => (b.evaluation.score ?? -1) - (a.evaluation.score ?? -1));
    root.querySelector('[data-list]').innerHTML = table([
      { label: 'Score', html: (r) => scoreBadge(r.evaluation.score, r.evaluation.level) },
      { label: 'Employee', html: (r) => `<b>${esc(r.full_name)}</b><div class="sub">${esc(r.employee_code)} - <span style="color:${LEVEL_COLOR[r.evaluation.level]}">${esc(r.evaluation.level)}</span></div>` },
      { label: 'Punctuality', html: (r) => part(r.evaluation.punctuality, w.punctuality) },
      { label: 'Consistency', html: (r) => part(r.evaluation.consistency, w.consistency) },
      { label: 'Hours', html: (r) => part(r.evaluation.hours, w.hours) },
      { label: 'Discipline', html: (r) => part(r.evaluation.discipline, w.discipline) },
      { label: 'Attendance', html: (r) => pct(r.attendance_pct) },
      { label: 'Late', html: (r) => `${r.late_count}x <span class="sub">${r.late_minutes}m</span>` },
      { label: 'Absent', key: 'absent_days' }, { label: 'Early', key: 'early_count' }, { label: 'Permissions', key: 'approved_permissions' },
      { label: '', cls: 'actions', html: (r) => `<button class="btn sm" data-d="${r.employee_id}">Explain</button>` },
    ], rows, { empty: 'No employees in this period.' });
    root.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => detail(rows.find((r) => r.employee_id === b.dataset.d)); });
  };
  const part = (v, max) => (v === null || v === undefined ? '-' : `<div class="num"><b>${v}</b><span class="sub"> / ${max}</span></div><div class="bar" style="width:70px"><i style="width:${(100 * v) / max}%"></i></div>`);
  const spec = () => ({ title: 'Employee evaluation', subtitle: `${date(st.from)} - ${date(st.to)}`, landscape: true,
    columns: [{ label: 'Employee', text: (r) => r.full_name, width: 24 }, { label: 'ID', text: (r) => r.employee_code },
      { label: 'Score', text: (r) => String(r.evaluation.score ?? '-'), value: (r) => r.evaluation.score }, { label: 'Level', text: (r) => r.evaluation.level },
      { label: 'Punctuality', text: (r) => String(r.evaluation.punctuality ?? '-'), value: (r) => r.evaluation.punctuality },
      { label: 'Consistency', text: (r) => String(r.evaluation.consistency ?? '-'), value: (r) => r.evaluation.consistency },
      { label: 'Hours', text: (r) => String(r.evaluation.hours ?? '-'), value: (r) => r.evaluation.hours },
      { label: 'Discipline', text: (r) => String(r.evaluation.discipline ?? '-'), value: (r) => r.evaluation.discipline },
      { label: 'Attendance %', text: (r) => pct(r.attendance_pct), value: (r) => r.attendance_pct }, { label: 'Late (min)', text: (r) => `${r.late_count} (${r.late_minutes})` },
      { label: 'Absent', text: (r) => String(r.absent_days) }, { label: 'Early', text: (r) => String(r.early_count) }, { label: 'Approved perm.', text: (r) => String(r.approved_permissions) }], rows });
  root.querySelector('[data-from]').onchange = (e) => { st.from = e.target.value; draw(); };
  root.querySelector('[data-to]').onchange = (e) => { st.to = e.target.value; draw(); };
  root.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => {
    if (b.dataset.m === '0') { st.from = monthStart(today); st.to = today; } else { st.to = addDays(monthStart(today), -1); st.from = monthStart(st.to); }
    root.querySelector('[data-from]').value = st.from; root.querySelector('[data-to]').value = st.to; draw();
  }; });
  root.querySelector('[data-pdf]').onclick = (e) => busy(e.currentTarget, () => X.tablePdf(spec(), `ADAM-HR_evaluation_${st.from}_${st.to}`));
  root.querySelector('[data-xls]').onclick = (e) => busy(e.currentTarget, () => X.tableExcel(spec(), `ADAM-HR_evaluation_${st.from}_${st.to}`));

  async function detail(r) {
    const trend = await api.rpc('evaluation_trend', { p_months: 6, p_employee: r.employee_id });
    const ev = r.evaluation;
    const m = modal({ title: `${r.full_name} - evaluation`, wide: true, body: `
      <div style="display:flex;gap:16px;align-items:center">${scoreBadge(ev.score, ev.level)}<div><h2>${esc(ev.level)}${ev.score != null ? ` - ${ev.score} / 100` : ''}</h2>
        <div class="muted">${date(st.from)} - ${date(st.to)}</div></div></div>
      <div class="grid-4">
        <div class="kpi"><div class="k-label">Attendance</div><div class="k-val">${pct(r.attendance_pct)}</div><div class="k-sub">${r.present_days} of ${r.expected_days} days</div></div>
        <div class="kpi"><div class="k-label">Late arrivals</div><div class="k-val">${r.late_count}</div><div class="k-sub">${r.late_minutes} min (${r.excused_late_minutes} excused)</div></div>
        <div class="kpi"><div class="k-label">Absence days</div><div class="k-val">${r.absent_days}</div><div class="k-sub">${r.leave_days} leave day(s) not counted</div></div>
        <div class="kpi"><div class="k-label">Working hours</div><div class="k-val">${mins(r.worked_minutes)}</div><div class="k-sub">avg ${mins(r.avg_daily_minutes)} / day</div></div>
      </div>
      <h3>How the score was calculated</h3><ul class="explain">${ev.explanation.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>Monthly performance trend</h3><div class="chart-box" style="height:220px"><canvas data-trend></canvas></div>` , buttons: [{ label: 'Close' }] });
    const cv = m.el.querySelector('[data-trend]');
    if (window.Chart && cv) new window.Chart(cv, { type: 'bar', data: { labels: trend.map((t) => t.month), datasets: [
      { label: 'Score', data: trend.map((t) => t.score), backgroundColor: '#17355e', borderRadius: 4 },
      { label: 'Attendance %', data: trend.map((t) => t.attendance_pct), type: 'line', borderColor: '#f08a24', backgroundColor: '#f08a24', tension: .3 }] },
      options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } }, plugins: { legend: { position: 'bottom' } } } });
  }

  await draw();
}
