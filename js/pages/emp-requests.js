// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
// Employee: Request Permission (#/permission), Request Leave (#/leave), My Requests (#/requests).
import { esc, date, dateTime, pill, todayCairo, PERM_TYPES, uuid, mins } from '../util.js';
import { ICON, ok, busy, formData, confirmBox, table, fail } from '../ui.js';

const MAX_FILE = 5 * 1024 * 1024;

export async function render(ctx) {
  if (ctx.route === 'permission') return permissionForm(ctx);
  if (ctx.route === 'leave') return leaveForm(ctx);
  return myRequests(ctx);
}

async function uploadAttachment(ctx, input) {
  const f = input.files && input.files[0];
  if (!f) return null;
  if (f.size > MAX_FILE) throw new Error('The attachment must be smaller than 5 MB.');
  if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(f.type)) throw new Error('Attach a PDF or a photo (JPG / PNG).');
  const clean = f.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-60);
  return ctx.api.upload(`${ctx.session.employee.id}/${uuid()}-${clean}`, f);
}

function permissionForm(ctx) {
  const { root, api, session } = ctx;
  const today = todayCairo();
  root.innerHTML = `<div class="hello"><h1>Request Permission</h1><p>For a late arrival, an early departure or a personal permission.</p></div>
    <section class="card"><form class="card-b" style="display:grid;gap:14px" novalidate>
      <label class="field">Employee<input type="text" value="${esc(session.employee.full_name)} (${esc(session.employee.employee_code)})" disabled></label>
      <div class="grid-2">
        <label class="field">Date<input type="date" name="date" value="${today}" required></label>
        <label class="field">Permission type<select name="type">${Object.entries(PERM_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      </div>
      <div class="grid-2">
        <label class="field">From time <span class="hint">(optional)</span><input type="time" name="from"></label>
        <label class="field">Duration (minutes)<input type="number" name="duration" min="5" max="600" step="5" value="30" required></label>
      </div>
      <label class="field">Reason<textarea name="reason" required placeholder="Explain the reason"></textarea></label>
      <label class="field">Attachment <span class="hint">(optional - PDF or photo, max 5 MB)</span><input type="file" name="file" accept="application/pdf,image/png,image/jpeg,image/webp"></label>
      <div class="err" data-err></div>
      <button class="btn accent" type="submit">${ICON.hand} Submit request</button>
    </form></section>`;
  const form = root.querySelector('form');
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = formData(form);
    const err = root.querySelector('[data-err]');
    err.textContent = '';
    busy(form.querySelector('[type=submit]'), async () => {
      try {
        if (!f.reason || f.reason.length < 3) throw new Error('Please write the reason.');
        const att = await uploadAttachment(ctx, form.file);
        await api.rpc('submit_permission', { p_date: f.date, p_type: f.type, p_duration_minutes: Number(f.duration),
          p_reason: f.reason, p_from_time: f.from || null, p_attachment: att });
        ok('Permission request submitted. The administrator has been notified.');
        ctx.go('requests');
      } catch (e2) { err.textContent = e2.message; }
    });
  };
}

async function leaveForm(ctx) {
  const { root, api } = ctx;
  const today = todayCairo();
  const [types, bal] = await Promise.all([api.select('leave_types', { order: 'sort', pk: 'code' }), api.rpc('leave_balances', { p_year: Number(today.slice(0, 4)) })]);
  const balOf = Object.fromEntries(bal.map((b) => [b.leave_type, b]));
  root.innerHTML = `<div class="hello"><h1>Request Leave</h1><p>Your balance is only deducted when the administrator approves the request.</p></div>
    <div class="mini-stats">${bal.map((b) => `<div class="ms"><b>${b.remaining}</b><span>${esc(b.leave_name)} remaining${Number(b.pending) ? ` (${b.pending} pending)` : ''}</span></div>`).join('')}</div>
    <section class="card"><form class="card-b" style="display:grid;gap:14px" novalidate>
      <label class="field">Leave type<select name="type">${types.filter((t) => t.active).map((t) => `<option value="${t.code}">${esc(t.name)}${balOf[t.code] ? ` - ${balOf[t.code].remaining} day(s) left` : ''}</option>`).join('')}</select></label>
      <div class="grid-2">
        <label class="field">Start date<input type="date" name="start" value="${today}" required></label>
        <label class="field">End date<input type="date" name="end" value="${today}" required></label>
      </div>
      <label class="field">Reason<textarea name="reason" required></textarea></label>
      <label class="field">Supporting document <span class="hint" data-req>(optional - PDF or photo, max 5 MB)</span><input type="file" name="file" accept="application/pdf,image/png,image/jpeg,image/webp"></label>
      <p class="muted small" style="margin:0">Weekends and official holidays inside the dates are not counted as leave days.</p>
      <div class="err" data-err></div>
      <button class="btn accent" type="submit">${ICON.calendar} Submit leave request</button>
    </form></section>`;
  const form = root.querySelector('form');
  const syncReq = () => { const t = types.find((x) => x.code === form.type.value); root.querySelector('[data-req]').textContent = t && t.requires_attachment ? '(required for this leave type)' : '(optional - PDF or photo, max 5 MB)'; };
  form.type.onchange = syncReq; syncReq();
  form.start.onchange = () => { if (form.end.value < form.start.value) form.end.value = form.start.value; };
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = formData(form);
    const err = root.querySelector('[data-err]');
    err.textContent = '';
    busy(form.querySelector('[type=submit]'), async () => {
      try {
        if (!f.reason || f.reason.length < 3) throw new Error('Please write the reason.');
        const att = await uploadAttachment(ctx, form.file);
        const r = await api.rpc('submit_leave', { p_type: f.type, p_start: f.start, p_end: f.end, p_reason: f.reason, p_attachment: att });
        ok(`Leave request submitted (${r.days} working day(s)). The administrator has been notified.`);
        ctx.go('requests');
      } catch (e2) { err.textContent = e2.message; }
    });
  };
}

