// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc, dateTime, pill, todayCairo, addDays, monthStart } from '../util.js';
import { ICON, ok, busy, table, formData, fail } from '../ui.js';

export async function render(ctx) {
  const { root, api } = ctx;
  const [cfgRow, log, recipient] = await Promise.all([
    api.select('settings', { eq: { key: 'email_reports' }, order: 'key', pk: 'key' }),
    api.select('email_log', { order: 'id', ascending: false, limit: 60 }),
    api.rpc('report_recipient', {}),
  ]);
  const c = cfgRow[0].value;
  let status = null;
  try { status = await api.fn({ action: 'status' }); } catch (e) { status = { error: e.message }; }
  const today = todayCairo();
  const lastMonth = addDays(monthStart(today), -1).slice(0, 7);
  root.innerHTML = `<div class="page-head"><div><h1>Email Settings</h1><p>Automatic daily and monthly reports, sent as HTML e-mail with PDF (and Excel) attachments.</p></div></div>
    ${status && status.configured ? `<div class="notice ok">E-mail service connected (${esc(status.provider)}), sending from <b>${esc(status.from)}</b>. Scheduler: ${status.scheduler ? 'active' : '<b>not active - run sql/07_scheduler.sql</b>'}.</div>`
      : `<div class="notice warn"><b>E-mail sending is not set up yet.</b> ${esc(status && status.error ? status.error : 'The e-mail service key is missing.')}
         Follow docs/EMAIL_SETUP.md: create a free Resend account, then add RESEND_API_KEY as a Supabase Edge Function secret. Nothing is sent until then; the reports can still be previewed and downloaded under Reports.</div>`}
    <div class="row-2e">
      <section class="card"><div class="card-h"><h3>Report schedule</h3></div><form class="card-b" style="display:grid;gap:14px" data-form>
        <label class="field">Recipient <span class="hint">(empty = the owner e-mail)</span><input name="recipient" type="email" value="${esc(c.recipient || '')}" placeholder="${esc(recipient || '')}"></label>
        <div class="grid-2"><label class="check"><input type="checkbox" name="daily_enabled" ${c.daily_enabled ? 'checked' : ''}> Daily report</label>
          <label class="field">Send at (Cairo time)<input type="time" name="daily_time" value="${esc(c.daily_time)}"></label></div>
        <label class="check"><input type="checkbox" name="skip_non_working_days" ${c.skip_non_working_days ? 'checked' : ''}> Skip the daily report on weekends and holidays</label>
        <div class="grid-2"><label class="check"><input type="checkbox" name="monthly_enabled" ${c.monthly_enabled ? 'checked' : ''}> Monthly reports (on the 1st, for the previous month)</label>
          <label class="field">Send at (Cairo time)<input type="time" name="monthly_time" value="${esc(c.monthly_time)}"></label></div>
        <div><button class="btn primary" type="submit">Save schedule</button></div></form></section>
      <section class="card"><div class="card-h"><h3>Send now</h3></div><div class="card-b" style="display:grid;gap:14px">
        <div class="btn-row"><button class="btn" data-test>${ICON.mail} Send test e-mail</button></div>
        <div class="filters"><label class="field">Daily report date<input type="date" data-dd value="${today}" max="${today}"></label><button class="btn" data-daily>${ICON.mail} Send daily report</button></div>
        <div class="filters"><label class="field">Monthly reports<input type="month" data-mm value="${lastMonth}" max="${today.slice(0, 7)}"></label><button class="btn" data-monthly>${ICON.mail} Send monthly reports</button></div>
        <p class="muted small" style="margin:0">Recipient: <b>${esc(recipient || 'not set')}</b>. Every send is recorded below with its result.</p></div></section>
    </div>
    <section class="card"><div class="card-h"><h3>Delivery log</h3><button class="btn sm" data-reload>${ICON.refresh} Refresh</button></div><div class="card-b flush">${table([
      { label: 'Time', html: (l) => dateTime(l.updated_at || l.created_at) }, { label: 'Report', html: (l) => `<b>${esc(l.kind)}</b> <span class="sub">${esc(l.period || '')}</span>` },
      { label: 'Trigger', key: 'trigger' }, { label: 'Recipient', key: 'recipient' }, { label: 'Status', html: (l) => pill(l.status) + (l.attempts > 1 ? ` <span class="sub">${l.attempts} attempts</span>` : '') },
      { label: 'Attachments', html: (l) => `<span class="sub">${esc((l.attachments || []).join(', '))}</span>` }, { label: 'Error', html: (l) => `<span class="sub" style="color:var(--bad)">${esc(l.error || '')}</span>` },
    ], log, { empty: 'Nothing sent yet.' })}</div></section>`;
  const form = root.querySelector('[data-form]');
  form.onsubmit = (e) => { e.preventDefault(); busy(form.querySelector('[type=submit]'), async () => {
    const f = formData(form);
    await api.rpc('save_setting', { p_key: 'email_reports', p_value: { ...c, ...f, recipient: f.recipient || null } });
    ok('Report schedule saved.'); render(ctx);
  }); };
  const send = (btn, body, msg) => busy(btn, async () => { const r = await api.fn(body); ok(r && r.message ? r.message : msg); render(ctx); }).catch(fail);
  root.querySelector('[data-test]').onclick = (e) => send(e.currentTarget, { action: 'test_email' }, 'Test e-mail sent.');
  root.querySelector('[data-daily]').onclick = (e) => send(e.currentTarget, { action: 'send_daily', date: root.querySelector('[data-dd]').value }, 'Daily report sent.');
  root.querySelector('[data-monthly]').onclick = (e) => { const [y, m] = root.querySelector('[data-mm]').value.split('-').map(Number); send(e.currentTarget, { action: 'send_monthly', year: y, month: m }, 'Monthly reports sent.'); };
  root.querySelector('[data-reload]').onclick = () => render(ctx);
}
