import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import kit from '../js/pixel-kit.js';

const browser = {};
vm.runInNewContext(readFileSync(new URL('../js/pixel-kit.js', import.meta.url), 'utf8'), browser);
const { generate, kinds, families, validate, edit } = kit;
assert.deepEqual(kinds, ['knight','sword','tree','shrine','crystal','banner','gloamling','bonecrow','thornhound','emberwisp','bellgolem']);
assert.deepEqual(families.monsters, ['gloamling','bonecrow','thornhound','emberwisp','bellgolem']);
assert.deepEqual(families.props, ['knight','sword','tree','shrine','crystal','banner']);
assert.equal(generate().kind, 'knight');
const silhouettes = new Set();
for (const kind of kinds) {
  const doc = generate({kind, seed: 1});
  assert.equal(validate(doc), doc);
  assert.equal(JSON.stringify(browser.PixelKit.generate({kind, seed: 1})), JSON.stringify(doc));
  assert.notDeepEqual(generate({kind, seed: 2}).rows, doc.rows, kind);
  assert.ok(doc.rows.join('').includes('.') && doc.rows.join('').includes('a'));
  const variant = generate({kind, palette: {a:'#123456'}});
  assert.deepEqual(variant.rows, doc.rows);
  assert.equal(variant.palette.a, '#123456');
  for (let i=1; i<=96; i++) {
    const sprite = generate({kind, seed: '墨'+i, width:i, height:97-i});
    assert.equal(sprite.rows.length, 97-i);
    assert.equal(sprite.rows[0].length, i);
    validate(sprite);
  }
}
for (const kind of families.monsters) {
  const doc = generate({kind, seed: 2026});
  silhouettes.add(doc.rows.join(''));
  assert.ok(doc.rows.join('').replaceAll('.', '').length > 180, kind + ' should fill the 32px canvas');
}
assert.equal(silhouettes.size, families.monsters.length, 'each monster has its own silhouette');
assert.throws(() => generate({kind:'basilisk'}), /unknown kind/);
const base = Object.freeze({format:'ink-sprite/1', palette:Object.freeze({a:'#aabbcc'}), rows:Object.freeze(['....','....','....'])});
const draw = (op, args) => ({op,x:0,y:0,color:'a',...args});
const changes = [{op:'palette',key:'b',value:'#123ABC'},draw('rect',{x:2,w:2,h:2}),draw('line',{x:2,y:2,x2:0,y2:0,color:'b'}),draw('pixel',{x:3,y:1,color:'.'})];
const out = edit(base, changes);
assert.deepEqual(out.rows, ['b.aa','.ba.','..b.']);
assert.deepEqual(edit(out, [draw('fill',{x:0,y:1})]).rows, ['b.aa','aba.','aab.']);
assert.deepEqual(edit(out, [{op:'mirror',axis:'x'}]).rows, ['aa.b','.ab.','.b..']);
assert.deepEqual(edit(out, [{op:'mirror',axis:'y'}]).rows, ['..b.','.ba.','b.aa']);
assert.deepEqual(edit({...base,rows:Array(96).fill('.'.repeat(96))}, [draw('fill'),draw('fill')]).rows,Array(96).fill('a'.repeat(96)));
for (const bad of [{rows:[]},{rows:['']},{rows:['.','..']},{rows:['z']},{rows:['.'.repeat(97)]},{palette:{'.':'#ffffff'}},{palette:{a:'#aaa'}},{format:'png'}]) {
  assert.throws(()=>validate({...base,...bad}));
}
for (const op of [draw('pixel',{x:4}),draw('line',{x2:0,y2:-1}),draw('fill',{color:'z'}),draw('rect',{w:5,h:1}),{op:'mirror',axis:'z'},draw('other')]) {
  assert.throws(()=>edit(base,[...changes,op]));
}
assert.deepEqual(base.rows,['....','....','....']);
console.log('PixelKit OK: browser/CommonJS parity, 11 generators (5 monsters), 1056 sizes/seeds, 6 edits, invalid input and immutability');
