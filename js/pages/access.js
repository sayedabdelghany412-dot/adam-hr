// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, dateTime, pill, initials } from '../util.js';
import { ICON, modal, ok, busy, table, confirmBox, promptBox, fail, toast } from '../ui.js';

export async function render(ctx) {
  const { root, api } = ctx;
  let tab = 'users';
  root.innerHTML = `<div class="page-head"><div><h1>Devices &amp; Access</h1><p>Only e-mail addresses you add can register. An e-mail you link to an employee is already approved: the account and its first device work at once. Any later device still needs your approval.</p></div></div>
    <section class="card"><div class="tabs" data-tabs></div><div data-body></div></section>`;
  const body = root.querySelector('[data-body]');

  async function draw() {
    const [users, devices, emails, emps, maxDev] = await Promise.all([
      api.rpc('admin_user_list', {}), api.rpc('device_list', {}), api.select('authorized_emails', { order: 'email', pk: 'email' }),
      api.select('employees', { order: 'full_name' }), api.select('settings', { eq: { key: 'max_devices' }, order: 'key', pk: 'key' }),
    ]);
    const max = Number(maxDev[0]?.value ?? 7);
    const approved = devices.filter((d) => d.status === 'approved').length;
    const pu = users.filter((u) => u.status === 'pending').length, pd = devices.filter((d) => d.status === 'pending').length;
    root.querySelector('[data-tabs]').innerHTML = [['users', 'User accounts', pu], ['emails', 'Authorized e-mails', 0], ['devices', `Devices (${approved}/${max})`, pd]]
      .map(([k, l, n]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${l}${n ? `<span class="count">${n}</span>` : ''}</button>`).join('');
    root.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { tab = b.dataset.t; draw(); }; });
    const linked = new Set(users.filter((u) => u.employee_id).map((u) => u.employee_id));
    const empOptions = (sel) => `<option value="">- not linked -</option>${emps.filter((e) => e.status === 'active' && (!linked.has(e.id) || e.id === sel)).map((e) => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.full_name)} (${esc(e.employee_code)})</option>`).join('')}`;

    if (tab === 'users') {
      body.innerHTML = `<div class="card-b flush">${table([
        { label: 'User', html: (u) => `<div style="display:flex;gap:10px;align-items:center"><div class="avatar">${esc(initials(u.full_name || u.email))}</div><div><b>${esc(u.full_name || '-')}</b><div class="sub">${esc(u.email)}</div></div></div>` },
        { label: 'Role', html: (u) => (u.role === 'admin' ? '<span class="pill orange">Administrator</span>' : '<span class="pill">Employee</span>') },
        { label: 'Employee record', html: (u) => esc(u.employee_name || '-') },
        { label: 'Status', html: (u) => pill(u.status) + (u.review_note ? `<div class="sub">${esc(u.review_note)}</div>` : '') },
        { label: 'Last login', html: (u) => `<span class="sub">${dateTime(u.last_sign_in_at || u.last_seen_at)}</span>` },
        { label: 'Registered', html: (u) => `<span class="sub">${dateTime(u.created_at)}</span>` },
        { label: '', cls: 'actions', html: (u) => (u.status === 'pending'
          ? `<button class="btn sm ok" data-ap="${u.id}">${ICON.check} Approve</button> <button class="btn sm danger" data-rj="${u.id}">Reject</button>`
          : u.role === 'admin' ? '' : `<button class="btn sm" data-ed="${u.id}">Edit</button> ${u.status === 'active' ? `<button class="btn sm" data-pw="${u.id}">Set password</button> <button class="btn sm danger" data-off="${u.id}">Deactivate</button>` : `<button class="btn sm ok" data-on="${u.id}">Activate</button>`}`) },
      ], users, { empty: 'No user accounts yet.' })}</div>`;
      body.querySelectorAll('[data-ap]').forEach((b) => { b.onclick = () => {
        const u = users.find((x) => x.id === b.dataset.ap);
        modal({ title: `Approve ${u.email}`, body: `<label class="field">Link to employee record<select name="emp">${empOptions(u.employee_id)}</select></label>
          <label class="field">Note (optional)<input name="note"></label><div class="err" data-e></div>`,
        buttons: [{ label: 'Cancel' }, { label: 'Approve account', cls: 'primary', onClick: async (el) => {
          try { await api.rpc('review_user', { p_user_id: u.id, p_decision: 'approve', p_employee_id: el.querySelector('[name=emp]').value || null, p_note: el.querySelector('[name=note]').value }); }
          catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
          ok('Account approved. The employee can now register their device.'); draw();
        } }] });
      }; });
      body.querySelectorAll('[data-rj]').forEach((b) => { b.onclick = async () => {
        const note = await promptBox('Reject registration', 'Reason (shown to the user)', { okLabel: 'Reject', cls: 'danger' });
        if (note !== null) busy(b, async () => { await api.rpc('review_user', { p_user_id: b.dataset.rj, p_decision: 'reject', p_note: note }); ok('Registration rejected.'); draw(); });
      }; });
      body.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => {
        const u = users.find((x) => x.id === b.dataset.ed);
        modal({ title: `Edit ${u.email}`, body: `<label class="field">Employee record<select name="emp">${empOptions(u.employee_id)}</select></label><div class="err" data-e></div>`,
          buttons: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onClick: async (el) => {
            try { await api.rpc('update_user', { p_user_id: u.id, p_status: u.status === 'disabled' ? 'disabled' : 'active', p_employee_id: el.querySelector('[name=emp]').value || null }); }
            catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
            ok('Account updated.'); draw();
          } }] });
      }; });
      body.querySelectorAll('[data-off]').forEach((b) => { b.onclick = async () => {
        const u = users.find((x) => x.id === b.dataset.off);
        if (await confirmBox('Deactivate account', `Deactivate <b>${esc(u.email)}</b>? The user is blocked immediately and their devices are revoked.`, 'Deactivate', 'danger'))
          busy(b, async () => { await api.rpc('update_user', { p_user_id: u.id, p_status: 'disabled', p_employee_id: u.employee_id }); ok('Account deactivated.'); draw(); });
      }; });
      body.querySelectorAll('[data-on]').forEach((b) => { b.onclick = () => busy(b, async () => {
        const u = users.find((x) => x.id === b.dataset.on);
        await api.rpc('update_user', { p_user_id: u.id, p_status: 'active', p_employee_id: u.employee_id }); ok('Account activated.'); draw();
      }); });
      body.querySelectorAll('[data-pw]').forEach((b) => { b.onclick = () => {
        const u = users.find((x) => x.id === b.dataset.pw);
        modal({ title: `Set a new password for ${u.email}`, body: `<p class="muted" style="margin:0">Use this when an employee forgot the password. Give it to them in person; they can change it from the menu.</p>
          <label class="field">New password<input name="p" type="text" value="${suggestPassword()}" autocomplete="off"></label><div class="err" data-e></div>`,
        buttons: [{ label: 'Cancel' }, { label: 'Set password', cls: 'primary', onClick: async (el) => {
          const p = el.querySelector('[name=p]').value;
          if (p.length < 8) { el.querySelector('[data-e]').textContent = 'At least 8 characters.'; return false; }
          try { await api.fn({ action: 'set_password', user_id: u.id, password: p }); }
          catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
          ok('Password changed.');
        } }] });
      }; });
    }

    if (tab === 'emails') {
      body.innerHTML = `<div class="card-h"><span class="muted small">An employee's e-mail is authorized automatically when you add it to the employee record.</span>
        <button class="btn primary sm" data-add>${ICON.plus} Authorize e-mail</button></div><div class="card-b flush">${table([
        { label: 'E-mail', html: (a) => `<b>${esc(a.email)}</b>${a.note ? `<div class="sub">${esc(a.note)}</div>` : ''}` },
        { label: 'Employee', html: (a) => esc((emps.find((e) => e.id === a.employee_id) || {}).full_name || '-') },
        { label: 'Role', html: (a) => esc(a.role) },
        { label: 'Registered', html: (a) => (users.some((u) => u.email === a.email) ? pill(users.find((u) => u.email === a.email).status) : '<span class="pill grey">Not yet</span>') },
        { label: 'Invited', html: (a) => `<span class="sub">${a.invited_at ? dateTime(a.invited_at) : '-'}</span>` },
        { label: 'Authorized', html: (a) => (a.active ? '<span class="pill ok">Yes</span>' : '<span class="pill grey">Disabled</span>') },
        { label: '', cls: 'actions', html: (a) => `<button class="btn sm" data-inv="${esc(a.email)}">${ICON.mail} Invite</button> ${a.active ? `<button class="btn sm danger" data-dis="${esc(a.email)}">Disable</button>` : `<button class="btn sm ok" data-en="${esc(a.email)}">Enable</button>`}` },
      ], emails, { empty: 'No authorized e-mail addresses yet.' })}</div>`;
      body.querySelector('[data-add]').onclick = () => modal({ title: 'Authorize an e-mail address', body: `
        <label class="field">E-mail<input name="email" type="email"></label>
        <label class="field">Employee record<select name="emp">${empOptions(null)}</select></label>
        <label class="field">Note (optional)<input name="note"></label><div class="err" data-e></div>`,
      buttons: [{ label: 'Cancel' }, { label: 'Authorize', cls: 'primary', onClick: async (el) => {
        const g = (n) => el.querySelector(`[name=${n}]`).value.trim();
        try { await api.rpc('save_authorized_email', { p_email: g('email'), p_employee_id: g('emp') || null, p_role: 'employee', p_note: g('note') }); }
        catch (e) { el.querySelector('[data-e]').textContent = e.message; return false; }
        ok('E-mail authorized. When it is linked to an employee, the account is approved as soon as they register.'); draw();
      } }] });
      const setActive = (email, active, btn) => busy(btn, async () => {
        const a = emails.find((x) => x.email === email);
        await api.rpc('save_authorized_email', { p_email: a.email, p_employee_id: a.employee_id, p_role: a.role, p_note: a.note, p_active: active });
        ok(active ? 'E-mail enabled.' : 'E-mail can no longer register.'); draw();
      });
      body.querySelectorAll('[data-dis]').forEach((b) => { b.onclick = () => setActive(b.dataset.dis, false, b); });
      body.querySelectorAll('[data-en]').forEach((b) => { b.onclick = () => setActive(b.dataset.en, true, b); });
      body.querySelectorAll('[data-inv]').forEach((b) => { b.onclick = () => invite(b.dataset.inv); });
    }

    if (tab === 'devices') {
      body.innerHTML = `<div class="card-h"><span class="muted small"><b>${approved}</b> of <b>${max}</b> authorized devices in use (including yours). Change the limit in System Settings.</span></div>
        <div class="card-b flush">${table([
        { label: 'Device', html: (d) => `<b>${esc(d.name)}</b>${d.shared ? ' <span class="pill info">shared</span>' : ''}<div class="sub">${esc((d.user_agent || '').slice(0, 70))}</div>` },
        { label: 'Registered by', html: (d) => `${esc(d.user_name || '-')}<div class="sub">${esc(d.user_email || '')}</div>` },
        { label: 'Status', html: (d) => pill(d.status) },
        { label: 'Requested', html: (d) => `<span class="sub">${dateTime(d.requested_at)}</span>` },
        { label: 'Last used', html: (d) => `<span class="sub">${dateTime(d.last_seen_at)}${d.last_ip ? '<br>' + esc(d.last_ip) : ''}</span>` },
        { label: '', cls: 'actions', html: (d) => (d.status === 'pending'
          ? `<button class="btn sm ok" data-dap="${d.id}">${ICON.check} Approve</button> <button class="btn sm danger" data-drj="${d.id}">Reject</button>`
          : d.status === 'approved' ? `<button class="btn sm" data-dsh="${d.id}">${d.shared ? 'Make personal' : 'Make shared'}</button> <button class="btn sm danger" data-drv="${d.id}">Revoke</button>`
          : `<button class="btn sm" data-dap="${d.id}">Re-approve</button>`) },
      ], devices, { empty: 'No devices registered yet.' })}</div>`;
      const act = (id, decision, extra, msg, btn) => busy(btn, async () => { await api.rpc('decide_device', { p_device_id: id, p_decision: decision, ...extra }); ok(msg); draw(); });
      body.querySelectorAll('[data-dap]').forEach((b) => { b.onclick = () => act(b.dataset.dap, 'approve', {}, 'Device approved.', b); });
      body.querySelectorAll('[data-drj]').forEach((b) => { b.onclick = () => act(b.dataset.drj, 'reject', {}, 'Device rejected.', b); });
      body.querySelectorAll('[data-drv]').forEach((b) => { b.onclick = async () => { if (await confirmBox('Revoke device', 'Revoke this device? It stops working immediately.', 'Revoke', 'danger')) act(b.dataset.drv, 'revoke', {}, 'Device revoked.', b); }; });
      body.querySelectorAll('[data-dsh]').forEach((b) => { b.onclick = () => { const d = devices.find((x) => x.id === b.dataset.dsh); act(d.id, 'update', { p_shared: !d.shared }, d.shared ? 'Device is personal again.' : 'Device is now shared: any active employee can sign in/out on it.', b); }; });
    }
  }

  async function invite(email) {
    const link = location.origin + location.pathname;
    const text = `Hello,\n\nYou are invited to ADAM HR, our HR and attendance system.\n\n1. Open: ${link}\n2. Choose "Register" and use this e-mail address: ${email}\n3. After the administrator approves your account, register your device.\n\nADAM HR - Developed & Owned by Sayed Abdelghany`;
    modal({ title: `Invitation for ${email}`, body: `<p class="muted" style="margin:0">Send this invitation from your own e-mail or WhatsApp.</p>
      <textarea readonly style="min-height:190px" data-t>${esc(text)}</textarea>`,
    buttons: [{ label: 'Close' }, { label: 'Copy text', onClick: async () => { await navigator.clipboard.writeText(text).catch(() => fail(new Error('Copy failed - select the text and copy it.'))); toast('Invitation copied.', 'ok'); await api.rpc('mark_invited', { p_email: email }); draw(); } },
      { label: 'Open in e-mail app', cls: 'primary', onClick: async () => { window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your ADAM HR invitation')}&body=${encodeURIComponent(text)}`; await api.rpc('mark_invited', { p_email: email }); draw(); } }] });
  }

  await draw();
  ctx.onLive(() => { if (!document.querySelector('.modal-bg')) draw(); });
}

function suggestPassword() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const v = new Uint32Array(10); crypto.getRandomValues(v);
  return [...v].map((x) => a[x % a.length]).join('');
}
