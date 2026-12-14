// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
import { esc } from '../util.js';

export async function render(ctx) {
  const info = await ctx.api.rpc('app_info');
  const wrap = ctx.session.profile.role === 'admin' ? '' : '<div class="hello"><h1>About ADAM HR</h1></div>';
  ctx.root.innerHTML = `${wrap}<section class="card"><div class="card-b" style="display:grid;gap:18px;max-width:720px">
    <div style="display:flex;gap:16px;align-items:center"><div class="brand-mark lg">A</div>
      <div><h1>ADAM HR</h1><div class="muted">Professional HR Management, Attendance &amp; Employee Self-Service System</div></div></div>
    <div class="notice"><b>ADAM HR</b><br>Developed &amp; Owned by <b>Sayed Abdelghany</b><br>All Rights Reserved.</div>
    <table class="tbl"><tbody>
      <tr><td class="muted">Product</td><td><b>${esc(info.product)}</b></td></tr>
      <tr><td class="muted">Version</td><td>${esc(info.version)}</td></tr>
      <tr><td class="muted">Owner &amp; developer</td><td>${esc(info.owner)}</td></tr>
      <tr><td class="muted">Time zone</td><td>${esc(info.timezone)}</td></tr>
      <tr><td class="muted">Architecture</td><td>Central PostgreSQL database (Supabase) with row-level security, real-time sync, server-side attendance rules and an immutable audit trail. Web application for desktop, tablet and mobile.</td></tr>
      <tr><td class="muted">Signed in as</td><td>${esc(ctx.session.profile.email)} (${esc(ctx.session.profile.role)})</td></tr>
    </tbody></table>
    <p class="copyright">${esc(info.copyright)} Unauthorized copying, redistribution or modification of this software is prohibited.</p>
  </div></section>`;
}
