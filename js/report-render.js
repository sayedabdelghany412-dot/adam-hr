// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
// Report rendering shared by the browser (downloads / print) and the Edge Function (e-mails).
// Pure JavaScript - no DOM. PDF: jsPDF + jspdf-autotable (passed in). Excel: ExcelJS (passed in).
// The Edge Function keeps an identical copy: supabase/functions/adam-hr/report-render.js

export const COPYRIGHT = 'ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.';
const NAVY = [15, 39, 71], ORANGE = [240, 138, 36], GREY = [122, 135, 154], LIGHT = [243, 245, 248];

const STATUS = {
  present: 'Present', late: 'Late', early_leave: 'Left early', absent: 'Absent', on_leave: 'On leave', holiday: 'Holiday',
  weekend: 'Weekend', working: 'Working', missing_signout: 'Missing sign-out', not_yet: 'Not signed in yet',
  upcoming: 'Upcoming', extra_day: 'Extra day',
};
const STATUS_COLOR = {
  present: '#17855a', late: '#b46a00', early_leave: '#c96a0e', absent: '#c23934', on_leave: '#2763b8', holiday: '#7a879a',
  weekend: '#9aa5b5', working: '#17855a', missing_signout: '#c23934', not_yet: '#7a879a', upcoming: '#9aa5b5', extra_day: '#2763b8',
};
const PERM = { late_arrival: 'Late arrival', early_departure: 'Early departure', personal: 'Personal', other: 'Other' };

export const statusLabel = (s) => STATUS[s] || String(s || '').replace(/_/g, ' ');
export const fmtMins = (m) => { m = Math.round(Number(m) || 0); if (!m) return '0m'; const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h ${String(r).padStart(2, '0')}m` : `${r}m`; };
export const fmtHours = (m) => (Math.round((Number(m) || 0) / 6) / 10).toFixed(1);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (ymd) => { if (!ymd) return '-'; const d = new Date(String(ymd).slice(0, 10) + 'T12:00:00Z'); return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
const fmtShort = (ymd) => { if (!ymd) return '-'; const d = new Date(String(ymd).slice(0, 10) + 'T12:00:00Z'); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
const fmtStamp = (ts) => new Date(ts).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const pct = (v) => (v === null || v === undefined ? '-' : `${Number(v).toFixed(1)}%`);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// ==================================================================== e-mail HTML
function shell(title, subtitle, inner) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f3f5f8;font-family:'Segoe UI',Arial,sans-serif;color:#16243a">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f5f8;padding:24px 0"><tr><td align="center">
<table role="presentation" width="760" cellspacing="0" cellpadding="0" style="max-width:760px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e7ee">
<tr><td style="background:#0f2747;padding:20px 26px;color:#fff">
  <div style="font-size:20px;font-weight:700;letter-spacing:.5px">ADAM HR</div>
  <div style="font-size:15px;color:#c8d6ea;margin-top:2px">${esc(title)}</div>
  <div style="font-size:13px;color:#f3b06c;margin-top:2px">${esc(subtitle)}</div></td></tr>
<tr><td style="height:4px;background:#f08a24"></td></tr>
<tr><td style="padding:22px 26px">${inner}</td></tr>
<tr><td style="padding:16px 26px;border-top:1px solid #e2e7ee;font-size:12px;color:#7a879a;line-height:1.6">
  <b>ADAM HR</b> - Developed &amp; Owned by <b>Sayed Abdelghany</b> - All Rights Reserved.<br>
  This report was generated automatically from the central ADAM HR database (time zone Africa/Cairo).</td></tr>
</table></td></tr></table></body></html>`;
}
const kpiCell = (label, val, color) => `<td style="padding:6px"><div style="border:1px solid #e2e7ee;border-left:4px solid ${color};border-radius:8px;padding:10px 12px">
  <div style="font-size:12px;color:#7a879a">${esc(label)}</div><div style="font-size:22px;font-weight:700;color:#0b1d36">${esc(val)}</div></div></td>`;
