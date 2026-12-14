// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, date, dateTime, todayCairo, download } from '../util.js';
import { ICON, modal, ok, busy, table, confirmBox, formData, fail } from '../ui.js';

const DAYS = [[7, 'Sun'], [1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat']];

export async function render(ctx) {
  const { root, api } = ctx;
  let tab = 'schedules';
  root.innerHTML = `<div class="page-head"><div><h1>System Settings</h1><p>Working schedules, holidays, attendance and leave policies, evaluation rules, backups and the audit log.</p></div></div>
    <section class="card"><div class="tabs">${[['schedules', 'Working schedules'], ['holidays', 'Holidays'], ['policy', 'Attendance policy'], ['location', 'Work location'], ['evaluation', 'Evaluation rules'],
      ['leave', 'Leave types'], ['backup', 'Backup & restore'], ['audit', 'Audit log']].map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div data-body></div></section>`;
  const body = root.querySelector('[data-body]');
  root.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { tab = b.dataset.t; root.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }; });
  const setting = async (k) => (await api.select('settings', { eq: { key: k }, order: 'key', pk: 'key' }))[0]?.value;

  async function draw() {
    body.innerHTML = '<div class="empty">Loading...</div>';
    try { await ({ schedules, holidays, policy, location, evaluation, leave, backup, audit })[tab](); } catch (e) { body.innerHTML = `<div class="card-b"><div class="notice bad">${esc(e.message)}</div></div>`; }
  }

  async function schedules() {
    const rows = await api.select('work_schedules', { order: 'name' });
    body.innerHTML = `<div class="card-h"><span class="muted small">Late = signing in after start time + grace period. Days outside the working days are weekends.</span>
      <button class="btn primary sm" data-add>${ICON.plus} New schedule</button></div><div class="card-b flush">${table([
      { label: 'Schedule', html: (s) => `<b>${esc(s.name)}</b>${s.is_default ? ' <span class="pill orange">default</span>' : ''}${s.active ? '' : ' <span class="pill grey">inactive</span>'}` },
      { label: 'Hours', html: (s) => `${s.start_time.slice(0, 5)} - ${s.end_time.slice(0, 5)}` },
      { label: 'Working days', html: (s) => DAYS.filter(([n]) => s.work_days.includes(n)).map(([, l]) => l).join(', ') },
      { label: 'Grace (late)', html: (s) => `${s.grace_minutes} min` }, { label: 'Grace (early leave)', html: (s) => `${s.early_grace_minutes} min` },
      { label: '', cls: 'actions', html: (s) => `<button class="btn sm" data-ed="${s.id}">Edit</button>` },
    ], rows)}</div>`;
    const edit = (s) => modal({ title: s ? `Edit ${s.name}` : 'New working schedule', body: `
      <label class="field">Name<input name="name" value="${esc(s ? s.name : '')}"></label>
      <div class="grid-2"><label class="field">Start time<input type="time" name="start_time" value="${s ? s.start_time.slice(0, 5) : '09:00'}"></label>
        <label class="field">End time<input type="time" name="end_time" value="${s ? s.end_time.slice(0, 5) : '17:00'}"></label>
        <label class="field">Grace period for late arrival (min)<input type="number" min="0" max="180" name="grace_minutes" value="${s ? s.grace_minutes : 15}"></label>
        <label class="field">Grace period for early departure (min)<input type="number" min="0" max="180" name="early_grace_minutes" value="${s ? s.early_grace_minutes : 0}"></label></div>
      <div class="field" style="font-weight:600;color:var(--ink-2)">Working days<div class="days-pick">${DAYS.map(([n, l]) => `<label><input type="checkbox" name="work_days" data-group value="${n}" ${(s ? s.work_days : [7, 1, 2, 3, 4]).includes(n) ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
      <label class="check"><input type="checkbox" name="is_default" ${s && s.is_default ? 'checked' : ''}> Default schedule for new employees</label>
      ${s ? `<label class="check"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}> Active</label>` : ''}<div class="err" data-e></div>`,
    buttons: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onClick: async (el) => {
      const f = formData(el.querySelector('.modal-b'));
      try { await api.rpc('save_schedule', { p: { ...f, id: s ? s.id : null, work_days: f.work_days.map(Number) } }); }
      catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
      ok('Schedule saved.'); schedules();
    } }] });
    body.querySelector('[data-add]').onclick = () => edit(null);
    body.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => edit(rows.find((s) => s.id === b.dataset.ed)); });
  }

  async function holidays() {
    const rows = await api.select('holidays', { order: 'holiday_date', ascending: false });
    body.innerHTML = `<div class="card-h"><form class="filters" data-f><label class="field">Date<input type="date" name="d" required></label>
      <label class="field" style="min-width:240px">Holiday name<input name="n" placeholder="e.g. Revolution Day" required></label><button class="btn primary">${ICON.plus} Add holiday</button></form></div>
      <div class="card-b flush">${table([{ label: 'Date', html: (h) => `<b>${date(h.holiday_date)}</b>` }, { label: 'Holiday', key: 'name' },
      { label: '', cls: 'actions', html: (h) => `<button class="btn sm danger" data-del="${h.id}">Remove</button>` }], rows, { empty: 'No official holidays defined.' })}</div>`;
    const f = body.querySelector('[data-f]');
    f.onsubmit = (e) => { e.preventDefault(); busy(f.querySelector('button'), async () => { await api.rpc('save_holiday', { p_date: f.d.value, p_name: f.n.value }); ok('Holiday saved.'); holidays(); }); };
    body.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => busy(b, async () => { await api.rpc('delete_holiday', { p_id: b.dataset.del }); ok('Holiday removed.'); holidays(); }); });
  }

  async function policy() {
    const [p, company, maxDev] = await Promise.all([setting('attendance_policy'), setting('company_name'), setting('max_devices')]);
    body.innerHTML = `<form class="card-b" style="display:grid;gap:14px;max-width:640px" data-f>
      <label class="field">Company / organization name<input name="company" value="${esc(company)}"></label>
      <label class="field">Maximum authorized devices <span class="hint">(including the administrator device)</span><input type="number" min="1" max="100" name="max" value="${esc(maxDev)}"></label>
      <label class="field">Maximum shift length (hours) <span class="hint">- a sign-out must follow its sign-in within this time; after it the day is "missing sign-out"</span><input type="number" min="4" max="24" name="shift" value="${esc(p.max_shift_hours)}"></label>
      <label class="field">Minimum minutes between sign-in and sign-out <span class="hint">- protects against accidental double taps</span><input type="number" min="0" max="60" name="gap" value="${esc(p.min_minutes_between_punches)}"></label>
      <div><button class="btn primary">Save policy</button></div></form>`;
    const f = body.querySelector('[data-f]');
    f.onsubmit = (e) => { e.preventDefault(); busy(f.querySelector('button'), async () => {
      await api.rpc('save_setting', { p_key: 'company_name', p_value: f.company.value.trim() || 'ADAM HR' });
      await api.rpc('save_setting', { p_key: 'max_devices', p_value: Number(f.max.value) });
      await api.rpc('save_setting', { p_key: 'attendance_policy', p_value: { max_shift_hours: Number(f.shift.value), min_minutes_between_punches: Number(f.gap.value) } });
      ok('Attendance policy saved.');
    }); };
  }

  async function location() {
    const L = (await setting('work_location')) || { enabled: false, radius_m: 150 };
    body.innerHTML = `<form class="card-b" style="display:grid;gap:14px;max-width:680px" data-f>
      <div class="notice">When this is on, employees can sign in and sign out <b>only when their phone is within the allowed distance</b> of the work location.
        The phone's GPS position is checked by the server at every punch and saved with it.</div>
      <label class="check"><input type="checkbox" name="enabled" ${L.enabled ? 'checked' : ''}> Only allow sign in / sign out at the work location</label>
      <label class="field">Location name <span class="hint">(optional)</span><input name="label" value="${esc(L.label || '')}" placeholder="e.g. Main warehouse"></label>
      <div class="grid-3">
        <label class="field">Latitude<input name="lat" inputmode="decimal" value="${L.lat ?? ''}" placeholder="30.0444"></label>
        <label class="field">Longitude<input name="lng" inputmode="decimal" value="${L.lng ?? ''}" placeholder="31.2357"></label>
        <label class="field">Allowed distance (meters)<input type="number" min="20" max="5000" name="radius" value="${L.radius_m ?? 150}"></label>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn" data-here>Use my current location</button>
        <a class="btn ghost" data-map target="_blank" rel="noopener">Check on the map</a>
        <span class="muted small" data-acc></span>
      </div>
      <div class="muted small">Tip: press "Use my current location" from a <b>phone</b> while standing at the workplace - a computer's location is often hundreds of meters off.
        You can also copy the coordinates from Google Maps (right-click the place).</div>
      <div><button class="btn primary">Save work location</button></div></form>`;
    const f = body.querySelector('[data-f]');
    const map = f.querySelector('[data-map]'), acc = f.querySelector('[data-acc]');
    const syncMap = () => { const ok2 = f.lat.value && f.lng.value; map.style.display = ok2 ? '' : 'none';
      if (ok2) map.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.lat.value.trim())},${encodeURIComponent(f.lng.value.trim())}`; };
    f.lat.oninput = f.lng.oninput = syncMap; syncMap();
    f.querySelector('[data-here]').onclick = (e) => busy(e.currentTarget, async () => {
      const { currentPosition } = await import('./emp-home.js');
      const p = await currentPosition();
      f.lat.value = p.coords.latitude.toFixed(6); f.lng.value = p.coords.longitude.toFixed(6); syncMap();
      const a = Math.round(p.coords.accuracy);
      acc.innerHTML = a > 100 ? `<span style="color:var(--bad)">Accuracy about ${a} m - too rough. Use a phone with GPS at the workplace.</span>` : `Accuracy about ${a} m.`;
    });
    f.onsubmit = (e) => { e.preventDefault(); busy(f.querySelector('button.primary'), async () => {
      const num = (v) => (v.trim() === '' ? null : Number(v.trim().replace(',', '.')));
      const lat = num(f.lat.value), lng = num(f.lng.value);
      if ((lat !== null && Number.isNaN(lat)) || (lng !== null && Number.isNaN(lng))) throw new Error('Latitude and longitude must be numbers.');
      await api.rpc('save_setting', { p_key: 'work_location', p_value: { enabled: f.enabled.checked, lat, lng, radius_m: Number(f.radius.value), label: f.label.value.trim() || null } });
      ok(f.enabled.checked ? 'Work location saved. Punches are now only accepted there.' : 'Work location saved (check is off).');
    }); };
  }

  async function evaluation() {
    const w = await setting('evaluation');
    const L = w.levels || {};
    body.innerHTML = `<form class="card-b" style="display:grid;gap:16px;max-width:760px" data-f>
      <div class="notice">The four weights must add up to 100. Approved leave, approved permission minutes and official holidays are never counted against an employee.</div>
      <div class="grid-4"><label class="field">Punctuality<input type="number" min="0" max="100" name="punctuality" value="${w.punctuality}"></label>
        <label class="field">Attendance consistency<input type="number" min="0" max="100" name="consistency" value="${w.consistency}"></label>
        <label class="field">Working hours compliance<input type="number" min="0" max="100" name="hours" value="${w.hours}"></label>
        <label class="field">Permission &amp; absence discipline<input type="number" min="0" max="100" name="discipline" value="${w.discipline}"></label></div>
      <div class="muted small" data-sum></div>
      <h3>Discipline deductions (points)</h3>
      <div class="grid-3"><label class="field">Per missing sign-out<input type="number" step="0.5" min="0" name="missing_signout_penalty" value="${w.missing_signout_penalty}"></label>
        <label class="field">Per unexcused early departure<input type="number" step="0.5" min="0" name="early_departure_penalty" value="${w.early_departure_penalty}"></label>
        <label class="field">Per absence without leave<input type="number" step="0.5" min="0" name="absence_penalty" value="${w.absence_penalty}"></label></div>
      <h3>Evaluation levels (minimum score)</h3>
      <div class="grid-4"><label class="field">Excellent<input type="number" name="l_excellent" value="${L.excellent}"></label><label class="field">Very Good<input type="number" name="l_very_good" value="${L.very_good}"></label>
        <label class="field">Good<input type="number" name="l_good" value="${L.good}"></label><label class="field">Needs Improvement<input type="number" name="l_needs_improvement" value="${L.needs_improvement}"></label></div>
      <p class="muted small" style="margin:0">Below "Needs Improvement" = Poor.</p>
      <div><button class="btn primary">Save evaluation rules</button></div></form>`;
    const f = body.querySelector('[data-f]');
    const sum = () => { const s = ['punctuality', 'consistency', 'hours', 'discipline'].reduce((a, k) => a + Number(f[k].value || 0), 0); body.querySelector('[data-sum]').innerHTML = `Total: <b style="color:${s === 100 ? 'var(--ok)' : 'var(--bad)'}">${s}</b> / 100`; };
    f.oninput = sum; sum();
    f.onsubmit = (e) => { e.preventDefault(); busy(f.querySelector('button'), async () => {
      const n = (k) => Number(f[k].value);
      await api.rpc('save_setting', { p_key: 'evaluation', p_value: { punctuality: n('punctuality'), consistency: n('consistency'), hours: n('hours'), discipline: n('discipline'),
        missing_signout_penalty: n('missing_signout_penalty'), early_departure_penalty: n('early_departure_penalty'), absence_penalty: n('absence_penalty'),
        levels: { excellent: n('l_excellent'), very_good: n('l_very_good'), good: n('l_good'), needs_improvement: n('l_needs_improvement') } } });
      ok('Evaluation rules saved. Scores update immediately.');
    }); };
  }

  async function leave() {
    const rows = await api.select('leave_types', { order: 'sort', pk: 'code' });
    body.innerHTML = `<div class="card-b flush">${table([
      { label: 'Leave type', html: (t) => `<b>${esc(t.name)}</b>` },
      { label: 'Uses a balance', html: (t) => (t.deducts_balance ? '<span class="pill ok">Yes - deducted on approval</span>' : '<span class="pill grey">No</span>') },
      { label: 'Default days / year', key: 'default_days' },
      { label: 'Document required', html: (t) => (t.requires_attachment ? 'Yes' : 'No') },
      { label: 'Active', html: (t) => (t.active ? 'Yes' : 'No') },
      { label: '', cls: 'actions', html: (t) => `<button class="btn sm" data-ed="${t.code}">Edit</button>` },
    ], rows)}</div>`;
    body.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => {
      const t = rows.find((x) => x.code === b.dataset.ed);
      modal({ title: `Leave policy - ${t.name}`, body: `<label class="field">Name<input name="name" value="${esc(t.name)}"></label>
        <label class="check"><input type="checkbox" name="deducts_balance" ${t.deducts_balance ? 'checked' : ''}> Uses a yearly balance (deducted only when approved)</label>
        <label class="field">Default days per year (opening balance)<input type="number" step="0.5" min="0" name="default_days" value="${t.default_days}"></label>
        <label class="check"><input type="checkbox" name="requires_attachment" ${t.requires_attachment ? 'checked' : ''}> Supporting document required</label>
        <label class="check"><input type="checkbox" name="active" ${t.active ? 'checked' : ''}> Employees can request this leave</label>
        <p class="muted small" style="margin:0">Changing the default days affects new opening balances only. Adjust existing balances in Leave Management.</p><div class="err" data-e></div>`,
      buttons: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onClick: async (el) => {
        try { await api.rpc('save_leave_type', { p: { code: t.code, ...formData(el.querySelector('.modal-b')) } }); } catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
        ok('Leave policy saved.'); leave();
      } }] });
    }; });
  }

  async function backup() {
    const [rows, cfg] = await Promise.all([api.rpc('backup_list', {}), setting('backup')]);
    body.innerHTML = `<div class="card-h"><div class="btn-row"><button class="btn primary sm" data-new>${ICON.download} Create backup now</button>
      <label class="btn sm">${ICON.upload} Restore from file<input type="file" accept="application/json,.json" data-file hidden></label></div>
      <label class="check"><input type="checkbox" data-auto ${cfg.auto_daily ? 'checked' : ''}> Automatic daily backup (keeps the last ${cfg.keep})</label></div>
      <div class="card-b"><div class="notice">Backups are stored in the database and can be downloaded as a file. Keep a downloaded copy outside the system at least weekly (see docs/BACKUP_AND_RECOVERY.md).
        Supabase also keeps its own daily database backups on paid plans.</div></div>
      <div class="card-b flush">${table([{ label: 'Created', html: (b) => `<b>${dateTime(b.created_at)}</b>` }, { label: 'Type', key: 'kind' },
        { label: 'Records', html: (b) => `<span class="sub">${Object.entries(b.row_counts || {}).filter(([, n]) => n).map(([k, n]) => `${k.replace(/_/g, ' ')} ${n}`).join(', ')}</span>` },
        { label: 'Size', html: (b) => `${Math.round(b.size_bytes / 1024)} KB` },
        { label: '', cls: 'actions', html: (b) => `<button class="btn sm" data-dl="${b.id}">${ICON.download} Download</button>` }], rows, { empty: 'No backups yet.' })}</div>`;
    body.querySelector('[data-new]').onclick = (e) => busy(e.currentTarget, async () => { await api.rpc('create_backup', { p_kind: 'manual' }); ok('Backup created.'); backup(); });
    body.querySelector('[data-auto]').onchange = (e) => api.rpc('save_setting', { p_key: 'backup', p_value: { ...cfg, auto_daily: e.target.checked } }).then(() => ok('Saved.')).catch(fail);
    body.querySelectorAll('[data-dl]').forEach((b) => { b.onclick = () => busy(b, async () => {
      const data = await api.rpc('backup_download', { p_id: b.dataset.dl });
      download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `ADAM-HR-backup_${String(data.created_at).slice(0, 10)}.json`);
    }); });
    body.querySelector('[data-file]').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      let data;
      try { data = JSON.parse(await file.text()); } catch { return fail(new Error('This file is not a valid backup.')); }
      if (data.format !== 'ADAM-HR-BACKUP') return fail(new Error('This is not an ADAM HR backup file.'));
      modal({ title: 'Restore backup', body: `<div class="notice bad">This REPLACES all current data with the backup from <b>${esc(dateTime(data.created_at))}</b>. A safety backup of the current data is created first.</div>
        <label class="field">Type RESTORE to confirm<input name="c" autocomplete="off"></label><div class="err" data-e></div>`,
      buttons: [{ label: 'Cancel' }, { label: 'Restore', cls: 'danger', onClick: async (el) => {
        try { const r = await api.rpc('restore_backup', { p_data: data, p_confirm: el.querySelector('[name=c]').value.trim() }); ok(`Restored. Safety backup ${String(r.safety_backup).slice(0, 8)} kept.`); }
        catch (err) { el.querySelector('[data-e]').textContent = err.message; return false; }
        backup();
      } }] });
      e.target.value = '';
    };
  }

  async function audit() {
    const rows = await api.rpc('audit_list', { p_limit: 400 });
    body.innerHTML = `<div class="card-h"><span class="muted small">Every change in ADAM HR is recorded here and cannot be edited or deleted.</span></div><div class="card-b flush">${table([
      { label: 'Time', html: (a) => `<span class="nowrap">${dateTime(a.at)}</span>` }, { label: 'User', html: (a) => esc(a.user_email || 'system') },
      { label: 'Action', html: (a) => `<span class="pill grey">${esc(a.action)}</span>` }, { label: 'Details', html: (a) => esc(a.details || '') },
    ], rows, { empty: 'No entries.' })}</div>`;
  }

  await draw();
  void todayCairo;
}
