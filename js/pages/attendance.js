// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, time, date, dateTime, mins, pill, todayCairo, addDays, statusLabel, initials, hours, STATUS } from '../util.js';
import { ICON, modal, ok, busy, table, fail } from '../ui.js';
import * as X from '../export.js';

const TZ_TIME = (ts) => (ts ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ts)) : '');

export async function render(ctx) {
  const { root, api } = ctx;
  const today = todayCairo();
  const st = { day: today, tab: 'daily', status: '', from: addDays(today, -6), to: today };
  root.innerHTML = `<div class="page-head"><div><h1>Attendance</h1><p>Sign-in / sign-out records from all devices. Punches are never edited: corrections are stored separately with a reason.</p></div></div>
    <section class="card"><div class="tabs"><button data-tab="daily" class="on">Daily attendance</button><button data-tab="log">Punch log (raw)</button><button data-tab="corr">Corrections history</button></div>
      <div data-body></div></section>`;
  const body = root.querySelector('[data-body]');
  root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { st.tab = b.dataset.tab; root.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }; });

  async function draw() {
    if (st.tab === 'daily') return daily();
    if (st.tab === 'log') return punchLog();
    return corrections();
  }

  async function daily() {
    body.innerHTML = `<div class="card-h"><div class="filters">
        <button class="btn" data-prev aria-label="Previous day">&lsaquo;</button>
        <label class="field">Date<input type="date" data-day value="${st.day}" max="${today}"></label>
        <button class="btn" data-next aria-label="Next day" ${st.day >= today ? 'disabled' : ''}>&rsaquo;</button>
        <button class="btn" data-today>Today</button>
        <label class="field">Status<select data-status><option value="">All</option>${['present', 'late', 'early_leave', 'working', 'absent', 'not_yet', 'missing_signout', 'on_leave', 'holiday', 'weekend', 'extra_day'].map((s) => `<option value="${s}" ${st.status === s ? 'selected' : ''}>${STATUS[s][0]}</option>`).join('')}</select></label></div>
        <div class="btn-row"><button class="btn sm" data-pdf>${ICON.pdf} PDF</button><button class="btn sm" data-xls>${ICON.excel} Excel</button><button class="btn sm" data-print>${ICON.print} Print</button></div></div>
      <div class="card-b flush" data-rows><div class="empty">Loading...</div></div>`;
    const all = await api.rpc('attendance_days', { p_from: st.day, p_to: st.day });
    const rows = all.filter((r) => !st.status || r.status === st.status);
    body.querySelector('[data-rows]').innerHTML = table([
      { label: 'Employee', html: (r) => `<div style="display:flex;gap:10px;align-items:center"><div class="avatar">${esc(initials(r.full_name))}</div><div><b>${esc(r.full_name)}</b><div class="sub">${esc(r.employee_code)}</div></div></div>` },
      { label: 'Sign in', html: (r) => time(r.sign_in) },
      { label: 'Sign out', html: (r) => time(r.sign_out) },
      { label: 'Hours', html: (r) => (r.worked_minutes ? mins(r.worked_minutes) : '-'), cls: 'num' },
      { label: 'Late', html: (r) => (r.late_minutes ? `${r.late_minutes - r.late_excused}m${r.late_excused ? ` <span class="sub">(${r.late_excused} excused)</span>` : ''}` : '-'), cls: 'num' },
      { label: 'Early', html: (r) => (r.early_minutes ? `${r.early_minutes - r.early_excused}m` : '-'), cls: 'num' },
      { label: 'Overtime', html: (r) => (r.overtime_minutes > 0 ? mins(r.overtime_minutes) : '-'), cls: 'num' },
      { label: 'Status', html: (r) => pill(r.status) + (r.corrected ? ' <span class="pill info">corrected</span>' : '') + (r.notes ? `<div class="sub">${esc(r.notes)}</div>` : '') },
      { label: '', cls: 'actions', html: (r) => `<button class="btn sm" data-fix="${r.employee_id}">Correct</button>` },
    ], rows, { empty: 'No employees for this day.' });
    const q = (s) => body.querySelector(s);
    q('[data-day]').onchange = (e) => { st.day = e.target.value || today; daily(); };
    q('[data-prev]').onclick = () => { st.day = addDays(st.day, -1); daily(); };
    q('[data-next]').onclick = () => { st.day = addDays(st.day, 1); daily(); };
    q('[data-today]').onclick = () => { st.day = today; daily(); };
    q('[data-status]').onchange = (e) => { st.status = e.target.value; daily(); };
    body.querySelectorAll('[data-fix]').forEach((b) => { b.onclick = () => correct(all.find((r) => r.employee_id === b.dataset.fix)); });
    const spec = () => ({ title: `Daily attendance - ${date(st.day)}`, subtitle: `${rows.length} employee(s)${st.status ? ' - ' + statusLabel(st.status) : ''}`,
      columns: [{ label: 'Employee', text: (r) => r.full_name, width: 24 }, { label: 'ID', text: (r) => r.employee_code }, { label: 'Sign In', text: (r) => TZ_TIME(r.sign_in) || '-' },
        { label: 'Sign Out', text: (r) => TZ_TIME(r.sign_out) || '-' }, { label: 'Working Hours', text: (r) => (r.worked_minutes ? hours(r.worked_minutes) : '-'), value: (r) => Number(hours(r.worked_minutes)) },
        { label: 'Late Minutes', text: (r) => String(r.late_minutes - r.late_excused || '-'), value: (r) => r.late_minutes - r.late_excused },
        { label: 'Status', text: (r) => statusLabel(r.status), status: true }, { label: 'Notes', text: (r) => r.notes || '', width: 50 }], rows });
    q('[data-pdf]').onclick = (e) => busy(e.currentTarget, () => X.tablePdf(spec(), `ADAM-HR_attendance_${st.day}`));
    q('[data-xls]').onclick = (e) => busy(e.currentTarget, () => X.tableExcel(spec(), `ADAM-HR_attendance_${st.day}`));
    q('[data-print]').onclick = () => { try { X.printTable(spec()); } catch (e) { fail(e); } };
  }

  function correct(r) {
    modal({ title: `Correct attendance - ${r.full_name}`, body: `
      <div class="notice">Day: <b>${date(r.work_date)}</b> (${esc(r.day_name)}). Current: in ${time(r.sign_in)}, out ${time(r.sign_out)} - ${esc(statusLabel(r.status))}.
        The original punches stay unchanged; this correction and its reason are stored in the audit trail.</div>
      <div class="grid-2"><label class="field">Sign-in time <span class="hint">(empty = no sign-in / absent)</span><input type="time" name="in" value="${TZ_TIME(r.sign_in)}"></label>
        <label class="field">Sign-out time <span class="hint">(empty = no sign-out)</span><input type="time" name="out" value="${TZ_TIME(r.sign_out)}"></label></div>
      <label class="check"><input type="checkbox" name="next"> Sign-out was after midnight (next day)</label>
      <label class="field">Reason for the correction * <span class="hint">(mandatory, at least 5 characters)</span><textarea name="reason" required></textarea></label>
      <div class="err" data-e></div>`,
    buttons: [{ label: 'Cancel' }, { label: 'Save correction', cls: 'primary', onClick: async (el) => {
      const g = (n) => el.querySelector(`[name=${n}]`);
      const reason = g('reason').value.trim();
      if (reason.length < 5) { el.querySelector('[data-e]').textContent = 'A reason of at least 5 characters is required.'; return false; }
      try {
        await api.rpc('correct_attendance', { p_employee_id: r.employee_id, p_date: r.work_date, p_sign_in: g('in').value || null,
          p_sign_out: g('out').value || null, p_reason: reason, p_out_next_day: g('next').checked });
      } catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
      ok('Correction saved and logged.'); daily();
    } }] });
  }

  async function punchLog() {
    body.innerHTML = `<div class="card-h"><div class="filters"><label class="field">From<input type="date" data-from value="${st.from}"></label>
      <label class="field">To<input type="date" data-to value="${st.to}"></label></div></div><div class="card-b flush" data-rows><div class="empty">Loading...</div></div>`;
    const rows = await api.rpc('punch_log', { p_from: st.from, p_to: st.to });
    body.querySelector('[data-rows]').innerHTML = table([
      { label: 'Time (Cairo)', html: (r) => `<b>${dateTime(r.punched_at)}</b>` },
      { label: 'Employee', key: 'employee_name' },
      { label: 'Action', html: (r) => (r.kind === 'in' ? '<span class="pill ok">Sign in</span>' : '<span class="pill orange">Sign out</span>') },
      { label: 'Work date', html: (r) => date(r.work_date) },
      { label: 'Device', html: (r) => esc(r.device_name || '-') },
      { label: 'Location', html: (r) => (r.lat == null ? '<span class="sub">-</span>'
        : `<a href="https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}" target="_blank" rel="noopener">${r.distance_m != null ? r.distance_m + ' m from work' : 'map'}</a>`) },
      { label: 'IP', html: (r) => `<span class="sub">${esc(r.ip || '-')}</span>` },
      { label: 'Record #', html: (r) => `<span class="sub">${r.id}</span>` },
    ], rows, { empty: 'No punches in this period.' });
    body.querySelector('[data-from]').onchange = (e) => { st.from = e.target.value; punchLog(); };
    body.querySelector('[data-to]').onchange = (e) => { st.to = e.target.value; punchLog(); };
  }

  async function corrections() {
    body.innerHTML = '<div class="card-b flush" data-rows><div class="empty">Loading...</div></div>';
    const rows = await api.rpc('correction_log', {});
    body.querySelector('[data-rows]').innerHTML = table([
      { label: 'When', html: (r) => `${dateTime(r.created_at)}<div class="sub">${esc(r.created_by_email || '')}</div>` },
      { label: 'Employee / day', html: (r) => `<b>${esc(r.employee_name)}</b><div class="sub">${date(r.work_date)}</div>` },
      { label: 'Before', html: (r) => `${r.previous && r.previous.sign_in ? time(r.previous.sign_in) : '-'} - ${r.previous && r.previous.sign_out ? time(r.previous.sign_out) : '-'}` },
      { label: 'After', html: (r) => `<b>${time(r.sign_in)} - ${time(r.sign_out)}</b>` },
      { label: 'Reason', html: (r) => esc(r.reason) },
    ], rows, { empty: 'No corrections have been made.' });
  }

  await draw();
  ctx.onLive(() => { if (st.tab === 'daily' && !document.querySelector('.modal-bg')) daily(); });
}
