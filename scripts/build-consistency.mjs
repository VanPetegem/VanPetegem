#!/usr/bin/env node
// Builds assets/consistency-*.svg: one dot per day, sized by contributions,
// with the longest streak in full ink. Refreshed daily by the workflow.
// The longest streak leads because it cannot collapse after one missed day.
//
// Self-hosted on purpose. Third party streak cards are rate limited and their
// images are frequently dropped by GitHub's camo proxy. The source is the
// public contributions calendar, which needs no token and already reflects the
// "include private contributions on my profile" setting.

import { measure, save, svg, text } from './svg.mjs';

const USER = process.env.GH_USER ?? process.env.GITHUB_REPOSITORY_OWNER ?? 'VanPetegem';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseCalendar(html, into) {
  const dateById = new Map();
  for (const m of html.matchAll(
    /data-date="(\d{4}-\d{2}-\d{2})"[^>]*id="(contribution-day-component-[\d-]+)"/g
  )) {
    dateById.set(m[2], m[1]);
  }
  let seen = 0;
  for (const m of html.matchAll(
    /for="(contribution-day-component-[\d-]+)"[^>]*>([^<]*)<\/tool-tip>/g
  )) {
    const date = dateById.get(m[1]);
    if (!date) continue;
    const n = /^(\d+)\s+contribution/.exec(m[2].trim());
    into.set(date, n ? Number(n[1]) : 0);
    seen++;
  }
  return seen;
}

async function fetchYear(user, year) {
  const url = `https://github.com/users/${user}/contributions?from=${year}-01-01&to=${year}-12-31`;
  const res = await fetch(url, { headers: { 'user-agent': 'vanpetegem-profile-consistency' } });
  if (!res.ok) throw new Error(`contributions fetch failed for ${year}: HTTP ${res.status}`);
  return res.text();
}

