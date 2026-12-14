// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, date, pill, initials, todayCairo } from '../util.js';
import { ICON, modal, ok, busy, formData, confirmBox, table } from '../ui.js';

export async function render(ctx) {
  const { root, api } = ctx;
  let filter = { q: '', status: 'active' };
  const [emps, scheds, users] = await Promise.all([
    api.select('employees', { order: 'employee_code' }),
    api.select('work_schedules', { order: 'name' }),
    api.rpc('admin_user_list', {}),
  ]);
  const schedName = Object.fromEntries(scheds.map((s) => [s.id, s.name]));
  const accountOf = Object.fromEntries(users.filter((u) => u.employee_id).map((u) => [u.employee_id, u]));
  root.innerHTML = `<div class="page-head"><div><h1>Employees</h1><p>${emps.filter((e) => e.status === 'active').length} active of ${emps.length} employees.</p></div>
      <button class="btn primary" data-add>${ICON.plus} Add employee</button></div>
    <section class="card"><div class="card-h"><div class="filters">
      <label class="field">Search<input type="search" data-q placeholder="Name, ID, department, e-mail"></label>
      <label class="field">Status<select data-st><option value="active">Active</option><option value="inactive">Inactive</option><option value="">All</option></select></label></div></div>
      <div class="card-b flush" data-list></div></section>`;
  const draw = () => {
    const q = filter.q.toLowerCase();
    const rows = emps.filter((e) => (!filter.status || e.status === filter.status)
      && (!q || [e.full_name, e.employee_code, e.department, e.email, e.job_title].join(' ').toLowerCase().includes(q)));
    root.querySelector('[data-list]').innerHTML = table([
      { label: 'Employee', html: (e) => `<div style="display:flex;gap:10px;align-items:center"><div class="avatar">${esc(initials(e.full_name))}</div><div><b>${esc(e.full_name)}</b><div class="sub">${esc(e.employee_code)}${e.email ? ' - ' + esc(e.email) : ''}</div></div></div>` },
      { label: 'Department / title', html: (e) => `${esc(e.department || '-')}<div class="sub">${esc(e.job_title || '')}</div>` },
      { label: 'Schedule', html: (e) => `<span class="sub">${esc(schedName[e.schedule_id] || '-')}</span>` },
      { label: 'Joined', html: (e) => date(e.joining_date) },
      { label: 'Account', html: (e) => (accountOf[e.id] ? pill(accountOf[e.id].status) : '<span class="pill grey">No account</span>') },
      { label: 'Status', html: (e) => pill(e.status) },
      { label: '', cls: 'actions', html: (e) => `<button class="btn sm" data-edit="${e.id}">Edit</button>
          ${e.status === 'active' ? `<button class="btn sm danger" data-deact="${e.id}">Deactivate</button>` : `<button class="btn sm ok" data-act="${e.id}">Activate</button>`}` },
    ], rows, { empty: 'No employees match.' });
    root.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => editor(ctx, emps.find((e) => e.id === b.dataset.edit), scheds); });
    root.querySelectorAll('[data-deact]').forEach((b) => { b.onclick = async () => {
      const e = emps.find((x) => x.id === b.dataset.deact);
      if (await confirmBox('Deactivate employee', `Deactivate <b>${esc(e.full_name)}</b>? Their account is disabled and their devices are revoked immediately. Attendance history is kept.`, 'Deactivate', 'danger'))
        busy(b, async () => { await api.rpc('set_employee_status', { p_employee_id: e.id, p_status: 'inactive' }); ok('Employee deactivated.'); render(ctx); });
    }; });
    root.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => busy(b, async () => {
      await api.rpc('set_employee_status', { p_employee_id: b.dataset.act, p_status: 'active' });
      ok('Employee activated. Re-activate the user account in Devices & Access if needed.'); render(ctx);
    }); });
  };
  root.querySelector('[data-q]').oninput = (e) => { filter.q = e.target.value; draw(); };
  root.querySelector('[data-st]').onchange = (e) => { filter.status = e.target.value; draw(); };
  root.querySelector('[data-add]').onclick = () => editor(ctx, null, scheds);
  draw();
  ctx.onLive(() => render(ctx));
}

function editor(ctx, e, scheds) {
  const v = e || { joining_date: todayCairo(), schedule_id: (scheds.find((s) => s.is_default) || {}).id };
  modal({ title: e ? `Edit ${e.full_name}` : 'Add employee', wide: true, body: `
    <div class="grid-2">
      <label class="field">Full name *<input name="full_name" value="${esc(v.full_name || '')}" required></label>
      <label class="field">Employee ID <span class="hint">(blank = automatic)</span><input name="employee_code" value="${esc(v.employee_code || '')}" placeholder="EMP-007"></label>
      <label class="field">E-mail <span class="hint">(authorizes this address to register)</span><input name="email" type="email" value="${esc(v.email || '')}"></label>
      <label class="field">Phone<input name="phone" value="${esc(v.phone || '')}"></label>
      <label class="field">Department<input name="department" value="${esc(v.department || '')}"></label>
      <label class="field">Job title<input name="job_title" value="${esc(v.job_title || '')}"></label>
      <label class="field">Working schedule<select name="schedule_id">${scheds.filter((s) => s.active || s.id === v.schedule_id).map((s) => `<option value="${s.id}" ${s.id === v.schedule_id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <label class="field">Joining date<input name="joining_date" type="date" value="${esc(v.joining_date || '')}"></label>
    </div>
    <label class="field">Notes<textarea name="notes">${esc(v.notes || '')}</textarea></label>
    ${e ? '' : '<p class="muted small" style="margin:0">Opening leave balances for this year are created from the leave policy (System Settings - Leave types). You can adjust them in Leave Management.</p>'}
    <div class="err" data-e></div>`,
  buttons: [{ label: 'Cancel' }, { label: e ? 'Save changes' : 'Add employee', cls: 'primary', onClick: async (el) => {
    const f = formData(el.querySelector('.modal-b'));
    if (f.full_name.length < 2) { el.querySelector('[data-e]').textContent = 'Enter the full name.'; return false; }
    try { await ctx.api.rpc('save_employee', { p: { ...f, id: e ? e.id : null } }); }
    catch (err) { el.querySelector('[data-e]').textContent = err.message; return false; }
    ok(e ? 'Employee updated.' : 'Employee added.'); render(ctx);
  } }] });
}
