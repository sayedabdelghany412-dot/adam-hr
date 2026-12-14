// ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.
export const TZ = 'Africa/Cairo';
export const COPYRIGHT = 'ADAM HR - Developed & Owned by Sayed Abdelghany. All Rights Reserved.';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const fmt = (opts) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts });
const fTime = fmt({ hour: '2-digit', minute: '2-digit', hour12: true });
const fTimeS = fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
const fDate = fmt({ day: '2-digit', month: 'short', year: 'numeric' });
const fDateLong = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fDT = fmt({ day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
const fYMD = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });

export const time = (ts) => (ts ? fTime.format(new Date(ts)) : '-');
export const timeS = (ts) => fTimeS.format(ts ? new Date(ts) : new Date());
export const dateTime = (ts) => (ts ? fDT.format(new Date(ts)) : '-');
// date-only values (YYYY-MM-DD) are shown without any time-zone shift
export const date = (d) => (d ? fDate.format(new Date(String(d).slice(0, 10) + 'T12:00:00Z')) : '-');
export const dateLong = (d) => fDateLong.format(d ? new Date(String(d).slice(0, 10) + 'T12:00:00Z') : new Date());
export const todayCairo = () => { const p = fYMD.formatToParts(new Date()); const g = (t) => p.find((x) => x.type === t).value; return `${g('year')}-${g('month')}-${g('day')}`; };
export const addDays = (ymd, n) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const monthStart = (ymd) => ymd.slice(0, 8) + '01';
export const monthEnd = (ymd) => { const d = new Date(ymd.slice(0, 8) + '01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
export const weekStart = (ymd) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); }; // Sunday

export const mins = (m) => { m = Math.round(Number(m) || 0); if (!m) return '0m'; const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h ${String(r).padStart(2, '0')}m` : `${r}m`; };
export const hours = (m) => (Math.round((Number(m) || 0) / 6) / 10).toFixed(1);
export const pct = (v) => (v === null || v === undefined || v === '' ? '-' : `${Number(v).toFixed(1)}%`);
export const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
export const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); }));

export const STATUS = {
  present: ['Present', 'ok'], late: ['Late', 'warn'], early_leave: ['Left early', 'orange'], absent: ['Absent', 'bad'],
  on_leave: ['On leave', 'info'], holiday: ['Holiday', 'grey'], weekend: ['Weekend', 'grey'], working: ['Working', 'ok'],
  missing_signout: ['Missing sign-out', 'bad'], not_yet: ['Not signed in yet', 'grey'], upcoming: ['Upcoming', 'grey'],
  extra_day: ['Extra day', 'info'], pending: ['Pending', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'],
  cancelled: ['Cancelled', 'grey'], active: ['Active', 'ok'], inactive: ['Inactive', 'grey'], disabled: ['Disabled', 'grey'],
  revoked: ['Revoked', 'bad'], sent: ['Sent', 'ok'], failed: ['Failed', 'bad'], queued: ['Queued', 'warn'], sending: ['Sending', 'warn'],
};
export const statusLabel = (s) => (STATUS[s] ? STATUS[s][0] : titleCase(s));
export const pill = (s, label) => { const [l, c] = STATUS[s] || [titleCase(s), 'grey']; return `<span class="pill ${c}">${esc(label || l)}</span>`; };
export const PERM_TYPES = { late_arrival: 'Late Arrival', early_departure: 'Early Departure', personal: 'Personal Permission', other: 'Other' };
export const LEVEL_COLOR = { Excellent: '#17855a', 'Very Good': '#2763b8', Good: '#24497a', 'Needs Improvement': '#c96a0e', Poor: '#c23934', 'Not rated': '#9aa5b5' };
export const scoreBadge = (score, level) => (score === null || score === undefined
  ? '<span class="pill grey">Not rated</span>'
  : `<span class="score" style="--p:${Number(score)};--c:${LEVEL_COLOR[level] || '#24497a'}" title="${esc(level)}"><span>${Math.round(score)}</span></span>`);

export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
const fStamp = fmt({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// file names use Cairo time, e.g. 20261214_1527
export const fileStamp = () => { const p = fStamp.formatToParts(new Date()); const g = (t) => p.find((x) => x.type === t).value; return `${g('year')}${g('month')}${g('day')}_${g('hour')}${g('minute')}`; };
