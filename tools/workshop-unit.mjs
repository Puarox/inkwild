// Node-only tests for the shared map/sprite protocols and ink.mjs CLI.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
globalThis.window=globalThis;
globalThis.PixelKit=require('../js/pixel-kit.js');
for(const file of ['data','world','forge-core','level-kit'])require('../js/'+file+'.js');
const {Forge:F}=IW, L=globalThis.LevelKit, P=globalThis.PixelKit;
// Four styles, deterministic, distinct, clean topography and spawns.
const maps={};
for(const style of L.styles){
  const seed={style,seed:'workshop-test'};maps[style]=L.generate(seed);const again=L.generate(seed);
  assert.deepEqual(F.exportObject(maps[style]).tiles,F.exportObject(again).tiles,'repeatable '+style);
  assert.deepEqual(L.inspect(maps[style]).warnings,[],style);
  const d=L.inspect(maps[style]).region.rows.join('\n');assert(d.includes('g')||d.includes('#'));
}
for(const k of ['wild','ridge','ruins'])assert.notDeepEqual(F.exportObject(maps[k]).tiles,F.exportObject(maps.valley).tiles,'distinct '+k);
assert.equal(L.generate({style:'valley',seed:'a'}).tiles.length,436*156);
assert.throws(()=>L.generate({style:'moonscape'}),/未知地形风格/);
// Transactional edits, build over air, spawn, component, sprite clutter, validation.
const base=maps.arena;
const before=JSON.stringify(F.exportObject(base).tiles);
const modified=L.edit(base,[{op:'rect',x:40,y:30,w:4,h:3,tile:'ICE'},{op:'line',x:44,y:30,x2:50,y2:36,tile:'STONE'},{op:'fill',x:40,y:30,tile:'STONE'},{op:'stamp',id:'ruin_arch',x:80,y:44},{op:'spawn',x:80,y:41}]);
assert.equal(JSON.stringify(F.exportObject(base).tiles),before,'immutable');assert.equal(modified.spawn.x,80);assert.equal(F.exportObject(modified).features.at(-1).id,'ruin_arch');
assert.throws(()=>L.edit(base,[{op:'rect',x:0,y:0,w:2,h:2,tile:'LAVA'}]),/ops\[0\]/);
assert.throws(()=>L.edit(base,[{op:'rect',x:-1,y:0,w:1,h:1,tile:'STONE'}]),/越界/);
assert.throws(()=>L.edit(base,[{op:'stamp',id:'no_such',x:1,y:1}]),/未知组件/);
assert.throws(()=>L.edit(base,[{op:'nope',x:0,y:0}]),/未知操作/);
const sprite=P.generate({kind:'knight',seed:'guard-2'});const deco=L.edit(base,[{op:'decor',x:100,y:44,scale:2,sprite}]);const json=F.exportObject(deco),round=F.importObject(JSON.parse(JSON.stringify(json)));
assert.deepEqual(F.exportObject(round),JSON.parse(JSON.stringify(json)),'decor roundtrip');assert.equal(P.validate(round.decor[0].sprite).rows.length,sprite.rows.length);
const baddoc={...json,spawn:{x:-4,y:0}};assert.throws(()=>F.importObject(baddoc),/出生坐标/);assert.throws(()=>F.importObject({...json,decor:[{x:1,y:1,scale:1,sprite:{rows:[]}}]}),/PixelKit/);
assert.throws(()=>L.recipe({ops:[{op:'spawn',x:40,y:30}]},null),/基础地图/);
assert.equal(L.recipe({ops:[{op:'spawn',x:40,y:30}]},base).spawn.x,40);
// Generated platforms are still editable, and only flattened arenas enter combat.
assert.throws(()=>L.checkArena(L.generate({style:'ridge',seed:'test'})),/整备擂台/);
assert.equal(L.checkArena(L.arena(L.edit(maps.valley,[{op:'spawn',x:120,y:60}]))),true);
assert.throws(()=>L.checkArena(L.edit(base,[{op:'rect',x:40,y:43,w:1,h:1,tile:'AIR'}])),/整备擂台/);
// CLI works without a browser and reports errors as non-zero JSON on stderr.
const dir=mkdtempSync(path.join(tmpdir(),'inkwild-workshop-'));
try{
 const cli=(args,input)=>{const r=spawnSync(process.execPath,[fileURLToPath(new URL('./ink.mjs',import.meta.url)),...args],{input:input?JSON.stringify(input):undefined,encoding:'utf8'});return r};
 const cat=cli(['catalog']);assert.equal(cat.status,0,cat.stderr);assert.ok(JSON.parse(cat.stdout).commands.includes('png'));
 const rec=cli(['level','-',path.join(dir,'map.json')],{style:'ruins',seed:'encyclopedia',ops:[{op:'spawn',x:60,y:50}]});assert.equal(rec.status,0,rec.stderr);
 const insp=cli(['inspect',path.join(dir,'map.json')]);assert.equal(insp.status,0,insp.stderr);
 const info=JSON.parse(insp.stdout);assert.equal(info.seed,'encyclopedia');assert.ok(info.region.rows.length>0);
 const edit=cli(['level','-','-',path.join(dir,'map.json')],{ops:[{op:'rect',x:50,y:9,w:2,h:1,tile:'ICE'}]});assert.equal(edit.status,0,edit.stderr);assert.equal(JSON.parse(edit.stdout).spawn.x,info.spawn.x);
 const spr=cli(['sprite','-'],{kind:'sword',seed:7,ops:[{op:'pixel',x:0,y:0,color:'a'}]});assert.equal(spr.status,0,spr.stderr);const doc=JSON.parse(spr.stdout);assert.equal(doc.format,'ink-sprite/1');assert.equal(doc.rows[0][0],'a');
 const png=spawnSync(process.execPath,[fileURLToPath(new URL('./ink.mjs',import.meta.url)),'png','-','-'],{input:spr.stdout});assert.equal(png.status,0);assert.deepEqual(png.stdout.subarray(0,8),Buffer.from('89504e470d0a1a0a','hex'));
 const batch=cli(['batch','-'],[{command:'sprite',input:{kind:'tree'}},{command:'check',input:doc}]);
 assert.equal(batch.status,0,batch.stderr);assert.equal(JSON.parse(batch.stdout).length,2);
 const bad=cli(['level','-'],{style:'ruins',ops:[{op:'nope',x:0,y:0}]});assert.notEqual(bad.status,0);assert.ok(JSON.parse(bad.stderr).error.includes('ops[0]'));
 console.log('Workshop OK: 5 styles, deterministic maps, atomic edits, decor roundtrip, arena validation, catalog -> level/edit/sprite/png/batch CLI');
}finally{rmSync(dir,{recursive:true,force:true})}
