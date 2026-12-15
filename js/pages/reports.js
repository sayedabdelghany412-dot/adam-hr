// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
// Advanced attendance search & reporting. Every number comes from the database (attendance_days / evaluation).
import { esc, date, time, mins, pill, pct, hours, todayCairo, monthStart, addDays, weekStart, statusLabel, STATUS } from '../util.js';
import { ICON, busy, table, fail, modal } from '../ui.js';
import * as X from '../export.js';

const T = (ts) => (ts ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ts)) : '-');

export async function render(ctx) {
  const { root, api } = ctx;
  const today = todayCairo();
  const [emps, types] = await Promise.all([api.select('employees', { order: 'full_name' }), api.select('leave_types', { order: 'sort', pk: 'code' })]);
  const st = { view: 'sheet', emp: [], from: monthStart(today), to: today, status: '', leave: '', idq: '' };
  root.innerHTML = `<div class="page-head"><div><h1>Reports</h1><p>Attendance sheets, summaries, comparisons, and the daily &amp; monthly reports - exported to PDF or Excel, or printed.</p></div></div>
    <section class="card"><div class="tabs">
      <button data-v="sheet" class="on">Attendance sheet</button><button data-v="summary">Summary &amp; comparison</button>
      <button data-v="daily">Daily report</button><button data-v="monthly">Monthly reports</button></div>
      <div class="card-b" data-filters></div><div data-out></div></section>`;
  const out = root.querySelector('[data-out]');
  const filters = root.querySelector('[data-filters]');
  root.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { st.view = b.dataset.v; root.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', x === b)); drawFilters(); }; });

  function drawFilters() {
    out.innerHTML = '';
    if (st.view === 'daily') return dailyView();
    if (st.view === 'monthly') return monthlyView();
    filters.innerHTML = `<div style="display:grid;gap:14px">
      <div class="filters">
        <label class="field">Employee ID<input type="search" data-idq placeholder="e.g. EMP-003" value="${esc(st.idq)}"></label>
        <label class="field" style="min-width:260px">Employee(s) <span class="hint">(none selected = all employees; Ctrl/Shift = several)</span>
          <select data-emp multiple size="4">${emps.map((e) => `<option value="${e.id}" ${st.emp.includes(e.id) ? 'selected' : ''}>${esc(e.full_name)} (${esc(e.employee_code)})${e.status === 'inactive' ? ' - inactive' : ''}</option>`).join('')}</select></label>
        <label class="field">From<input type="date" data-from value="${st.from}"></label>
        <label class="field">To<input type="date" data-to value="${st.to}"></label>
        ${st.view === 'sheet' ? `<label class="field">Status<select data-status><option value="">All</option>${Object.keys(STATUS).filter((k) => ['present', 'late', 'early_leave', 'absent', 'on_leave', 'missing_signout', 'holiday', 'weekend', 'extra_day', 'working'].includes(k)).map((k) => `<option value="${k}" ${st.status === k ? 'selected' : ''}>${STATUS[k][0]}</option>`).join('')}</select></label>
        <label class="field">Leave type<select data-leave><option value="">Any</option>${types.map((t) => `<option value="${t.code}" ${st.leave === t.code ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>` : ''}
      </div>
      <div class="btn-row"><span class="muted small">Period:</span>
        <button class="btn sm" data-p="today">Today</button><button class="btn sm" data-p="week">This week</button><button class="btn sm" data-p="lweek">Last week</button>
        <button class="btn sm" data-p="month">This month</button><button class="btn sm" data-p="lmonth">Last month</button>
        <span style="flex:1"></span><button class="btn primary" data-run>${ICON.report} Generate</button></div></div>`;
    const q = (s) => filters.querySelector(s);
    q('[data-idq]').oninput = (e) => { st.idq = e.target.value.trim().toUpperCase(); const m = emps.filter((x) => st.idq && x.employee_code.toUpperCase().includes(st.idq)); [...q('[data-emp]').options].forEach((o) => { o.selected = m.some((x) => x.id === o.value); }); };
    q('[data-p]') && filters.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => {
      const p = b.dataset.p;
      if (p === 'today') { st.from = st.to = today; }
      if (p === 'week') { st.from = weekStart(today); st.to = today; }
      if (p === 'lweek') { st.from = addDays(weekStart(today), -7); st.to = addDays(weekStart(today), -1); }
      if (p === 'month') { st.from = monthStart(today); st.to = today; }
      if (p === 'lmonth') { st.to = addDays(monthStart(today), -1); st.from = monthStart(st.to); }
      q('[data-from]').value = st.from; q('[data-to]').value = st.to; run();
    }; });
    q('[data-run]').onclick = run;
    function read() {
      st.emp = [...q('[data-emp]').selectedOptions].map((o) => o.value);
      st.from = q('[data-from]').value; st.to = q('[data-to]').value;
      if (q('[data-status]')) { st.status = q('[data-status]').value; st.leave = q('[data-leave]').value; }
    }
    function run() { read(); if (!st.from || !st.to || st.to < st.from) return fail(new Error('Choose a valid date range.')); st.view === 'sheet' ? sheet() : summary(); }
  }

  const empLabel = () => (st.emp.length === 0 ? 'All employees' : st.emp.length === 1 ? emps.find((e) => e.id === st.emp[0]).full_name : `${st.emp.length} employees`);

  // ---------------------------------------------------------------- attendance sheet
  async function sheet() {
    out.innerHTML = '<div class="empty">Generating...</div>';
    const all = await api.rpc('attendance_days', { p_from: st.from, p_to: st.to, p_employee: st.emp.length === 1 ? st.emp[0] : null });
    const rows = all.filter((r) => (!st.emp.length || st.emp.includes(r.employee_id)) && (!st.status || r.status === st.status) && (!st.leave || r.leave_type === st.leave));
    const many = st.emp.length !== 1;
    const sum = { days: rows.length, present: rows.filter((r) => r.sign_in).length, late: rows.filter((r) => r.late_minutes - r.late_excused > 0).length,
      lateMin: rows.reduce((a, r) => a + r.late_minutes - r.late_excused, 0), worked: rows.reduce((a, r) => a + r.worked_minutes, 0),
      absent: rows.filter((r) => r.status === 'absent').length, leave: rows.filter((r) => r.status === 'on_leave').length };
    const summaryKV = [['Days', sum.days], ['Attended', sum.present], ['Absent', sum.absent], ['On leave', sum.leave], ['Late', `${sum.late} (${sum.lateMin}m)`], ['Working hours', hours(sum.worked)]];
    const cols = [...(many ? [{ label: 'Employee', text: (r) => r.full_name, width: 22 }] : []),
      { label: 'Date', text: (r) => r.work_date, width: 12 }, { label: 'Day', text: (r) => r.day_name.slice(0, 3), width: 7 },
      { label: 'Sign In', text: (r) => T(r.sign_in) }, { label: 'Sign Out', text: (r) => T(r.sign_out) },
      { label: 'Working Hours', text: (r) => (r.worked_minutes ? hours(r.worked_minutes) : '-'), value: (r) => Number(hours(r.worked_minutes)) },
      { label: 'Late Minutes', text: (r) => String(r.late_minutes - r.late_excused || '-'), value: (r) => r.late_minutes - r.late_excused },
      { label: 'Status', text: (r) => statusLabel(r.status), status: true, width: 16 }, { label: 'Notes', text: (r) => r.notes || '', width: 50 }];
    const spec = { title: `Attendance sheet - ${empLabel()}`, subtitle: `${date(st.from)} - ${date(st.to)}${st.status ? ' - ' + statusLabel(st.status) : ''}`, columns: cols, rows, landscape: many, summary: summaryKV };
    out.innerHTML = `<div class="card-h" style="border-top:1px solid var(--line)"><div><h3>${esc(spec.title)}</h3><div class="muted small">${esc(spec.subtitle)} - ${rows.length} row(s)</div></div>
      <div class="btn-row"><button class="btn sm" data-pdf>${ICON.pdf} PDF</button><button class="btn sm" data-xls>${ICON.excel} Excel</button><button class="btn sm" data-print>${ICON.print} Print</button></div></div>
      <div class="card-b"><div class="kpis">${summaryKV.map(([l, v]) => `<div class="kpi"><div class="k-label">${l}</div><div class="k-val" style="font-size:22px">${v}</div></div>`).join('')}</div></div>
      <div class="card-b flush">${table([
        ...(many ? [{ label: 'Employee', html: (r) => `<b>${esc(r.full_name)}</b><div class="sub">${esc(r.employee_code)}</div>` }] : []),
        { label: 'Date', html: (r) => date(r.work_date) }, { label: 'Day', key: 'day_name' },
        { label: 'Sign In', html: (r) => time(r.sign_in) }, { label: 'Sign Out', html: (r) => time(r.sign_out) },
        { label: 'Working Hours', html: (r) => (r.worked_minutes ? mins(r.worked_minutes) : '-'), cls: 'num' },
        { label: 'Late Minutes', html: (r) => (r.late_minutes - r.late_excused > 0 ? r.late_minutes - r.late_excused : '-'), cls: 'num' },
        { label: 'Status', html: (r) => pill(r.status) }, { label: 'Notes', html: (r) => `<span class="sub">${esc(r.notes || '')}</span>` },
      ], rows, { empty: 'No records match these filters.' })}</div>`;
    const base = `ADAM-HR_attendance_${st.emp.length === 1 ? emps.find((e) => e.id === st.emp[0]).employee_code : 'all'}_${st.from}_${st.to}`;
    out.querySelector('[data-pdf]').onclick = (e) => busy(e.currentTarget, () => X.tablePdf(spec, base));
    out.querySelector('[data-xls]').onclick = (e) => busy(e.currentTarget, () => X.tableExcel(spec, base));
    out.querySelector('[data-print]').onclick = () => { try { X.printTable(spec); } catch (e) { fail(e); } };
  }

  // ---------------------------------------------------------------- summary & comparison
  async function summary() {
    out.innerHTML = '<div class="empty">Generating...</div>';
    const all = await api.rpc('evaluation', { p_from: st.from, p_to: st.to, p_employee: st.emp.length === 1 ? st.emp[0] : null });
    const rows = all.filter((r) => !st.emp.length || st.emp.includes(r.employee_id));
    const cols = [{ label: 'Employee', text: (r) => r.full_name, width: 22 }, { label: 'ID', text: (r) => r.employee_code },
      { label: 'Expected days', text: (r) => String(r.expected_days), value: (r) => r.expected_days }, { label: 'Present', text: (r) => String(r.present_days), value: (r) => r.present_days },
      { label: 'Absent', text: (r) => String(r.absent_days), value: (r) => r.absent_days }, { label: 'Leave days', text: (r) => String(r.leave_days), value: (r) => r.leave_days },
      { label: 'Late', text: (r) => `${r.late_count} (${r.late_minutes}m)`, value: (r) => r.late_count }, { label: 'Early', text: (r) => `${r.early_count} (${r.early_minutes}m)`, value: (r) => r.early_count },
      { label: 'Missing sign-out', text: (r) => String(r.missing_signouts), value: (r) => r.missing_signouts },
      { label: 'Working hours', text: (r) => hours(r.worked_minutes), value: (r) => Number(hours(r.worked_minutes)) },
      { label: 'Overtime hours', text: (r) => hours(r.overtime_minutes || 0), value: (r) => Number(hours(r.overtime_minutes || 0)) },
      { label: 'Attendance %', text: (r) => pct(r.attendance_pct), value: (r) => r.attendance_pct },
      { label: 'Score', text: (r) => String(r.evaluation.score ?? '-'), value: (r) => r.evaluation.score }, { label: 'Level', text: (r) => r.evaluation.level }];
    const spec = { title: `Attendance summary - ${empLabel()}`, subtitle: `${date(st.from)} - ${date(st.to)}`, columns: cols, rows, landscape: true };
    out.innerHTML = `<div class="card-h" style="border-top:1px solid var(--line)"><div><h3>${esc(spec.title)}</h3><div class="muted small">${esc(spec.subtitle)}</div></div>
      <div class="btn-row"><button class="btn sm" data-pdf>${ICON.pdf} PDF</button><button class="btn sm" data-xls>${ICON.excel} Excel</button><button class="btn sm" data-print>${ICON.print} Print</button></div></div>
      ${rows.length > 1 ? '<div class="card-b"><div class="chart-box"><canvas data-cmp></canvas></div></div>' : ''}
      <div class="card-b flush">${table(cols.map((c) => ({ label: c.label, html: (r) => esc(c.text(r)) })), rows, { empty: 'No employees.' })}</div>`;
    const base = `ADAM-HR_summary_${st.from}_${st.to}`;
    out.querySelector('[data-pdf]').onclick = (e) => busy(e.currentTarget, () => X.tablePdf(spec, base));
    out.querySelector('[data-xls]').onclick = (e) => busy(e.currentTarget, () => X.tableExcel(spec, base));
    out.querySelector('[data-print]').onclick = () => { try { X.printTable(spec); } catch (e) { fail(e); } };
    const cv = out.querySelector('[data-cmp]');
    if (cv && window.Chart) new window.Chart(cv, { type: 'bar', data: { labels: rows.map((r) => r.full_name), datasets: [
      { label: 'Attendance %', data: rows.map((r) => r.attendance_pct), backgroundColor: '#17355e', borderRadius: 4 },
      { label: 'Score', data: rows.map((r) => r.evaluation.score), backgroundColor: '#f08a24', borderRadius: 4 }] },
      options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } }, plugins: { legend: { position: 'bottom' } } } });
  }

  // ---------------------------------------------------------------- daily report (same content as the e-mail)
  function dailyView() {
    filters.innerHTML = `<div class="filters"><label class="field">Date<input type="date" data-d value="${today}" max="${today}"></label>
      <button class="btn primary" data-go>${ICON.report} Generate</button></div>
      <p class="muted small" style="margin:10px 0 0">This is exactly the report e-mailed every day at the configured time (Email Settings).</p>`;
    const go = async (btn) => busy(btn, async () => {
      const d = await api.rpc('daily_report_data', { p_date: filters.querySelector('[data-d]').value });
      out.innerHTML = `<div class="card-h" style="border-top:1px solid var(--line)"><h3>Daily attendance report - ${date(d.date)}</h3>
        <div class="btn-row"><button class="btn sm" data-pdf>${ICON.pdf} Download PDF</button><button class="btn sm" data-print>${ICON.print} Print</button></div></div>
        <iframe data-frame title="Daily report preview" style="width:100%;height:900px;border:0;background:#f3f5f8"></iframe>`;
      const html = X.dailyHtml(d);
      out.querySelector('[data-frame]').srcdoc = html;
      out.querySelector('[data-pdf]').onclick = (e) => busy(e.currentTarget, () => X.dailyPdf(d));
      out.querySelector('[data-print]').onclick = () => out.querySelector('[data-frame]').contentWindow.print();
    });
    filters.querySelector('[data-go]').onclick = (e) => go(e.currentTarget);
    go(filters.querySelector('[data-go]'));
  }

  // ---------------------------------------------------------------- monthly reports
  function monthlyView() {
    const prev = addDays(monthStart(today), -1);
    filters.innerHTML = `<div class="filters"><label class="field">Month<input type="month" data-m value="${prev.slice(0, 7)}" max="${today.slice(0, 7)}"></label>
      <button class="btn primary" data-go>${ICON.report} Generate</button></div>
      <p class="muted small" style="margin:10px 0 0">Generated automatically on the 1st of every month for the previous month and e-mailed with all PDFs and the Excel file. You can generate any month here at any time.</p>`;
    filters.querySelector('[data-go]').onclick = (e) => busy(e.currentTarget, async () => {
      const [y, m] = filters.querySelector('[data-m]').value.split('-').map(Number);
      const d = await api.rpc('monthly_report_data', { p_year: y, p_month: m });
      out.innerHTML = `<div class="card-h" style="border-top:1px solid var(--line)"><div><h3>Monthly reports - ${esc(d.month_name)}</h3>
        <div class="muted small">${date(d.from)} - ${date(d.to)}${d.complete ? '' : ' (month in progress)'} - ${d.employees.length} employee(s)</div></div>
        <div class="btn-row"><button class="btn sm primary" data-all>${ICON.pdf} Consolidated PDF</button><button class="btn sm" data-xls>${ICON.excel} Excel (all records)</button>
        <button class="btn sm" data-email>${ICON.mail} Preview e-mail</button></div></div>
        <div class="card-b flush">${table([
          { label: 'Employee', html: (e) => `<b>${esc(e.info.full_name)}</b><div class="sub">${esc(e.info.employee_code)}</div>` },
          { label: 'Present', html: (e) => `${e.summary.present_days} / ${e.summary.expected_days}` }, { label: 'Attendance', html: (e) => pct(e.summary.attendance_pct) },
          { label: 'Absent', html: (e) => e.summary.absent_days }, { label: 'Late', html: (e) => `${e.summary.late_count} (${e.summary.late_minutes}m)` },
          { label: 'Hours', html: (e) => hours(e.summary.worked_minutes) }, { label: 'Evaluation', html: (e) => `<b>${e.evaluation.score ?? '-'}</b> ${esc(e.evaluation.level)}` },
          { label: '', cls: 'actions', html: (e, i) => `<button class="btn sm" data-one="${i}">${ICON.pdf} Employee PDF</button>` },
        ], d.employees, { empty: 'No employees in this month.' })}</div>`;
      out.querySelector('[data-all]').onclick = (e) => busy(e.currentTarget, () => X.monthlyPdf(d));
      out.querySelector('[data-xls]').onclick = (e) => busy(e.currentTarget, () => X.monthlyExcel(d));
      out.querySelector('[data-email]').onclick = () => modal({ title: 'Monthly e-mail preview', wide: true, body: '<iframe data-f title="E-mail preview" style="width:100%;height:640px;border:0"></iframe>', buttons: [{ label: 'Close' }],
        onOpen: (el) => { el.querySelector('[data-f]').srcdoc = X.monthlyHtml(d); } });
      out.querySelectorAll('[data-one]').forEach((b) => { b.onclick = () => busy(b, () => X.employeePdf(d, d.employees[Number(b.dataset.one)])); });
    });
  }

  drawFilters();
}
