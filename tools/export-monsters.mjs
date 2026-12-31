// Regenerate the checked-in monster sprite pack from the shared PixelKit generators.
// Run: node tools/export-monsters.mjs
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const require = createRequire(import.meta.url);
const P = require('../js/pixel-kit.js');
const MONSTERS = require('../js/monster-data.js');
const out = new URL('../assets/monsters/', import.meta.url);
mkdirSync(out, { recursive: true });

function png(doc) {
  const { rows, palette } = P.validate(doc), w = rows[0].length, h = rows.length;
  const raw = Buffer.alloc(h * (w * 4 + 1)), head = Buffer.alloc(13);
  head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) if (row[x] !== '.') raw.writeUInt32BE(parseInt(palette[row[x]].slice(1) + 'ff', 16), y * (w * 4 + 1) + 1 + x * 4);
  });
  const chunk = (type, bytes) => {
    const out = Buffer.alloc(bytes.length + 12); out.writeUInt32BE(bytes.length, 0); out.write(type, 4); bytes.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4); return out;
  };
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const manifest = { format: 'ink-monsters/1', pixelFormat: 'ink-sprite/1', generatedBy: 'PixelKit.generate', sprites: [] };
for (const m of MONSTERS) {
  const doc = P.generate({ kind: m.kind, seed: m.seed, width: 32, height: 32 });
  const file = m.kind;
  writeFileSync(new URL(file + '.json', out), JSON.stringify(doc, null, 2) + '\n');
  writeFileSync(new URL(file + '.png', out), png(doc));
  manifest.sprites.push({ kind: m.kind, name: m.name, en: m.en, ai: m.ai, label: m.label, hp: m.hp, dmg: m.dmg, speed: m.speed, seed: m.seed, width: 32, height: 32, json: file + '.json', png: file + '.png' });
}
writeFileSync(new URL('manifest.json', out), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Exported ${manifest.sprites.length} monster sprites to assets/monsters/`);
