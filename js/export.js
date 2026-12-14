// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
// Browser exports: PDF (jsPDF), Excel (ExcelJS), Print. Layouts come from report-render.js.
import * as R from './report-render.js';
import { esc, download, fileStamp } from './util.js';
import { isTest } from './api.js';

function libs() {
  if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library is still loading - try again in a moment.');
  return { jsPDF: window.jspdf.jsPDF, autoTable: (doc, o) => doc.autoTable(o) };
}
function excel() {
  if (!window.ExcelJS) throw new Error('The Excel library is still loading - try again in a moment.');
  return window.ExcelJS;
}

// test mode only: keep a copy of every generated file so automated checks can open it
async function testCopy(blob, name) {
  if (!isTest()) return;
  try { await fetch('/__test/export?name=' + encodeURIComponent(name), { method: 'POST', body: blob }); } catch { /* ignore */ }
}
// test mode only: automated runs set sessionStorage.adamhr_no_download = '1' to skip the browser's save dialog
const skipDownload = () => isTest() && sessionStorage.getItem('adamhr_no_download') === '1';

export async function savePdf(doc, base) {
  const name = `${base}_${fileStamp()}.pdf`;
  const blob = doc.output('blob');
  await testCopy(blob, name);
  if (!skipDownload()) download(blob, name);
  return name;
}
export async function saveExcel(wb, base) {
  const name = `${base}_${fileStamp()}.xlsx`;
  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  await testCopy(blob, name);
  if (!skipDownload()) download(blob, name);
  return name;
}

// spec: {title, subtitle, columns:[{label, text(r), value?(r), status?, width?}], rows, landscape, summary:[[label,value]]}
export const tablePdf = (spec, base) => savePdf(R.tablePdf(libs(), spec), base);
export const tableExcel = (spec, base) => saveExcel(R.tableExcel(excel(), spec), base);
export const dailyPdf = (data) => savePdf(R.dailyPdf(libs(), data), `ADAM-HR_daily_${data.date}`);
export const monthlyPdf = (data) => savePdf(R.consolidatedMonthlyPdf(libs(), data), `ADAM-HR_monthly_${data.period}_all`);
export const employeePdf = (data, e) => savePdf(R.employeeMonthlyPdf(libs(), data, e), `ADAM-HR_monthly_${data.period}_${e.info.employee_code}`);
export const monthlyExcel = (data) => saveExcel(R.monthlyExcel(excel(), data), `ADAM-HR_monthly_${data.period}`);
export const dailyHtml = R.dailyHtml;
export const monthlyHtml = R.monthlyHtml;

export function printTable({ title, subtitle, columns, rows, summary = [] }) {
  const w = window.open('', '_blank', 'width=1100,height=800');
  if (!w) throw new Error('Allow pop-ups for this site to print.');
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)} - ADAM HR</title><style>
    body{font:12px "Segoe UI",Arial,sans-serif;color:#16243a;margin:24px}
    .h{background:#0f2747;color:#fff;padding:14px 18px;border-bottom:3px solid #f08a24;display:flex;justify-content:space-between;align-items:flex-end}
    .h b{font-size:17px;letter-spacing:.5px} .h span{color:#c8d6ea}
    h1{font-size:16px;margin:16px 0 2px} .sub{color:#7a879a;margin-bottom:12px}
    .k{display:flex;gap:8px;margin:10px 0 14px;flex-wrap:wrap} .k div{border:1px solid #e2e7ee;border-left:3px solid #17355e;border-radius:6px;padding:6px 10px}
    .k small{display:block;color:#7a879a} .k b{font-size:15px}
    table{width:100%;border-collapse:collapse} th{background:#17355e;color:#fff;text-align:left;padding:6px 8px;font-size:11px}
    td{padding:5px 8px;border-bottom:1px solid #e2e7ee} tr:nth-child(even) td{background:#fafbfd}
    .f{margin-top:18px;color:#7a879a;font-size:11px;border-top:1px solid #e2e7ee;padding-top:8px}
    @page{size:A4 ${columns.length > 7 ? 'landscape' : 'portrait'};margin:12mm}</style></head><body>
    <div class="h"><b>ADAM HR</b><span>${esc(subtitle || '')}</span></div>
    <h1>${esc(title)}</h1><div class="sub">${esc(subtitle || '')}</div>
    ${summary.length ? `<div class="k">${summary.map(([l, v]) => `<div><small>${esc(l)}</small><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
    <table><thead><tr>${columns.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${columns.map((c) => `<td>${esc(c.text(r))}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div class="f">${esc(R.COPYRIGHT)} Printed ${new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} (Africa/Cairo).</div>
    <script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script></body></html>`);
  w.document.close();
}
