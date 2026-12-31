#!/usr/bin/env node
// Builds the static README artwork: hero, link buttons, section titles,
// affiliations and project cards. Run by hand after editing: node scripts/build-artwork.mjs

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

function knotMesh(tube, rings = RINGS, sides = SIDES) {
  const at = u => {
    const r = (2 + Math.cos(1.5 * u)) * 0.5;
    return [r * Math.cos(u), r * Math.sin(u), Math.sin(1.5 * u) * 0.5];
  };
  return Array.from({ length: rings }, (_, i) => {
    const u = (i / rings) * 4 * Math.PI;
    const p = at(u);
    const q = at(u + 0.01);
    const tangent = sub(q, p);
    const b = unit(cross(tangent, add(q, p)));
    const n = unit(cross(b, tangent));
    return Array.from({ length: sides }, (_, j) => {
      const v = (j / sides) * 2 * Math.PI;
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
function knot(cx, cy, radius, color, mesh = MESH) {
  const frames = Array.from({ length: KEYFRAMES + 1 }, (_, k) =>
    knotPath(mesh, (k / KEYFRAMES) * ((2 * Math.PI) / 3), 0.75, radius)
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
  gravatar:
    '<path fill="currentColor" d="M12 0c-1.326 0-2.4 1.074-2.4 2.4v8.4c0 1.324 1.074 2.398 2.4 2.398s2.4-1.074 2.4-2.398V5.21c2.795.99 4.799 3.654 4.799 6.789 0 3.975-3.225 7.199-7.199 7.199S4.801 15.975 4.801 12c0-1.989.805-3.789 2.108-5.091.938-.938.938-2.458 0-3.396s-2.458-.938-3.396 0C1.344 5.686 0 8.686 0 12c0 6.627 5.373 12 12 12s12-5.373 12-12S18.627 0 12 0"/>',
  mail: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2" y="4.5" width="20" height="15" rx="2.5"/><path d="m2.6 6 9.4 7.4L21.4 6"/></g>',
};

for (const [name, icon, label] of [
  ['site', 'site', 'avp.software'],
  ['linkedin', 'linkedin', 'LinkedIn'],
  ['email', 'mail', 'hello@avp.software'],
  ['gravatar', 'gravatar', 'Gravatar'],
]) {
  const w = Math.ceil(measure(label, 14, 'medium') + 58);
  await save(`links/${name}`, t =>
    svg(w, 40, label, `<rect x=".5" y=".5" width="${w - 1}" height="39" rx="19.5" fill="none" stroke="${t.line}"/>
<g color="${t.ink}" transform="translate(18 12.5) scale(.625)">${ICONS[icon]}</g>
${text(label, 41, 25, 14, { font: 'medium', fill: t.ink })}`));
}

for (const [name, label] of [
  ['building', 'What I am building'],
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

// ---------- project cards ----------

// Every card is one link, so each names where it goes. Only public targets:
// private repos point to their live site instead.

const CARD = { w: 414, h: 372, inset: 5, pad: 24, art: 148 };
const WIDE = { w: 832, h: 300 };

const CARD_CSS = `<style>
.on{animation:on 9s ease-out infinite both}
@keyframes on{0%{opacity:.18}6%,92%{opacity:1}100%{opacity:.18}}
.scan{animation:scan 4.5s ease-in-out infinite alternate}
@keyframes scan{to{transform:translateX(176px)}}
.bar{transform-box:fill-box;transform-origin:left;animation:bar 7s cubic-bezier(.2,.8,.2,1) infinite alternate}
@keyframes bar{0%{transform:scaleX(.35)}45%,100%{transform:scaleX(1)}}
.type{transform-box:fill-box;transform-origin:left;animation:type 8s ease-out infinite both}
@keyframes type{0%{transform:scaleX(.01);opacity:1}12%,94%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
.still{display:none}
@media (prefers-reduced-motion:reduce){.on,.scan,.bar,.type{animation:none}.still{display:inline}.spin{display:none}}
</style>`;

const rect = (x, y, w, h, fill, extra = '') =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"${extra}/>`;

// Small drawings of what each project does, centred on (cx, cy).
const ART = {
  // 600 dots, one per volunteer, checking in column by column.
  volunteers(t, cx, cy, wide) {
    const [cols, rows, pitch] = wide ? [30, 20, 11] : [50, 12, 7.2];
    return Array.from({ length: cols }, (_, c) => {
      const dots = Array.from({ length: rows }, (_, r) => {
        const x = cx + (c - (cols - 1) / 2) * pitch;
        const y = cy + (r - (rows - 1) / 2) * pitch;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(pitch * 0.27).toFixed(1)}"/>`;
      });
      return `<g class="on" fill="${t.ink}" style="animation-delay:${((c / cols) * 4).toFixed(2)}s">${dots.join('')}</g>`;
    }).join('\n');
  },
  // A markdown file being written.
  amber(t, cx, cy) {
    const [x, y] = [cx - 80, cy - 52];
    const lines = [[34, 78, 9, t.ink], [0, 132, 4, t.soft], [0, 118, 4, t.soft], [0, 126, 4, t.soft], [0, 64, 4, t.soft]];
    return [
      `<rect x="${x}" y="${y}" width="160" height="120" rx="8" fill="none" stroke="${t.line}" stroke-width="1.5"/>`,
      `<g stroke="${t.ink}" stroke-width="2.2" stroke-linecap="round" transform="translate(${x + 15} ${y + 16})"><path d="M5 0 2 15M13 0 10 15M0 5h15M-1 10.5h15"/></g>`,
      ...lines.map(([dx, w, h, fill], i) =>
        rect(x + 14 + dx, y + (i ? 34 + i * 15 : 19), w, h, fill, ` rx="${h / 2}" class="type" style="animation-delay:${(i * 0.45).toFixed(2)}s"`)),
    ].join('\n');
  },
  // A season table filling up. Bars grow in step so the ranking always holds.
  league(t, cx, cy) {
    return [250, 214, 186, 142, 104].map((w, i) => {
      const y = cy - 58 + i * 24;
      return text(String(i + 1), cx - 142, y + 13, 14, { font: 'display', fill: i ? t.muted : t.ink }) +
        rect(cx - 122, y, 264, 16, t.idle, ' rx="8" opacity=".45"') +
        rect(cx - 122, y, w, 16, i ? t.soft : t.ink, ' rx="8" class="bar"');
    }).join('\n');
  },
  // A barcode under a scan line.
  barcode(t, cx, cy) {
    const widths = [2, 1, 3, 1, 1, 4, 2, 1, 1, 3, 2, 1, 4, 1, 2, 3, 1, 1, 2, 4, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 4, 1, 2, 1, 3, 1, 1, 2, 3, 1, 2];
    const k = 176 / widths.reduce((a, b) => a + b);
    let x = cx - 88;
    const bars = widths.map((w, i) => {
      const out = i % 2 ? '' : rect(x, cy - 46, w * k, i < 3 || i > widths.length - 4 ? 100 : 88, t.ink);
      x += w * k;
      return out;
    });
    return `${bars.join('')}\n${rect(cx - 89, cy - 58, 2, 124, '#E5484D', ' rx="1" class="scan"')}`;
  },
  // The wireframe from the site itself.
  knot: (t, cx, cy) => knot(cx, cy, 40, t.ink, knotMesh(0.36, 84, 8)),
};

const PROJECTS = [
  {
    id: 'volunteer-platform', name: 'Volunteer Platform', to: 'volunteer.startglobal.org', short: 'Live site', art: 'volunteers', wide: true,
    about: 'Runs 600+ volunteers for START Summit x Hack: sign-up, roles, shifts, teams and event-day check-in. Mobile-first, since 95% are on phones.',
    stack: ['nextjs', 'react', 'typescript', 'tailwindcss', 'sqlite', 'cloudflare'],
  },
  {
    id: 'hack-league', name: 'Hack League', to: 'hackleague.org', art: 'league',
    about: 'Hackathon platform for START chapters. Every chapter runs its own events, and all of them feed one season leaderboard.',
    stack: ['svelte', 'typescript', 'tailwindcss', 'supabase', 'cloudflare', 'sentry'],
  },
  {
    id: 'kcal', name: 'kcal', to: 'GitHub', art: 'barcode',
    about: 'Ad free calorie tracker for Swiss supermarket products. Scan the barcode, or let Claude read a photo of the label.',
    stack: ['svelte', 'typescript', 'tailwindcss', 'sqlite', 'cloudflare'],
  },
  {
    id: 'amber', name: 'Amber', to: 'GitHub', art: 'amber',
    about: 'A personal site you host yourself: links, pages, notebook and blog. Everything is markdown on disk, with no database lock-in.',
    stack: ['svelte', 'typescript', 'docker'],
  },
  {
    id: 'avp-software', name: 'avp.software', to: 'avp.software', art: 'knot',
    about: 'My studio site. Static Astro with a few interactive islands, served by nginx from a container on a Hetzner box.',
    stack: ['astro', 'react', 'threejs', 'tailwindcss', 'nginx', 'docker'],
  },
];

function wrap(str, size, width) {
  const lines = [''];
  for (const word of str.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (measure(next, size) <= width) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

function stackRow(stack, mode, x, cy) {
  return stack.map((file, i) => logo(`stack/${file}`, mode, x + 13 + i * 38, cy, 26, 22)).join('\n');
}

function goesTo(label, t, right, y) {
  return `<path d="M${right - 9} ${y}l9-9m-7.5 0h7.5v7.5" fill="none" stroke="${t.muted}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
${text(label, right - 16, y, 13, { font: 'medium', fill: t.muted, anchor: 'end' })}`;
}

function card(p, t, mode, wide) {
  const { inset, pad, art } = CARD;
  const { w, h } = wide ? WIDE : CARD;
  const x = inset + pad;
  const right = w - inset - pad;
  const split = wide ? 400 : right; // text column ends here
  const size = wide ? 15.5 : 15;
  const lines = wrap(p.about, size, split - x);
  if (!wide && lines.length > 3) throw new Error(`${p.name}: description runs over three lines`);
  const titleY = wide ? 66 : inset + art + 62;
  const label = `${p.name}: ${p.about}`;
  const to = wide ? p.to : (p.short ?? p.to);
  return svg(w, h, label, [
    CARD_CSS,
    `<rect x="${inset}" y="${inset}" width="${w - 2 * inset}" height="${h - 2 * inset}" rx="14" fill="${t.ink}" fill-opacity=".025" stroke="${t.line}"/>`,
    ART[p.art](t, wide ? 616 : w / 2, wide ? h / 2 : inset + 22 + art / 2, wide),
    text(p.name, x, titleY, wide ? 34 : 28, { font: 'display', fill: t.ink }),
    ...lines.map((line, i) => text(line, x, titleY + 32 + i * 22, size, { fill: t.muted })),
    stackRow(p.stack, mode, x, h - inset - 32),
    wide
      ? goesTo(to, t, x + measure(to, 13, 'medium') + 16, h - inset - 66)
      : goesTo(to, t, right, h - inset - 27),
  ].join('\n'));
}

for (const p of PROJECTS) {
  if (p.wide) {
    await save(`projects/${p.id}`, (t, mode) => card(p, t, mode, true));
    await save(`projects/${p.id}-narrow`, (t, mode) => card(p, t, mode, false));
  } else await save(`projects/${p.id}`, (t, mode) => card(p, t, mode, false));
}
