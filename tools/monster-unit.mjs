// Bestiary asset pack + metadata consistency, entirely in Node.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const kit = require('../js/pixel-kit.js');
const monsters = require('../js/monster-data.js');
const dir = new URL('../assets/monsters/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8'));

assert.equal(manifest.format, 'ink-monsters/1');
assert.equal(manifest.sprites.length, monsters.length);
assert.equal(monsters.length, 5);
assert.deepEqual(monsters.map(m => m.kind), kit.families.monsters);
assert.deepEqual([...new Set(monsters.map(m => m.name))].length, 5);
for (const m of monsters) {
  assert.ok(m.blurb.length >= 20, m.kind + ' needs a readable field note');
  assert.ok(m.hp > 0 && m.dmg > 0 && m.speed > 0 && m.r > 0);
  assert.ok(['slime','fly','walker','ranged'].includes(m.ai));
  const doc = JSON.parse(readFileSync(new URL(m.kind + '.json', dir), 'utf8'));
  assert.equal(kit.validate(doc), doc);
  assert.deepEqual(doc, kit.generate({kind:m.kind, seed:m.seed, width:32, height:32}), m.kind + ' matches generator');
  const png = readFileSync(new URL(m.kind + '.png', dir));
  assert.deepEqual(png.subarray(0, 8), Buffer.from('89504e470d0a1a0a', 'hex'));
  assert.equal(png.readUInt32BE(16), 32); assert.equal(png.readUInt32BE(20), 32);
  const entry = manifest.sprites.find(s => s.kind === m.kind);
  assert.ok(entry, 'manifest entry for ' + m.kind);
  assert.equal(entry.name, m.name); assert.equal(entry.hp, m.hp); assert.equal(entry.seed, m.seed);
  assert.equal(entry.json, m.kind + '.json'); assert.equal(entry.png, m.kind + '.png');
}
const art = monsters.map(m => kit.generate({kind:m.kind, seed:m.seed}).rows.join(''));
assert.equal(new Set(art).size, 5, 'every monster silhouette is unique');
for (const m of monsters) {
  for (const seed of ['moon', 7, 2026]) {
    const a = kit.generate({kind:m.kind, seed});
    assert.equal(kit.validate(a), a);
    assert.deepEqual(kit.generate({kind:m.kind, seed}), a, 'deterministic ' + m.kind + '/' + seed);
  }
  assert.notDeepEqual(kit.generate({kind:m.kind, seed:1}).rows, kit.generate({kind:m.kind, seed:2}).rows, m.kind + ' has seeded variation');
}
console.log('Monster assets OK: 5 generator-backed monsters, JSON + PNG + manifest in sync, unique silhouettes and deterministic variants');
