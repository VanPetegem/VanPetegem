#!/usr/bin/env node
// Builds the static README artwork: hero, link buttons, section titles,
// affiliations and toolkit. Run by hand after editing: node scripts/build-artwork.mjs

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSETS, measure, save, svg, text } from './svg.mjs';

// ---------- wireframe torus knot, as on avp.software ----------

const RINGS = 156; // divisible by 3, so a third of a turn maps the mesh onto itself
const SIDES = 10;
const KEYFRAMES = 8;
const UNIT = 4; // path units per pixel; keeps coordinates short integers

const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b) => a.map((v, i) => v + b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => a.map(v => v / Math.hypot(...a));

function knotMesh(tube) {
  const at = u => {
    const r = (2 + Math.cos(1.5 * u)) * 0.5;
    return [r * Math.cos(u), r * Math.sin(u), Math.sin(1.5 * u) * 0.5];
  };
  return Array.from({ length: RINGS }, (_, i) => {
    const u = (i / RINGS) * 4 * Math.PI;
    const p = at(u);
    const q = at(u + 0.01);
    const tangent = sub(q, p);
    const b = unit(cross(tangent, add(q, p)));
    const n = unit(cross(b, tangent));
    return Array.from({ length: SIDES }, (_, j) => {
      const v = (j / SIDES) * 2 * Math.PI;
      return p.map((c, k) => c + tube * (Math.cos(v) * n[k] + Math.sin(v) * b[k]));
    });
  });
}

function knotPath(mesh, spin, tilt, radius) {
  const [cs, ss, ct, st] = [Math.cos(spin), Math.sin(spin), Math.cos(tilt), Math.sin(tilt)];
  const pts = mesh.map(ring =>
    ring.map(([x, y, z]) => {
      const yy = x * ss + y * cs;
      return [x * cs - y * ss, yy * ct - z * st].map(v => Math.round(v * radius * UNIT));
    })
  );
  const loop = ps => {
    let d = `M${ps[0].join(' ')}l`;
    for (let i = 1; i < ps.length; i++) d += `${ps[i][0] - ps[i - 1][0]} ${ps[i][1] - ps[i - 1][1]} `;
    return `${d.trimEnd()}z`.replace(/ -/g, '-');
  };
  return pts.map(loop).join('') + pts[0].map((_, j) => loop(pts.map(r => r[j]))).join('');
}

const MESH = knotMesh(0.36);
function knot(cx, cy, radius, color) {
  const frames = Array.from({ length: KEYFRAMES + 1 }, (_, k) =>
    knotPath(MESH, (k / KEYFRAMES) * ((2 * Math.PI) / 3), 0.75, radius)
  );
  return `<g class="knot" transform="translate(${cx} ${cy}) rotate(-24) scale(${1 / UNIT})" fill="none" stroke="${color}" stroke-width="${0.5 * UNIT}" stroke-opacity=".55" stroke-linejoin="round">
<path class="still" d="${frames[0]}"/>
<path class="spin" d="${frames[0]}"><animate attributeName="d" dur="16s" repeatCount="indefinite" values="${frames.join(';')}"/></path>
</g>`;
}

// ---------- hero ----------

const HERO_CSS = `<style>
.rise{animation:rise 1.1s cubic-bezier(.2,.8,.2,1) both}
.fade{animation:fade 1.2s ease-out both}
.knot{animation:fade 2s ease-out both}
.still{display:none}
@keyframes rise{from{transform:translateY(115%)}}
@keyframes fade{from{opacity:0}}
.rise{transform-box:fill-box}
@media (prefers-reduced-motion:reduce){.rise,.fade,.knot{animation:none}.still{display:inline}.spin{display:none}}
</style>`;

function dotGrid(w, h, color) {
  return `<defs>
<pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="1.1" fill="${color}"/></pattern>
<radialGradient id="glow"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<mask id="vignette"><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="url(#glow)"/></mask>
</defs>
<rect width="${w}" height="${h}" fill="url(#dots)" mask="url(#vignette)"/>`;
}

const NAME = ['Arthur', 'Van Petegem'];
const LABEL =
  'Arthur Van Petegem. Software engineer. I build small, self-owned products end to end. St. Gallen, Switzerland.';

function hero(t, { w, h, x, y, size, body, anchor, k }) {
  const lead = size * 0.98;
  const lines = NAME.map((line, i) => {
    const base = y + i * lead;
    return `<clipPath id="l${i}"><rect x="0" y="${base - size * 0.86}" width="${w}" height="${size * 1.12}"/></clipPath>
<g clip-path="url(#l${i})"><g class="rise" style="animation-delay:${0.15 + i * 0.12}s">${text(line, x, base, size, { font: 'display', fill: t.ink, anchor })}</g></g>`;
  });
  const below = y + lead + size * 0.36;
  const row = (str, dy, fill, font, delay) =>
    `<g class="fade" style="animation-delay:${delay}s">${text(str, x, below + dy, body, { font, fill, anchor })}</g>`;
  return svg(w, h, LABEL, [
    HERO_CSS,
    dotGrid(w, h, t.idle),
    knot(k.x, k.y, k.r, t.ink),
    ...lines,
    row('Software engineer.', body, t.ink, 'medium', 0.7),
    row('I build small, self-owned products end to end.', body * 2.6, t.muted, 'text', 0.8),
    row('St. Gallen  ·  Baden, Aargau  ·  Switzerland', body * 4.8, t.muted, 'text', 0.95),
  ].join('\n'));
}

await save('hero', t =>
  hero(t, { w: 860, h: 380, x: 20, y: 138, size: 76, body: 17, anchor: 'start', k: { x: 694, y: 190, r: 84 } }));
await save('hero-narrow', t =>
  hero(t, { w: 400, h: 480, x: 200, y: 320, size: 54, body: 15, anchor: 'middle', k: { x: 200, y: 138, r: 72 } }));

// ---------- links and section titles ----------

const ICONS = {
  site: '<g fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9.2"/><path d="M2.8 12h18.4M12 2.8c5 5.4 5 13 0 18.4M12 2.8c-5 5.4-5 13 0 18.4"/></g>',
  linkedin:
    '<path fill="currentColor" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zm1.78 13.02H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/>',
  mail: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2" y="4.5" width="20" height="15" rx="2.5"/><path d="m2.6 6 9.4 7.4L21.4 6"/></g>',
};

for (const [name, icon, label] of [
  ['site', 'site', 'avp.software'],
  ['linkedin', 'linkedin', 'LinkedIn'],
  ['email', 'mail', 'hello@avp.software'],
]) {
  const w = Math.ceil(measure(label, 14, 'medium') + 58);
  await save(`links/${name}`, t =>
    svg(w, 40, label, `<rect x=".5" y=".5" width="${w - 1}" height="39" rx="19.5" fill="none" stroke="${t.line}"/>
<g color="${t.ink}" transform="translate(18 12.5) scale(.625)">${ICONS[icon]}</g>
${text(label, 41, 25, 14, { font: 'medium', fill: t.ink })}`));
}

for (const [name, label] of [
  ['building', 'What I am building'],
  ['toolkit', 'Toolkit'],
  ['consistency', 'Consistency'],
]) {
  const w = Math.ceil(measure(label, 30, 'display') + 4);
  await save(`titles/${name}`, t => svg(w, 40, label, text(label, 1, 29, 30, { font: 'display', fill: t.ink })));
}

// ---------- logos ----------

// Inlines a logo file centred in a box, untouched apart from id prefixes that
// stop gradients from different logos colliding.
function logo(file, mode, cx, cy, maxW, maxH) {
  const themed = join(ASSETS, `${file}-${mode}.svg`);
  const src = readFileSync(existsSync(themed) ? themed : join(ASSETS, `${file}.svg`), 'utf8');
  const [, attrs, inner] = /<svg([^>]*)>([\s\S]*)<\/svg>/.exec(src);
  const attr = n => new RegExp(`\\s${n}="([^"]*)"`).exec(attrs)?.[1];
  const box = attr('viewBox') ?? `0 0 ${parseFloat(attr('width'))} ${parseFloat(attr('height'))}`;
  const [, , bw, bh] = box.split(/[\s,]+/).map(Number);
  const s = Math.min(maxW / bw, maxH / bh);
  const [w, h] = [bw * s, bh * s];
  const pre = `${file.replace(/\W/g, '')}-`;
  const body = inner
    .replace(/\bid="([^"]+)"/g, `id="${pre}$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${pre}$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${pre}$1"`);
  const fill = attr('fill') ? ` fill="${attr('fill')}"` : '';
  return `<svg x="${(cx - w / 2).toFixed(2)}" y="${(cy - h / 2).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="${box}"${fill}>${body}</svg>`;
}

