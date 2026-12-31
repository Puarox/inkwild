// New tools only: recipe round trip, decor placement, cross-window test battle, pixels studio.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {launchChrome,fileUrl} from './cdp.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=fileURLToPath(new URL('../',import.meta.url));
const snap=name=>path.join(root,'docs',name);
const page=c=>c.evaluate(`(()=>{const f=INK_FORGE,s=f.state;return {name:f.map.name,seed:f.map.seedText,spawn:f.map.spawn,decor:f.map.decor.length,history:s.history.length,future:s.future.length}})()`);
const c=await launchChrome({width:1440,height:900}), studio=await launchChrome({width:1440,height:900});
let child=null;
try{
 await c.call('Page.navigate',{url:fileUrl(path.join(root,'forge.html'))});
 assert(await c.waitFor('!!window.INK_FORGE && INK_FORGE.state.cssW>0'),JSON.stringify(c.errors));
 await sleep(400);
 const layout=JSON.parse(await c.evaluate(`JSON.stringify((()=>{let s=document.querySelector('.sidebar');return {client:s.clientHeight,scroll:s.scrollHeight,recipe:!!document.getElementById('recipe-btn'),pixels:document.querySelector('.side-title a').getAttribute('href')}})())`));
 assert.ok(layout.scroll<=layout.client+1,JSON.stringify(layout));assert.equal(layout.pixels,'pixels.html');
 await c.screenshot(snap('workshop-forge.png'));
 // Generator style picker and AI JSON in the dialog.
 await c.evaluate(`(()=>{document.getElementById('style').value='ridge';document.getElementById('generate-btn').click()})()`);
 assert.ok((await page(c)).name.startsWith('霜脊'));
 await c.evaluate(`document.getElementById('recipe-btn').click()`);
 const recipe={style:'ruins',seed:'bell-31',ops:[{op:'spawn',x:70,y:50},{op:'rect',x:100,y:43,w:3,h:1,tile:'ICE'},{op:'stamp',id:'ruin_arch',x:90,y:44}]};
 await c.evaluate(`(()=>{document.getElementById('code').value=${JSON.stringify(JSON.stringify(recipe))};document.getElementById('apply').click()})()`);
 const made=await page(c);assert.ok(made.name.startsWith('断垣'));assert.equal(made.seed,'bell-31');assert.deepEqual(made.spawn,{x:70,y:50});assert.equal(made.history,1);
 assert.ok(await c.evaluate(`document.getElementById('report').textContent.includes('已应用')`));
 await c.evaluate(`document.getElementById('close').click()`);
 // Undo/redo transactional recipe.
 await c.evaluate('INK_FORGE.undo()');assert.ok((await page(c)).name.startsWith('霜脊'));
 await c.evaluate('INK_FORGE.redo()');assert.equal((await page(c)).decor,0);assert.equal((await page(c)).spawn.x,70);
 // Real pointer edit: place generated sprite as decor, then undo. No gameplay changes.
 await c.evaluate(`(()=>{INK_FORGE.fitView(); const m=INK_FORGE.map; INK_FORGE.state.sprite=PixelKit.generate({kind:'shrine',seed:'workshop-decor'}); document.querySelector('.kit [data-tool="remove"]').click(); INK_FORGE.setTool('decor');})()`);
 const pt=await c.evaluate(`(()=>{const s=INK_FORGE.state,r=document.getElementById('map-canvas').getBoundingClientRect();return [Math.round(r.left+s.view.x+(70+.5)*s.view.scale),Math.round(r.top+s.view.y+(51+.5)*s.view.scale)]})()`);
 await c.click(pt[0],pt[1]);await sleep(200);
 assert.equal((await page(c)).decor,1);
 await c.evaluate('INK_FORGE.undo()');assert.equal((await page(c)).decor,0);
 // Build battle arena from recipe, then hand the map to the real battle window.
 await c.evaluate(`(()=>{const r={style:'arena',seed:'workshop-battle',ops:[{op:'decor',x:84,y:44,scale:2,sprite:PixelKit.generate({kind:'banner',seed:'arena'})}]}; INK_FORGE.commitMap(LevelKit.recipe(r,INK_FORGE.map)); document.getElementById('arena-btn').click(); INK_FORGE.fitView();})()`);
 const arena=await page(c);assert.equal(arena.seed,'workshop-battle');assert.equal(arena.decor,1);
 assert.equal(await c.evaluate('LevelKit.checkArena(INK_FORGE.map)'),true);
 await c.screenshot(snap('workshop-level.png'));
 const original=await c.evaluate('JSON.stringify(INK_FORGE.core.exportObject(INK_FORGE.map))');
 await c.evaluate('document.getElementById("fight-btn").click()');
 let info=null;
 for(let i=0;i<80;i++){const tabs=await (await fetch(`http://127.0.0.1:${c.port}/json/list`)).json();info=tabs.find(t=>t.type==='page'&&t.url.includes('index.html?forge=1'));if(info)break;await sleep(150)}
 assert.ok(info,'battle tab opened by real click');
 const ws=new WebSocket(info.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})});
 let seq=0;const pend=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pend.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,replMode:true})).result.value;
 child={ws,ev};await call('Runtime.enable');
 for(let i=0;i<80;i++){if(await ev('!!(window.INK_BATTLE && INK_BATTLE.custom)'))break;await sleep(150)}
 assert.equal(await ev('INK_BATTLE.waiting'),false,'map handed over across windows');
 assert.deepEqual(JSON.parse(await ev('JSON.stringify(INK_BATTLE.custom.spawn)')),{x:100,y:44});
 assert.equal(await ev('document.getElementById("start-btn").disabled'),false);
 await ev(`document.getElementById('overlay').querySelector('[data-action="start"]').click()`);
 await sleep(300);
 assert.equal(await ev('INK_BATTLE.game.boss.knight'),true);
 assert.equal(await ev('INK_BATTLE.game.world.decor.length'),1);
 assert.equal(await ev('INK_BATTLE.arena.centerX'),100.5*32);
 assert.equal(await ev('INK_BATTLE.game.paused'),false);
 await call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync(snap('workshop-battle.png'),Buffer.from(r.data,'base64')));
 // Forge state was read, never edited by preview handoff.
 await sleep(250);assert.equal(await c.evaluate('JSON.stringify(INK_FORGE.core.exportObject(INK_FORGE.map))'),original);
 assert.deepEqual(c.errors,[]);
 // Pixel art studio is independently usable from disk.
 await studio.call('Page.navigate',{url:fileUrl(path.join(root,'pixels.html'))});
 assert(await studio.waitFor('!!window.PixelStudio && !!window.PixelKit'),JSON.stringify(studio.errors));
 assert.equal(await studio.evaluate(`PixelStudio.get().rows.length`),32);
 const edited=await studio.evaluate(`(()=>{const d=PixelStudio.load(PixelKit.edit(PixelKit.generate({kind:'knight',seed:77}),[{op:'mirror',axis:'x'},{op:'rect',x:1,y:1,w:3,h:2,color:'a'}]));return d.rows[1].slice(0,4)+'/'+d.palette.a})()`);
 assert.ok(edited.startsWith('.aaa/#'));
 assert.equal(await studio.evaluate('PixelKit.validate(PixelStudio.get()).rows.length'),32);
 assert.deepEqual(studio.errors,[]);
 await studio.screenshot(snap('workshop-pixels.png'));
 console.log('Workshop browser OK: responsive forge, AI recipe, undo/redo, real pointer decor, arena guard, cross-window battle, pixel studio');
}finally{try{child?.ws.close()}catch{}await c.close();await studio.close()}