async function fetchAllDays(user) {
  const headers = { 'user-agent': 'vanpetegem-profile-consistency', accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) {
    headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetch(`https://api.github.com/users/${user}`, {
    headers,
  });
  if (!res.ok) throw new Error(`user fetch failed: HTTP ${res.status}`);
  const createdYear = new Date((await res.json()).created_at).getUTCFullYear();

  const today = new Date();
  const counts = new Map();
  for (let y = createdYear; y <= today.getUTCFullYear(); y++) {
    const seen = parseCalendar(await fetchYear(user, y), counts);
    if (seen === 0) throw new Error(`parsed zero days for ${y}; page markup changed`);
  }
  return { counts, createdYear };
}

const iso = d => d.toISOString().slice(0, 10);

function summarise(counts) {
  const days = [...counts.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  const today = iso(new Date());
  // Ignore days the calendar lists ahead of today (the year view pads to Dec 31).
  const past = days.filter(([date]) => date <= today);

  const total = past.reduce((s, [, n]) => s + n, 0);

  let longest = { length: 0, start: null, end: null };
  let run = { length: 0, start: null, end: null };
  for (const [date, n] of past) {
    if (n > 0) {
      run = { length: run.length + 1, start: run.length ? run.start : date, end: date };
      if (run.length > longest.length) longest = { ...run };
    } else {
      run = { length: 0, start: null, end: null };
    }
  }

  // Current streak: walk back from today. A zero today does not break it yet.
  const byDate = new Map(past);
  let current = { length: 0, start: null, end: null };
  const cursor = new Date(`${today}T00:00:00Z`);
  if (!byDate.get(today)) cursor.setUTCDate(cursor.getUTCDate() - 1);
  for (;;) {
    const key = iso(cursor);
    if (!byDate.get(key)) break;
    current = { length: current.length + 1, start: key, end: current.end ?? key };
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return { total, current, longest, byDate, today };
}

const num = n => n.toLocaleString('en-US');

// Whole calendar months ending today, as columns of weeks (Sunday first).
function calendar(s, months) {
  const [y, m] = s.today.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - months, 1));
  const offset = first.getUTCDay();
  const days = [];
  for (let i = 0; ; i++) {
    const d = new Date(first);
    d.setUTCDate(d.getUTCDate() + i);
    const date = iso(d);
    if (date > s.today) break;
    days.push({ date, n: s.byDate.get(date) ?? 0, col: Math.floor((i + offset) / 7), row: (i + offset) % 7 });
  }
  const totals = new Map();
  for (const d of days) {
    const key = d.date.slice(0, 7);
    const t = totals.get(key) ?? { name: MONTH_NAMES[Number(key.slice(5)) - 1], col: d.col, total: 0 };
    t.total += d.n;
    totals.set(key, t);
  }
  return { days, months: [...totals.values()], cols: days.at(-1).col + 1 };
}

function render(s, t, createdYear, { w, months, narrow }) {
  const pad = 20;
  const cal = calendar(s, months);
  const year = calendar(s, 12).days.reduce((sum, d) => sum + d.n, 0);
  const pitch = (w - 2 * pad) / cal.cols;
  const top = narrow ? 214 : 146;

  // Dot area follows the count. The cap keeps one huge day from flattening the rest.
  const active = cal.days.map(d => d.n).filter(Boolean).sort((a, b) => a - b);
  const cap = active[Math.floor(active.length * 0.95)] ?? 1;
  const rMax = pitch * 0.46;
  const radius = n => (n === 0 ? 1 : Math.max(1.7, rMax * Math.sqrt(Math.min(n, cap) / cap)));

  const inStreak = d => s.longest.length > 0 && d.date >= s.longest.start && d.date <= s.longest.end;
  const columns = Array.from({ length: cal.cols }, () => []);
  for (const d of cal.days) {
    const fill = d.n === 0 ? t.idle : inStreak(d) ? t.ink : t.soft;
    const cx = (pad + pitch * (d.col + 0.5)).toFixed(1);
    const cy = (top + pitch * (d.row + 0.5)).toFixed(1);
    const dot = `<circle cx="${cx}" cy="${cy}" r="${radius(d.n).toFixed(1)}" fill="${fill}"/>`;
    columns[d.col].push(
      d.date === s.today ? `${dot}<circle class="now" cx="${cx}" cy="${cy}" r="${rMax.toFixed(1)}" fill="none" stroke="${t.ink}"/>` : dot
    );
  }

  const base = top + pitch * 7;
  const labels = cal.months.map(m => {
    const x = pad + pitch * m.col + 2;
    return text(m.name, x, base + 24, 12.5, { font: 'medium', fill: t.ink }) + text(num(m.total), x, base + 42, 12, { fill: t.muted });
  });

  const stat = (value, label, x, y, anchor) =>
    text(value, x, y, 30, { font: 'display', fill: t.ink, anchor }) + text(label, x, y + 22, 13, { fill: t.muted, anchor });
  const stats = [
    [String(s.current.length), 'current streak'],
    [num(year), 'last 12 months'],
    [num(s.total), `since ${createdYear}`],
  ].map(([v, l], i) =>
    narrow ? stat(v, l, pad + i * 126, 152, 'start') : stat(v, l, w - pad - (2 - i) * 132, 74, 'end')
  );

  const streak = String(s.longest.length);
  const afterStreak = pad + measure(streak, 88, 'display') + 14;

  const legendY = base + 74;
  const legend = [[t.ink, 'Longest streak'], [t.soft, 'Other days']];
  let lx = pad;
  const keys = legend.map(([fill, label]) => {
    const out = `<circle cx="${lx + 5}" cy="${legendY - 4}" r="5" fill="${fill}"/>${text(label, lx + 16, legendY, 12, { fill: t.muted })}`;
    lx += measure(label, 12) + 36;
    return out;
  });
  const note = narrow ? 'Bigger dot, busier day' : 'One dot per day. Bigger dot, busier day.';

  return svg(w, Math.ceil(legendY + 14),
    `${streak} day longest streak, ${s.current.length} day current streak, ${num(s.total)} contributions since ${createdYear}. ` +
      `By month: ${cal.months.map(m => `${m.name} ${num(m.total)}`).join(', ')}.`,
    `<style>
.wave{animation:wave 9s ease-in-out infinite}
.now{transform-box:fill-box;transform-origin:center;animation:now 2.4s ease-out infinite}
@keyframes wave{0%,16%,100%{opacity:1}8%{opacity:.35}}
@keyframes now{from{transform:scale(.6);opacity:1}to{transform:scale(1.9);opacity:0}}
@media (prefers-reduced-motion:reduce){.wave,.now{animation:none}}
</style>
${text(streak, pad - 3, 84, 88, { font: 'display', fill: t.ink })}
${text('days, longest', afterStreak, 62, 17, { font: 'medium', fill: t.ink })}
${text('streak', afterStreak, 83, 17, { font: 'medium', fill: t.ink })}
${stats.join('\n')}
${columns.map((c, i) => `<g class="wave" style="animation-delay:${(i * (3.2 / cal.cols)).toFixed(2)}s">${c.join('')}</g>`).join('\n')}
${labels.join('\n')}
${keys.join('\n')}
${text(note, w - pad, legendY, 12, { fill: t.muted, anchor: 'end' })}`);
}

const { counts, createdYear } = await fetchAllDays(USER);
const s = summarise(counts);

await save('consistency', t => render(s, t, createdYear, { w: 860, months: 12, narrow: false }));
await save('consistency-narrow', t => render(s, t, createdYear, { w: 400, months: 6, narrow: true }));

console.log(`${USER}: ${s.total} contributions, current ${s.current.length}d, longest ${s.longest.length}d`);