for (const [file, name, role, maxH] of [
  ['hsg', 'University of St. Gallen', 'Computer Science', 46],
  ['start', 'START Global', 'Tech & Innovation', 54],
  ['avp-mark', 'AVP Software', 'Freelance Engineering', 46],
]) {
  await save(`affiliations/${file}`, (t, mode) =>
    svg(260, 132, `${name}, ${role}`, [
      logo(file, mode, 130, 36, 150, maxH),
      text(name, 130, 94, 15, { font: 'medium', fill: t.ink, anchor: 'middle' }),
      text(role, 130, 116, 13.5, { fill: t.muted, anchor: 'middle' }),
    ].join('\n')));
}

const STACK = [
  ['typescript', 'TypeScript'], ['java', 'Java'], ['python', 'Python'], ['svelte', 'Svelte'],
  ['react', 'React'], ['nextjs', 'Next.js'], ['astro', 'Astro'], ['tailwindcss', 'Tailwind'],
  ['threejs', 'Three.js'], ['supabase', 'Supabase'], ['cloudflare', 'Cloudflare'], ['docker', 'Docker'],
  ['nginx', 'nginx'], ['sqlite', 'SQLite'], ['sentry', 'Sentry'], ['vitest', 'Vitest'],
];

function toolkit(t, mode, w, cols) {
  const cw = w / cols;
  const ch = 104;
  const cells = STACK.map(([file, name], i) => {
    const cx = cw * ((i % cols) + 0.5);
    const cy = ch * Math.floor(i / cols) + 38;
    return `<g class="float" style="animation-delay:${(-(i % cols) * 0.45 - Math.floor(i / cols) * 0.9).toFixed(2)}s">${logo(`stack/${file}`, mode, cx, cy, 46, 38)}</g>
${text(name, cx, cy + 42, 13, { fill: t.muted, anchor: 'middle' })}`;
  });
  return svg(w, ch * Math.ceil(STACK.length / cols), `Toolkit: ${STACK.map(s => s[1]).join(', ')}`,
    `<style>.float{animation:float 6s ease-in-out infinite}@keyframes float{50%{transform:translateY(-4px)}}@media (prefers-reduced-motion:reduce){.float{animation:none}}</style>\n${cells.join('\n')}`);
}
await save('toolkit', (t, mode) => toolkit(t, mode, 860, 8));
await save('toolkit-narrow', (t, mode) => toolkit(t, mode, 400, 4));