const th = (t, align = 'left') => `<th style="text-align:${align};font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#7a879a;padding:8px 10px;border-bottom:2px solid #e2e7ee;background:#fafbfd">${esc(t)}</th>`;
const td = (t, align = 'left', extra = '') => `<td style="text-align:${align};padding:8px 10px;border-bottom:1px solid #eef1f5;font-size:13px;${extra}">${t}</td>`;
const badge = (s) => `<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:11.5px;font-weight:600;color:${STATUS_COLOR[s] || '#4a5a72'};background:${(STATUS_COLOR[s] || '#4a5a72')}1a">${esc(statusLabel(s))}</span>`;
const listBlock = (title, items) => `<h3 style="font-size:14px;margin:20px 0 6px;color:#0b1d36">${esc(title)}</h3>${items.length
  ? `<ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7">${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '<div style="font-size:13px;color:#7a879a">None</div>'}`;

export function dailyHtml(d) {
  const t = d.totals;
  const kpis = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
    ${kpiCell('Registered employees', t.employees, '#17355e')}${kpiCell('Signed in', t.signed_in, '#17855a')}${kpiCell('Signed out', t.signed_out, '#17855a')}${kpiCell('Not signed in', t.not_signed_in, '#c23934')}</tr><tr>
    ${kpiCell('Late arrivals', t.late, '#f08a24')}${kpiCell('Early departures', t.early, '#c96a0e')}${kpiCell('Not signed out', t.missing_signout, '#c23934')}${kpiCell('On leave', t.on_leave, '#2763b8')}</tr></table>`;
  const rows = d.rows.map((r) => `<tr>${td(`<b>${esc(r.full_name)}</b><div style="font-size:11.5px;color:#7a879a">${esc(r.employee_code)}</div>`)}
    ${td(esc(r.sign_in || '-'), 'center')}${td(esc(r.sign_out || '-'), 'center')}${td(r.late_minutes > 0 ? r.late_minutes : '-', 'center', r.late_minutes > 0 ? 'color:#b46a00;font-weight:600' : '')}
    ${td(r.worked_minutes ? fmtHours(r.worked_minutes) + ' h' : '-', 'center')}${td(badge(r.status))}</tr>`).join('');
  const perms = d.permissions.map((p) => `${esc(p.full_name)} - ${esc(PERM[p.type] || p.type)}, ${fmtShort(p.date)}, ${p.minutes} min (<b>${esc(p.status)}</b>) - ${esc(p.reason)}`);
  const leaves = d.leaves.map((l) => `${esc(l.full_name)} - ${esc(l.type)}, ${fmtShort(l.start)} to ${fmtShort(l.end)} (${l.days} day(s), <b>${esc(l.status)}</b>)`);
  const inner = `${d.is_working_day ? '' : `<div style="background:#e6effb;color:#1d4a8a;border-radius:8px;padding:10px 12px;font-size:13px;margin-bottom:12px">${d.holiday_name ? 'Official holiday: ' + esc(d.holiday_name) : 'This is not a scheduled working day.'}</div>`}
    ${kpis}
    <div style="font-size:13px;margin:12px 0 0;color:#4a5a72">Approved permissions today: <b>${t.approved_permissions}</b> &nbsp;|&nbsp; Pending permission requests: <b>${t.pending_permissions}</b> &nbsp;|&nbsp; Pending leave requests: <b>${t.pending_leaves}</b></div>
    <h3 style="font-size:14px;margin:20px 0 8px;color:#0b1d36">Attendance details</h3>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">
      <tr>${th('Employee name')}${th('Sign in', 'center')}${th('Sign out', 'center')}${th('Late min', 'center')}${th('Working hours', 'center')}${th('Status')}</tr>${rows}</table>
    ${listBlock('Not signed in', d.not_signed_in.map(esc))}
    ${listBlock('Not signed out', d.missing_signout.map(esc))}
    ${listBlock('Permission requests (approved today / pending)', perms)}
    ${listBlock('Leave (on leave today / pending / requested today)', leaves)}
    <p style="font-size:12px;color:#7a879a;margin-top:18px">Generated ${esc(fmtStamp(d.generated_at))}. The PDF version is attached.</p>`;
  return shell('Daily Attendance Report', fmtDate(d.date), inner);
}

export function monthlyHtml(m) {
  const rows = m.employees.map((e) => {
    const s = e.summary, ev = e.evaluation || {};
    return `<tr>${td(`<b>${esc(e.info.full_name)}</b><div style="font-size:11.5px;color:#7a879a">${esc(e.info.employee_code)}</div>`)}
      ${td(`${s.present_days}/${s.expected_days}`, 'center')}${td(pct(s.attendance_pct), 'center')}${td(s.absent_days, 'center')}
      ${td(`${s.late_count} (${s.late_minutes}m)`, 'center')}${td(fmtHours(s.worked_minutes), 'center')}
      ${td(ev.score === null || ev.score === undefined ? '-' : `<b>${ev.score}</b> ${esc(ev.level)}`)}</tr>`;
  }).join('');
  const inner = `<p style="font-size:14px;margin:0 0 12px">Monthly attendance reports for <b>${esc(m.month_name)}</b> (${fmtShort(m.from)} - ${fmtShort(m.to)}).</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">
      <tr>${th('Employee')}${th('Present', 'center')}${th('Attendance', 'center')}${th('Absent', 'center')}${th('Late', 'center')}${th('Hours', 'center')}${th('Evaluation')}</tr>${rows}</table>
    <p style="font-size:13px;color:#4a5a72;margin-top:16px">Attached: one consolidated PDF, one PDF per employee, and an Excel workbook with all records.</p>`;
  return shell('Monthly Employee Reports', m.month_name, inner);
}

// ==================================================================== PDF helpers
function pdfFrame(doc, title, subtitle) {
  const n = doc.getNumberOfPages();
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFillColor(...NAVY); doc.rect(0, 0, W, 54, 'F');
    doc.setFillColor(...ORANGE); doc.rect(0, 54, W, 3, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text('ADAM HR', 32, 26);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.text(title, 32, 42);
    doc.setFontSize(9.5); doc.setTextColor(243, 176, 108); doc.text(subtitle, W - 32, 26, { align: 'right' });
    doc.setTextColor(200, 214, 234); doc.text(`Page ${i} of ${n}`, W - 32, 42, { align: 'right' });
    doc.setDrawColor(226, 231, 238); doc.line(32, H - 30, W - 32, H - 30);
    doc.setTextColor(...GREY); doc.setFontSize(8.5);
    doc.text(COPYRIGHT, 32, H - 16);
    doc.text('Time zone: Africa/Cairo', W - 32, H - 16, { align: 'right' });
  }
}
const tableStyle = {
  styles: { font: 'helvetica', fontSize: 8.6, cellPadding: 4, lineColor: [226, 231, 238], lineWidth: 0.4, textColor: [22, 36, 58] },
  headStyles: { fillColor: [23, 53, 94], textColor: 255, fontStyle: 'bold', fontSize: 8.4 },
  alternateRowStyles: { fillColor: [250, 251, 253] },
  margin: { top: 72, bottom: 42, left: 32, right: 32 },
};
function kpiRow(doc, y, items) {
  const W = doc.internal.pageSize.getWidth(), gap = 8, w = (W - 64 - gap * (items.length - 1)) / items.length;
  items.forEach(([label, val, col], i) => {
    const x = 32 + i * (w + gap);
    doc.setDrawColor(226, 231, 238); doc.setFillColor(255, 255, 255); doc.roundedRect(x, y, w, 44, 4, 4, 'FD');
    doc.setFillColor(...hex(col)); doc.rect(x, y, 3, 44, 'F');
    doc.setTextColor(...GREY); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(label, x + 10, y + 15);
    doc.setTextColor(11, 29, 54); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(String(val), x + 10, y + 35);
  });
  return y + 54;
}
const statusCell = (data) => {
  if (data.section === 'body' && data.column.dataKey === 'status' && data.cell.raw) {
    const key = Object.keys(STATUS).find((k) => STATUS[k] === data.cell.raw);
    if (key) data.cell.styles.textColor = hex(STATUS_COLOR[key]);
    data.cell.styles.fontStyle = 'bold';
  }
};

// ==================================================================== DAILY PDF
export function dailyPdf({ jsPDF, autoTable }, d) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  const t = d.totals;
  let y = 80;
  doc.setTextColor(11, 29, 54); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text(`Daily Attendance Report - ${fmtDate(d.date)}`, 32, y); y += 10;
  if (!d.is_working_day) { doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(39, 99, 184); doc.text(d.holiday_name ? `Official holiday: ${d.holiday_name}` : 'Not a scheduled working day', 32, y + 8); y += 10; }
  y = kpiRow(doc, y + 8, [['Employees', t.employees, '#17355e'], ['Signed in', t.signed_in, '#17855a'], ['Signed out', t.signed_out, '#17855a'], ['Not signed in', t.not_signed_in, '#c23934']]);
  y = kpiRow(doc, y, [['Late arrivals', t.late, '#f08a24'], ['Early departures', t.early, '#c96a0e'], ['Not signed out', t.missing_signout, '#c23934'], ['On leave', t.on_leave, '#2763b8']]);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(74, 90, 114);
  doc.text(`Approved permissions today: ${t.approved_permissions}    Pending permission requests: ${t.pending_permissions}    Pending leave requests: ${t.pending_leaves}`, 32, y + 4);
  doc.text(`Overtime today: ${t.overtime || 0} employee(s), ${fmtHours(t.overtime_minutes || 0)} h in total`, 32, y + 16);
  autoTable(doc, { ...tableStyle, startY: y + 26,
    columns: [{ header: 'Employee Name', dataKey: 'name' }, { header: 'ID', dataKey: 'code' }, { header: 'Sign In', dataKey: 'in' }, { header: 'Sign Out', dataKey: 'out' },
      { header: 'Late Minutes', dataKey: 'late' }, { header: 'Working Hours', dataKey: 'hours' }, { header: 'Overtime', dataKey: 'ot' }, { header: 'Status', dataKey: 'status' }],
    body: d.rows.map((r) => ({ name: r.full_name, code: r.employee_code, in: r.sign_in || '-', out: r.sign_out || '-', late: r.late_minutes > 0 ? r.late_minutes : '-',
      hours: r.worked_minutes ? fmtHours(r.worked_minutes) : '-', ot: r.overtime_minutes > 0 ? fmtHours(r.overtime_minutes) : '-', status: statusLabel(r.status) })),
    columnStyles: { in: { halign: 'center' }, out: { halign: 'center' }, late: { halign: 'center' }, hours: { halign: 'center' }, ot: { halign: 'center' } },
    didParseCell: statusCell });
  const lists = [['Not signed in', d.not_signed_in], ['Not signed out', d.missing_signout],
    ['Permission requests (approved today / pending)', d.permissions.map((p) => `${p.full_name} - ${PERM[p.type] || p.type}, ${fmtShort(p.date)}, ${p.minutes} min (${p.status}) - ${p.reason}`)],
    ['Leave (on leave today / pending / requested today)', d.leaves.map((l) => `${l.full_name} - ${l.type}, ${fmtShort(l.start)} to ${fmtShort(l.end)} (${l.days} day(s), ${l.status})`)]];
  autoTable(doc, { ...tableStyle, startY: doc.lastAutoTable.finalY + 16, head: [['Details', '']],
    body: lists.map(([k, v]) => [k, v.length ? v.join('\n') : 'None']), columnStyles: { 0: { cellWidth: 150, fontStyle: 'bold' } } });
  doc.setFontSize(8); doc.setTextColor(...GREY);
  doc.text(`Generated ${fmtStamp(d.generated_at)}`, 32, doc.lastAutoTable.finalY + 14);
  pdfFrame(doc, 'Daily Attendance Report', fmtShort(d.date));
  return doc;
}

// ==================================================================== MONTHLY PDF (individual + consolidated)
function employeeSection(doc, autoTable, m, e, startY) {
  const s = e.summary, ev = e.evaluation || {}, info = e.info;
  let y = startY;
  doc.setTextColor(11, 29, 54); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text(info.full_name, 32, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GREY);
  const W = doc.internal.pageSize.getWidth();
  doc.text([`${info.employee_code}${info.department ? '  |  ' + info.department : ''}${info.job_title ? '  |  ' + info.job_title : ''}`,
    ...doc.splitTextToSize(`Joined ${fmtShort(info.joining_date)}  |  Schedule: ${info.schedule || '-'}`, W - 220),
    `Period: ${fmtShort(m.from)} - ${fmtShort(m.to)}`], 32, y + 14);
  // score badge
  doc.setFillColor(...LIGHT); doc.roundedRect(W - 172, y - 14, 140, 44, 6, 6, 'F');
  doc.setTextColor(11, 29, 54); doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
  doc.text(ev.score === null || ev.score === undefined ? '-' : String(ev.score), W - 160, y + 12);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text(ev.level || 'Not rated', W - 112, y + 4);
  doc.setTextColor(...GREY); doc.text('Overall evaluation /100', W - 112, y + 16);
  y += 52;
  y = kpiRow(doc, y, [['Attendance', pct(s.attendance_pct), '#17355e'], ['Present / expected', `${s.present_days} / ${s.expected_days}`, '#17855a'],
    ['Absence days', s.absent_days, '#c23934'], ['Late arrivals', `${s.late_count} (${s.late_minutes}m)`, '#f08a24']]);
  const body = [
    ['Total working days (scheduled)', s.working_days, 'Annual leave days', s.annual_leave_days],
    ['Actual attendance days', s.present_days, 'Sick leave days', s.sick_leave_days],
    ['Absence days', s.absent_days, 'Casual leave days', s.casual_leave_days],
    ['Total late arrivals', s.late_count, 'Unpaid / other leave days', `${s.unpaid_leave_days} / ${s.other_leave_days}`],
    ['Total late minutes (unexcused)', s.late_minutes, 'Early departures', `${s.early_count} (${s.early_minutes} min)`],
    ['Total working hours', fmtHours(s.worked_minutes), 'Missing sign-outs', s.missing_signouts],
    ['Overtime hours', fmtHours(s.overtime_minutes || 0), 'Overtime days', s.overtime_days || 0],
    ['Average daily working hours', fmtHours(s.avg_daily_minutes), 'Approved permissions', `${s.approved_permissions} (${s.approved_permission_minutes} min)`],
    ['Attendance percentage', pct(s.attendance_pct), 'Punctuality score', ev.punctuality === null || ev.punctuality === undefined ? '-' : `${ev.punctuality} / ${(ev.weights || {}).punctuality ?? 40}`],
  ];
  autoTable(doc, { ...tableStyle, startY: y, body, theme: 'grid',
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 150 }, 1: { halign: 'center', cellWidth: 80 }, 2: { fontStyle: 'bold', cellWidth: 150 }, 3: { halign: 'center' } } });
  y = doc.lastAutoTable.finalY + 14;
  // chart
  if (y > doc.internal.pageSize.getHeight() - 230) { doc.addPage(); y = 80; }
  y = monthChart(doc, e.daily, y);
  // evaluation explanation
  autoTable(doc, { ...tableStyle, startY: y + 6, head: [['Evaluation - how the score was calculated']],
    body: (ev.explanation || ['No score: no working days were expected in this period.']).map((x) => [x]) });
  autoTable(doc, { ...tableStyle, startY: doc.lastAutoTable.finalY + 10, head: [['Notes and approved exceptions']],
    body: (e.notes.length ? e.notes : ['None']).map((x) => [x]) });
  // daily sheet
  autoTable(doc, { ...tableStyle, startY: doc.lastAutoTable.finalY + 10,
    columns: [{ header: 'Date', dataKey: 'date' }, { header: 'Day', dataKey: 'day' }, { header: 'Sign In', dataKey: 'in' }, { header: 'Sign Out', dataKey: 'out' },
      { header: 'Hours', dataKey: 'hours' }, { header: 'Late', dataKey: 'late' }, { header: 'OT', dataKey: 'ot' }, { header: 'Status', dataKey: 'status' }, { header: 'Notes', dataKey: 'notes' }],
    body: e.daily.map((d) => ({ date: fmtShort(d.date), day: d.day, in: d.sign_in || '-', out: d.sign_out || '-', hours: d.worked_minutes ? fmtHours(d.worked_minutes) : '-',
      late: d.late_minutes > 0 ? d.late_minutes : '-', ot: d.overtime_minutes > 0 ? fmtHours(d.overtime_minutes) : '-', status: statusLabel(d.status), notes: d.notes || '' })),
    columnStyles: { notes: { cellWidth: 140, fontSize: 7.4 }, in: { halign: 'center' }, out: { halign: 'center' }, hours: { halign: 'center' }, late: { halign: 'center' }, ot: { halign: 'center' } },
    didParseCell: statusCell });
}

function monthChart(doc, daily, y) {
  const W = doc.internal.pageSize.getWidth(), x0 = 58, w = W - 32 - x0, h = 120, top = y + 18;
  doc.setTextColor(11, 29, 54); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.text('Monthly attendance chart (working hours per day)', 32, y + 6);
  const maxH = Math.max(10, ...daily.map((d) => Math.ceil((d.worked_minutes || 0) / 60)));
  doc.setDrawColor(226, 231, 238); doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc.setTextColor(...GREY);
  for (let v = 0; v <= maxH; v += 2) { const yy = top + h - (v / maxH) * h; doc.line(x0, yy, x0 + w, yy); doc.text(`${v}h`, x0 - 6, yy + 2, { align: 'right' }); }
  const n = Math.max(daily.length, 1), slot = w / n, bw = Math.max(2, slot * 0.66);
  daily.forEach((d, i) => {
    const x = x0 + i * slot + (slot - bw) / 2;
    const hh = (d.worked_minutes || 0) / 60;
    const col = hex(STATUS_COLOR[d.status] || '#9aa5b5');
    doc.setFillColor(...col);
    if (hh > 0) doc.rect(x, top + h - (hh / maxH) * h, bw, (hh / maxH) * h, 'F');
    else if (['absent', 'on_leave', 'holiday', 'missing_signout'].includes(d.status)) doc.rect(x, top + h - 4, bw, 4, 'F');
    if (n <= 31) { doc.setTextColor(...GREY); doc.text(String(Number(String(d.date).slice(8, 10))), x + bw / 2, top + h + 9, { align: 'center' }); }
  });
  const legend = [['present', 'Present'], ['late', 'Late'], ['early_leave', 'Left early'], ['absent', 'Absent'], ['on_leave', 'Leave'], ['missing_signout', 'Missing sign-out'], ['holiday', 'Holiday']];
  let lx = x0;
  legend.forEach(([k, l]) => { doc.setFillColor(...hex(STATUS_COLOR[k])); doc.rect(lx, top + h + 16, 7, 7, 'F'); doc.setTextColor(74, 90, 114); doc.text(l, lx + 10, top + h + 22); lx += 12 + doc.getTextWidth(l) + 10; });
  return top + h + 32;
}

export function employeeMonthlyPdf({ jsPDF, autoTable }, m, e) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  employeeSection(doc, autoTable, m, e, 86);
  pdfFrame(doc, `Monthly Employee Report - ${e.info.full_name}`, m.month_name);
  return doc;
}

export function consolidatedMonthlyPdf({ jsPDF, autoTable }, m) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  doc.setTextColor(11, 29, 54); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text(`Monthly Attendance Report - ${m.month_name}`, 32, 86);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GREY);
  doc.text(`Period ${fmtShort(m.from)} - ${fmtShort(m.to)}${m.complete ? '' : ' (month in progress)'}  |  ${m.employees.length} employee(s)  |  Generated ${fmtStamp(m.generated_at)}`, 32, 100);
  autoTable(doc, { ...tableStyle, startY: 112,
    head: [['Employee', 'ID', 'Present', 'Absent', 'Leave', 'Late (min)', 'Early', 'Hours', 'Overtime', 'Attendance', 'Score', 'Evaluation']],
    body: m.employees.map((e) => { const s = e.summary, ev = e.evaluation || {}; return [e.info.full_name, e.info.employee_code, `${s.present_days}/${s.expected_days}`, s.absent_days, s.leave_days,
      `${s.late_count} (${s.late_minutes})`, s.early_count, fmtHours(s.worked_minutes), fmtHours(s.overtime_minutes || 0), pct(s.attendance_pct), ev.score ?? '-', ev.level || 'Not rated']; }),
    columnStyles: { 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'center' }, 7: { halign: 'center' }, 8: { halign: 'center' }, 9: { halign: 'center' }, 10: { halign: 'center', fontStyle: 'bold' } } });
  m.employees.forEach((e) => { doc.addPage(); employeeSection(doc, autoTable, m, e, 86); });
  pdfFrame(doc, 'Monthly Attendance Report (consolidated)', m.month_name);
  return doc;
}

// ==================================================================== GENERIC TABLE PDF (attendance sheets, comparisons)
export function tablePdf({ jsPDF, autoTable }, { title, subtitle, columns, rows, landscape = false, summary = [] }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: landscape ? 'landscape' : 'portrait' });
  doc.setTextColor(11, 29, 54); doc.setFont('helvetica', 'bold'); doc.setFontSize(13.5); doc.text(title, 32, 84);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GREY); doc.text(subtitle || '', 32, 98);
  let y = 108;
  if (summary.length) { y = kpiRow(doc, y, summary.slice(0, 6).map(([l, v]) => [l, v, '#17355e'])); }
  autoTable(doc, { ...tableStyle, startY: y,
    columns: columns.map((c, i) => ({ header: c.label, dataKey: 'c' + i })),
    body: rows.map((r) => Object.fromEntries(columns.map((c, i) => ['c' + i, c.text(r)]))),
    didParseCell: (data) => {
      const ci = Number(String(data.column.dataKey).slice(1));
      if (data.section === 'body' && columns[ci] && columns[ci].status) {
        const key = Object.keys(STATUS).find((k) => STATUS[k] === data.cell.raw);
        if (key) { data.cell.styles.textColor = hex(STATUS_COLOR[key]); data.cell.styles.fontStyle = 'bold'; }
      }
    } });
  pdfFrame(doc, title, subtitle || '');
  return doc;
}

// ==================================================================== EXCEL
function styleSheet(ws, widths) {
  ws.columns.forEach((c, i) => { c.width = widths[i] || 14; });
}
function sheetHeader(ws, title, sub, ncols) {
  ws.mergeCells(1, 1, 1, ncols); ws.mergeCells(2, 1, 2, ncols);
  ws.getCell(1, 1).value = `ADAM HR - ${title}`;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  ws.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2747' } };
  ws.getRow(1).height = 24;
  ws.getCell(2, 1).value = sub;
  ws.getCell(2, 1).font = { italic: true, color: { argb: 'FF7A879A' } };
}
function addTable(ws, startRow, headers, rows) {
  const hr = ws.getRow(startRow);
  headers.forEach((h, i) => { const c = hr.getCell(i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17355E' } }; c.alignment = { vertical: 'middle', wrapText: true }; });
  hr.height = 22;
  rows.forEach((r, ri) => { const row = ws.getRow(startRow + 1 + ri); r.forEach((v, i) => { row.getCell(i + 1).value = v; });
    if (ri % 2) row.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFBFD' } }; }); });
  ws.views = [{ state: 'frozen', ySplit: startRow }];
  ws.autoFilter = { from: { row: startRow, column: 1 }, to: { row: startRow + rows.length, column: headers.length } };
  return startRow + rows.length + 2;
}
function footer(ws, row) { ws.getCell(row, 1).value = COPYRIGHT; ws.getCell(row, 1).font = { size: 9, color: { argb: 'FF7A879A' } }; }

export function monthlyExcel(ExcelJS, m) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ADAM HR - Sayed Abdelghany'; wb.company = 'ADAM HR'; wb.created = new Date();
  const sub = `${m.month_name} (${m.from} to ${m.to}) - generated ${fmtStamp(m.generated_at)} - Africa/Cairo`;
  const sumHead = ['Employee', 'ID', 'Department', 'Working days', 'Expected days', 'Present days', 'Absence days', 'Annual leave', 'Sick leave', 'Casual leave',
    'Unpaid leave', 'Other leave', 'Late arrivals', 'Late minutes', 'Early departures', 'Early minutes', 'Missing sign-outs', 'Working hours', 'Avg daily hours',
    'Overtime days', 'Overtime hours', 'Attendance %', 'Punctuality score', 'Overall score', 'Evaluation'];
  const ws = wb.addWorksheet('Summary');
  sheetHeader(ws, 'Monthly Summary', sub, sumHead.length);
  const end = addTable(ws, 4, sumHead, m.employees.map((e) => { const s = e.summary, ev = e.evaluation || {}; return [e.info.full_name, e.info.employee_code, e.info.department || '',
    s.working_days, s.expected_days, s.present_days, s.absent_days, s.annual_leave_days, s.sick_leave_days, s.casual_leave_days, s.unpaid_leave_days, s.other_leave_days,
    s.late_count, s.late_minutes, s.early_count, s.early_minutes, s.missing_signouts, Number(fmtHours(s.worked_minutes)), Number(fmtHours(s.avg_daily_minutes)),
    s.overtime_days || 0, Number(fmtHours(s.overtime_minutes || 0)), s.attendance_pct === null ? null : Number(s.attendance_pct), ev.punctuality ?? null, ev.score ?? null, ev.level || 'Not rated']; }));
  styleSheet(ws, [24, 10, 16]); footer(ws, end);
  const ws2 = wb.addWorksheet('Daily records');
  const dHead = ['Employee', 'ID', 'Date', 'Day', 'Sign in', 'Sign out', 'Working hours', 'Late minutes', 'Early minutes', 'Overtime minutes', 'Status', 'Notes'];
  sheetHeader(ws2, 'Daily Attendance Records', sub, dHead.length);
  const rows = [];
  m.employees.forEach((e) => e.daily.forEach((d) => rows.push([e.info.full_name, e.info.employee_code, d.date, d.day, d.sign_in || '', d.sign_out || '',
    d.worked_minutes ? Number(fmtHours(d.worked_minutes)) : 0, d.late_minutes || 0, d.early_minutes || 0, d.overtime_minutes || 0, statusLabel(d.status), d.notes || ''])));
  const end2 = addTable(ws2, 4, dHead, rows);
  styleSheet(ws2, [24, 10, 12, 8, 9, 9, 13, 12, 12, 14, 16, 60]); footer(ws2, end2);
  const ws3 = wb.addWorksheet('Exceptions');
  sheetHeader(ws3, 'Notes and Approved Exceptions', sub, 2);
  const ex = []; m.employees.forEach((e) => e.notes.forEach((n) => ex.push([e.info.full_name, n])));
  const end3 = addTable(ws3, 4, ['Employee', 'Note'], ex);
  styleSheet(ws3, [24, 100]); footer(ws3, end3);
  return wb;
}

export function tableExcel(ExcelJS, { title, subtitle, columns, rows }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ADAM HR - Sayed Abdelghany';
  // Excel allows 31 characters in a sheet name: keep the part before " - " (the full title is in row 1)
  const sheet = title.replace(/[\\/?*[\]:]/g, '-');
  const ws = wb.addWorksheet((sheet.length > 31 ? sheet.split(' - ')[0] : sheet).slice(0, 31));
  sheetHeader(ws, title, subtitle || '', columns.length);
  const end = addTable(ws, 4, columns.map((c) => c.label), rows.map((r) => columns.map((c) => (c.value ? c.value(r) : c.text(r)))));
  styleSheet(ws, columns.map((c) => c.width || 15)); footer(ws, end);
  return wb;
}
