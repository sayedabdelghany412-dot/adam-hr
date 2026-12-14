// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, date, dateTime, pill, mins, PERM_TYPES, initials } from '../util.js';
import { ICON, ok, busy, table, promptBox, fail } from '../ui.js';

export async function render(ctx) {
  const { root, api } = ctx;
  let status = 'pending';
  root.innerHTML = `<div class="page-head"><div><h1>Permission Requests</h1><p>Late arrival, early departure and personal permissions. Approved minutes are excused in attendance and evaluation.</p></div></div>
    <section class="card"><div class="tabs" data-tabs></div><div class="card-b flush" data-list></div></section>`;
  const draw = async () => {
    const all = await api.rpc('permission_list', {});
    const count = (s) => all.filter((r) => r.status === s).length;
    root.querySelector('[data-tabs]').innerHTML = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled'], ['', 'All']]
      .map(([k, l]) => `<button data-s="${k}" class="${status === k ? 'on' : ''}">${l}${k === 'pending' && count('pending') ? `<span class="count">${count('pending')}</span>` : ''}</button>`).join('');
    root.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { status = b.dataset.s; draw(); }; });
    const rows = all.filter((r) => !status || r.status === status);
    root.querySelector('[data-list]').innerHTML = table([
      { label: '#', html: (r) => `<span class="muted">${r.request_no}</span>` },
      { label: 'Employee', html: (r) => `<div style="display:flex;gap:10px;align-items:center"><div class="avatar">${esc(initials(r.employee_name))}</div><div><b>${esc(r.employee_name)}</b><div class="sub">${esc(r.employee_code)}</div></div></div>` },
      { label: 'Permission', html: (r) => `<b>${PERM_TYPES[r.ptype]}</b><div class="sub">${date(r.request_date)}${r.from_time ? ' from ' + r.from_time.slice(0, 5) : ''} - ${mins(r.duration_minutes)}</div>` },
      { label: 'Reason', html: (r) => esc(r.reason) + (r.attachment_path ? ` <button class="btn sm ghost" data-file="${esc(r.attachment_path)}" title="Attachment">${ICON.paperclip}</button>` : '') },
      { label: 'Status', html: (r) => pill(r.status) + (r.admin_comment ? `<div class="sub">${esc(r.admin_comment)}</div>` : '') + (r.decided_at ? `<div class="sub">${dateTime(r.decided_at)}</div>` : '') },
      { label: 'Submitted', html: (r) => `<span class="sub">${dateTime(r.created_at)}</span>` },
      { label: '', cls: 'actions', html: (r) => (r.status === 'pending'
        ? `<button class="btn sm ok" data-ap="${r.id}">${ICON.check} Approve</button> <button class="btn sm danger" data-rj="${r.id}">Reject</button>`
        : r.status === 'approved' ? `<button class="btn sm" data-cn="${r.id}">Cancel</button>` : '') },
    ], rows, { empty: status === 'pending' ? 'No pending permission requests.' : 'No requests.' });
    const decide = (id, decision, btn) => promptBox(decision === 'approve' ? 'Approve permission' : 'Reject permission', 'Comment for the employee' + (decision === 'approve' ? ' (optional)' : ''),
      { okLabel: decision === 'approve' ? 'Approve' : 'Reject', cls: decision === 'approve' ? 'primary' : 'danger', required: decision === 'reject' })
      .then((c) => { if (c !== null) busy(btn, async () => { await api.rpc('decide_permission', { p_id: id, p_decision: decision, p_comment: c }); ok(`Request ${decision === 'approve' ? 'approved' : 'rejected'}.`); draw(); }); });
    root.querySelectorAll('[data-ap]').forEach((b) => { b.onclick = () => decide(b.dataset.ap, 'approve', b); });
    root.querySelectorAll('[data-rj]').forEach((b) => { b.onclick = () => decide(b.dataset.rj, 'reject', b); });
    root.querySelectorAll('[data-cn]').forEach((b) => { b.onclick = () => busy(b, async () => { await api.rpc('cancel_permission', { p_id: b.dataset.cn }); ok('Approved permission cancelled.'); draw(); }); });
    root.querySelectorAll('[data-file]').forEach((b) => { b.onclick = async () => { try { window.open(await api.fileUrl(b.dataset.file), '_blank', 'noopener'); } catch (e) { fail(e); } }; });
  };
  await draw();
  ctx.onLive(() => { if (!document.querySelector('.modal-bg')) draw(); });
}
