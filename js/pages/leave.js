// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, date, dateTime, pill, initials, todayCairo } from '../util.js';
import { ICON, ok, busy, table, promptBox, modal, fail, confirmBox } from '../ui.js';
import * as X from '../export.js';

export async function render(ctx) {
  const { root, api } = ctx;
  const st = { tab: 'requests', status: 'pending', year: Number(todayCairo().slice(0, 4)) };
  root.innerHTML = `<div class="page-head"><div><h1>Leave Management</h1><p>Balances are deducted only when a request is approved, according to the leave policy.</p></div></div>
    <section class="card"><div class="tabs"><button data-t="requests" class="on">Leave requests</button><button data-t="balances">Leave balances</button></div><div data-body></div></section>`;
  const body = root.querySelector('[data-body]');
  root.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { st.tab = b.dataset.t; root.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }; });
  const draw = () => (st.tab === 'requests' ? requests() : balances());

  async function requests() {
    const all = await api.rpc('leave_list', {});
    const n = all.filter((r) => r.status === 'pending').length;
    body.innerHTML = `<div class="card-h"><div class="btn-row">${[['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled'], ['', 'All']]
      .map(([k, l]) => `<button class="btn sm ${st.status === k ? 'primary' : ''}" data-s="${k}">${l}${k === 'pending' && n ? ` (${n})` : ''}</button>`).join('')}</div></div><div class="card-b flush" data-list></div>`;
    body.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { st.status = b.dataset.s; requests(); }; });
    const rows = all.filter((r) => !st.status || r.status === st.status);
    body.querySelector('[data-list]').innerHTML = table([
      { label: '#', html: (r) => `<span class="muted">${r.request_no}</span>` },
      { label: 'Employee', html: (r) => `<div style="display:flex;gap:10px;align-items:center"><div class="avatar">${esc(initials(r.employee_name))}</div><div><b>${esc(r.employee_name)}</b><div class="sub">${esc(r.employee_code)}</div></div></div>` },
      { label: 'Leave', html: (r) => `<b>${esc(r.leave_name)}</b><div class="sub">${date(r.start_date)} - ${date(r.end_date)}</div>` },
      { label: 'Days', html: (r) => `<b>${r.days}</b>`, cls: 'num' },
      { label: 'Reason', html: (r) => esc(r.reason) + (r.attachment_path ? ` <button class="btn sm ghost" data-file="${esc(r.attachment_path)}" title="Document">${ICON.paperclip}</button>` : '') },
      { label: 'Status', html: (r) => pill(r.status) + (r.admin_comment ? `<div class="sub">${esc(r.admin_comment)}</div>` : '') + (r.decided_at ? `<div class="sub">${dateTime(r.decided_at)}</div>` : '') },
      { label: '', cls: 'actions', html: (r) => (r.status === 'pending'
        ? `<button class="btn sm ok" data-ap="${r.id}">${ICON.check} Approve</button> <button class="btn sm danger" data-rj="${r.id}">Reject</button>`
        : r.status === 'approved' ? `<button class="btn sm" data-cn="${r.id}">Cancel leave</button>` : '') },
    ], rows, { empty: 'No leave requests.' });
    const decide = (id, decision, btn) => promptBox(decision === 'approve' ? 'Approve leave' : 'Reject leave', 'Comment for the employee' + (decision === 'approve' ? ' (optional)' : ''),
      { okLabel: decision === 'approve' ? 'Approve' : 'Reject', cls: decision === 'approve' ? 'primary' : 'danger', required: decision === 'reject' })
      .then((c) => { if (c !== null) busy(btn, async () => { await api.rpc('decide_leave', { p_id: id, p_decision: decision, p_comment: c }); ok(`Leave ${decision === 'approve' ? 'approved - balance updated' : 'rejected'}.`); requests(); }); });
    body.querySelectorAll('[data-ap]').forEach((b) => { b.onclick = () => decide(b.dataset.ap, 'approve', b); });
    body.querySelectorAll('[data-rj]').forEach((b) => { b.onclick = () => decide(b.dataset.rj, 'reject', b); });
    body.querySelectorAll('[data-cn]').forEach((b) => { b.onclick = async () => {
      const reason = await promptBox('Cancel approved leave', 'Reason (the deducted days are returned to the balance)', { required: true, okLabel: 'Cancel leave', cls: 'danger' });
      if (reason !== null) busy(b, async () => { await api.rpc('cancel_leave', { p_id: b.dataset.cn, p_reason: reason }); ok('Leave cancelled and balance restored.'); requests(); });
    }; });
    body.querySelectorAll('[data-file]').forEach((b) => { b.onclick = async () => { try { window.open(await api.fileUrl(b.dataset.file), '_blank', 'noopener'); } catch (e) { fail(e); } }; });
  }

  async function balances() {
    body.innerHTML = `<div class="card-h"><div class="filters"><label class="field">Year<select data-y>${[st.year - 1, st.year, st.year + 1].map((y) => `<option ${y === st.year ? 'selected' : ''}>${y}</option>`).join('')}</select></label></div>
      <div class="btn-row"><button class="btn sm" data-alloc>Create opening balances for ${st.year}</button><button class="btn sm" data-xls>${ICON.excel} Excel</button></div></div><div class="card-b flush" data-list></div>`;
    const rows = await api.rpc('leave_balances', { p_year: st.year });
    const types = [...new Map(rows.map((r) => [r.leave_type, r.leave_name])).entries()];
    const byEmp = [...rows.reduce((m, r) => m.set(r.employee_id, [...(m.get(r.employee_id) || []), r]), new Map()).values()];
    body.querySelector('[data-list]').innerHTML = table([
      { label: 'Employee', html: (g) => `<b>${esc(g[0].employee_name)}</b><div class="sub">${esc(g[0].employee_code)}</div>` },
      ...types.map(([code, name]) => ({ label: name, html: (g) => { const b = g.find((x) => x.leave_type === code) || {}; return `<b>${b.remaining}</b> <span class="sub">of ${b.entitled}${Number(b.pending) ? `, ${b.pending} pending` : ''}</span>`; } })),
      { label: '', cls: 'actions', html: (g) => `<button class="btn sm" data-adj="${g[0].employee_id}">Adjust</button> <button class="btn sm" data-hist="${g[0].employee_id}">History</button>` },
    ], byEmp, { empty: 'No active employees.' });
    body.querySelector('[data-y]').onchange = (e) => { st.year = Number(e.target.value); balances(); };
    body.querySelector('[data-alloc]').onclick = async (e) => {
      const btn = e.currentTarget;
      if (await confirmBox('Opening balances', `Create ${st.year} opening balances (default days per leave type) for every active employee that does not have one yet?`, 'Create'))
        busy(btn, async () => { const n = await api.rpc('allocate_year', { p_year: st.year }); ok(`${n} balance(s) created.`); balances(); });
    };
    body.querySelector('[data-xls]').onclick = (e) => busy(e.currentTarget, () => X.tableExcel({ title: `Leave balances ${st.year}`, subtitle: 'Entitled / used / pending / remaining days',
      columns: [{ label: 'Employee', text: (r) => r.employee_name, width: 24 }, { label: 'ID', text: (r) => r.employee_code }, { label: 'Leave type', text: (r) => r.leave_name, width: 16 },
        { label: 'Entitled', text: (r) => r.entitled, value: (r) => Number(r.entitled) }, { label: 'Used', text: (r) => r.used, value: (r) => Number(r.used) },
        { label: 'Pending', text: (r) => r.pending, value: (r) => Number(r.pending) }, { label: 'Remaining', text: (r) => r.remaining, value: (r) => Number(r.remaining) }], rows }, `ADAM-HR_leave-balances_${st.year}`));
    body.querySelectorAll('[data-adj]').forEach((b) => { b.onclick = () => adjust(byEmp.find((g) => g[0].employee_id === b.dataset.adj)); });
    body.querySelectorAll('[data-hist]').forEach((b) => { b.onclick = () => history(byEmp.find((g) => g[0].employee_id === b.dataset.hist)); });
  }

  function adjust(g) {
    modal({ title: `Leave entitlement ${st.year} - ${g[0].employee_name}`, body: `
      <p class="muted" style="margin:0">Set the total entitlement for the year. The change is recorded as an adjustment with your note.</p>
      ${g.map((b) => `<label class="field">${esc(b.leave_name)} <span class="hint">(now ${b.entitled}, used ${b.used})</span><input type="number" step="0.5" min="0" max="365" name="${b.leave_type}" value="${b.entitled}"></label>`).join('')}
      <label class="field">Note *<input name="note" placeholder="e.g. Senior staff - 25 days per labour law"></label><div class="err" data-e></div>`,
    buttons: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onClick: async (el) => {
      const note = el.querySelector('[name=note]').value.trim();
      if (note.length < 3) { el.querySelector('[data-e]').textContent = 'Write a note explaining the change.'; return false; }
      try {
        for (const b of g) {
          const v = Number(el.querySelector(`[name=${b.leave_type}]`).value);
          if (v !== Number(b.entitled)) await api.rpc('set_leave_entitlement', { p_employee: b.employee_id, p_year: st.year, p_type: b.leave_type, p_days: v, p_note: note });
        }
      } catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
      ok('Leave entitlement updated.'); balances();
    } }] });
  }

  async function history(g) {
    const rows = await api.rpc('leave_history', { p_employee: g[0].employee_id, p_year: st.year });
    modal({ title: `Leave transactions ${st.year} - ${g[0].employee_name}`, wide: true, body: `<div style="margin:-20px">${table([
      { label: 'When', html: (r) => dateTime(r.created_at) }, { label: 'Type', key: 'leave_type' }, { label: 'Kind', key: 'kind' },
      { label: 'Days', html: (r) => `<b style="color:${Number(r.days) < 0 ? 'var(--bad)' : 'var(--ok)'}">${Number(r.days) > 0 ? '+' : ''}${r.days}</b>` },
      { label: 'Request', html: (r) => (r.request_no ? '#' + r.request_no : '-') }, { label: 'Note', key: 'note' }, { label: 'By', key: 'created_by_email' },
    ], rows, { empty: 'No transactions.' })}</div>`, buttons: [{ label: 'Close' }] });
  }

  await draw();
  ctx.onLive(() => { if (st.tab === 'requests' && !document.querySelector('.modal-bg')) requests(); });
}