async function myRequests(ctx) {
  const { root, api } = ctx;
  const [perms, leaves] = await Promise.all([api.rpc('permission_list', {}), api.rpc('leave_list', {})]);
  const att = (p) => (p ? `<button class="btn sm ghost" data-file="${esc(p)}" title="Open attachment">${ICON.paperclip}</button>` : '');
  root.innerHTML = `<div class="hello"><h1>My Requests</h1><p>Pending requests can be cancelled until the administrator decides.</p></div>
    <div class="btn-row"><a class="btn accent" href="#/permission">${ICON.hand} New permission</a><a class="btn primary" href="#/leave">${ICON.calendar} New leave</a></div>
    <section class="card"><div class="card-h"><h3>Leave requests</h3></div><div class="card-b flush">${table([
      { label: '#', html: (r) => `<span class="muted">${r.request_no}</span>` },
      { label: 'Leave', html: (r) => `<b>${esc(r.leave_name)}</b><div class="sub">${date(r.start_date)} - ${date(r.end_date)} (${r.days} day(s))</div>` },
      { label: 'Status', html: (r) => pill(r.status) + (r.admin_comment ? `<div class="sub">${esc(r.admin_comment)}</div>` : '') },
      { label: '', cls: 'actions', html: (r) => att(r.attachment_path) + (r.status === 'pending' ? `<button class="btn sm danger" data-cl="${r.id}">Cancel</button>` : '') },
    ], leaves, { empty: 'No leave requests yet.' })}</div></section>
    <section class="card"><div class="card-h"><h3>Permission requests</h3></div><div class="card-b flush">${table([
      { label: '#', html: (r) => `<span class="muted">${r.request_no}</span>` },
      { label: 'Permission', html: (r) => `<b>${PERM_TYPES[r.ptype]}</b><div class="sub">${date(r.request_date)}${r.from_time ? ' from ' + r.from_time.slice(0, 5) : ''} - ${mins(r.duration_minutes)}</div>` },
      { label: 'Status', html: (r) => pill(r.status) + (r.admin_comment ? `<div class="sub">${esc(r.admin_comment)}</div>` : '') },
      { label: 'Sent', html: (r) => `<span class="sub">${dateTime(r.created_at)}</span>` },
      { label: '', cls: 'actions', html: (r) => att(r.attachment_path) + (r.status === 'pending' ? `<button class="btn sm danger" data-cp="${r.id}">Cancel</button>` : '') },
    ], perms, { empty: 'No permission requests yet.' })}</div></section>`;
  root.querySelectorAll('[data-cl]').forEach((b) => { b.onclick = async () => { if (await confirmBox('Cancel leave request', 'Cancel this leave request?', 'Cancel request', 'danger')) busy(b, async () => { await api.rpc('cancel_leave', { p_id: b.dataset.cl }); ok('Request cancelled.'); myRequests(ctx); }); }; });
  root.querySelectorAll('[data-cp]').forEach((b) => { b.onclick = async () => { if (await confirmBox('Cancel permission request', 'Cancel this permission request?', 'Cancel request', 'danger')) busy(b, async () => { await api.rpc('cancel_permission', { p_id: b.dataset.cp }); ok('Request cancelled.'); myRequests(ctx); }); }; });
  root.querySelectorAll('[data-file]').forEach((b) => { b.onclick = async () => { try { window.open(await api.fileUrl(b.dataset.file), '_blank', 'noopener'); } catch (e) { fail(e); } }; });
}
