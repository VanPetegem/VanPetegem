// Shared pieces for the README artwork: palette, outlined text and file output.
//
// Text is drawn as paths, not <text>. GitHub shows these files through <img>,
// where web fonts cannot load, so outlines are the only way to get the same
// type on every machine.
//
// The fonts are downloaded to .fonts/ on first use and must stay out of git:
// General Sans is under the ITF Free Font License, which allows artwork made
// with the font but not redistributing the font, subsets or converted copies.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ASSETS = join(ROOT, 'assets');

const SOURCES = {
  // Bodoni Moda 600, the headline face of avp.software
  display:
    'https://fonts.gstatic.com/s/bodonimoda/v28/aFT67PxzY382XsXX63LUYL6GYFcan6NJrKp-VPjfJMShrpsGFUt8oZDdwIA.ttf',
  // General Sans 400 and 500, https://www.fontshare.com/fonts/general-sans
  text: 'https://cdn.fontshare.com/wf/MFQT7HFGCR2L5ULQTW6YXYZXXHMPKLJ3/YWQ244D6TACUX5JBKATPOW5I5MGJ3G73/7YY3ZAAE3TRV2LANYOLXNHTPHLXVWTKH.ttf',
  medium:
    'https://cdn.fontshare.com/wf/3RZHWSNONLLWJK3RLPEKUZOMM56GO4LJ/BPDRY7AHVI3MCDXXVXTQQ76H3UXA63S3/SB2OEB6IKZPRR6JT4GFJ2TFT6HBB6AZN.ttf',
};

async function loadFont(name, url) {
  const file = join(ROOT, '.fonts', `${name}.ttf`);
  let data = await readFile(file).catch(() => null);
  if (!data) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`font download failed for ${name}: HTTP ${res.status}`);
    data = Buffer.from(await res.arrayBuffer());
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  return fontkit.create(data);
}

const FONTS = Object.fromEntries(
  await Promise.all(Object.entries(SOURCES).map(async ([name, url]) => [name, await loadFont(name, url)]))
);

export const THEMES = {
  light: { ink: '#121214', muted: '#57606A', soft: '#A3ABB4', idle: '#D0D7DE', line: '#D0D7DE' },
  dark: { ink: '#F7F8FA', muted: '#9198A1', soft: '#5C646E', idle: '#30363D', line: '#30363D' },
};

export const measure = (str, size, font = 'text') =>
  (FONTS[font].layout(str).advanceWidth * size) / FONTS[font].unitsPerEm;

/** Outlined text with its baseline at y. */
export function text(str, x, y, size, { font = 'text', fill, anchor = 'start' }) {
  const k = size / FONTS[font].unitsPerEm;
  const run = FONTS[font].layout(str);
  let pen = x - { start: 0, middle: 0.5, end: 1 }[anchor] * run.advanceWidth * k;
  const d = run.glyphs.map((glyph, i) => {
    const { xAdvance, xOffset, yOffset } = run.positions[i];
    const outline = glyph.path.transform(k, 0, 0, -k, pen + xOffset * k, y - yOffset * k).toSVG();
    pen += xAdvance * k;
    return outline;
  });
  return `<path fill="${fill}" d="${d.join('')}"/>`;
}

export function svg(w, h, label, body) {
  const esc = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc}">\n${body}\n</svg>\n`;
}

/** Writes assets/<name>-light.svg and assets/<name>-dark.svg. */
export async function save(name, draw) {
  await mkdir(dirname(join(ASSETS, name)), { recursive: true });
  for (const [mode, theme] of Object.entries(THEMES)) {
    await writeFile(join(ASSETS, `${name}-${mode}.svg`), draw(theme, mode));
  }
}
