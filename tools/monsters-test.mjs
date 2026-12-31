// Chrome/Edge regression for the five new monsters: pixel workshop gallery, bestiary cards,
// live AI (jump/fly/chase/shoot/walk), aimed melee, damage, victory, defeat and gauntlet.
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { launchChrome, fileUrl } from './cdp.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const snap = name => path.join(root, 'docs', name);
const require = createRequire(import.meta.url);
const MONSTERS = require('../js/monster-data.js');
const c = await launchChrome({ width:1440, height:900 });
const rect = async (selector) => {
  const r = await c.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  return r;
};
try {
  // ---------- pixel studio now ships a monster family without breaking the original props ----------
  await c.call('Page.navigate', { url: fileUrl(path.join(root, 'pixels.html')) });
  assert(await c.waitFor('!!window.PixelStudio && !!window.PixelKit'), JSON.stringify(c.errors));
  await sleep(250);
  assert.equal(await c.evaluate(`document.querySelectorAll('#gallery [data-kind]').length`), 5);
  assert.equal(await c.evaluate('PixelStudio.get().kind'), 'gloamling');
  for (const m of MONSTERS) assert.ok((await c.evaluate(`document.querySelector('#gallery [data-kind="${m.kind}"]')?.textContent || ''`)).includes(m.name));
  await c.screenshot(snap('workshop-pixels.png'));
  // real pointer click on a monster button changes the studio document
  const crow = await rect(`#gallery [data-kind="bonecrow"]`);
  await c.click(crow.x, crow.y); await sleep(100);
  assert.equal(await c.evaluate('PixelStudio.get().kind'), 'bonecrow');
  const restored = await c.evaluate(`(()=>{const d=${JSON.stringify(readFileSync(path.join(root, 'assets/monsters/bellgolem.json'), 'utf8'))}; return PixelStudio.load(JSON.parse(d)).kind})()`);
  assert.equal(restored, 'bellgolem');
  // switching to the original props still gives six sprites and the generator still works
  await c.evaluate(`document.querySelector('#families [data-family="props"]').click()`); await sleep(100);
  assert.equal(await c.evaluate(`document.querySelectorAll('#gallery [data-kind]').length`), 6);
  assert.equal(await c.evaluate('PixelStudio.get().kind'), 'knight');
  assert.deepEqual(c.errors, []);

  // ---------- bestiary start screen ----------
  await c.call('Page.navigate', { url: fileUrl(path.join(root, 'monsters.html')) });
  assert(await c.waitFor('window.INK_BESTIARY && INK_BESTIARY.state === "ready"'), JSON.stringify(c.errors));
  await sleep(300);
  const start = JSON.parse(await c.evaluate(`JSON.stringify((()=>{const p=document.querySelector('#overlay-content').getBoundingClientRect();return {cards:document.querySelectorAll('.monster-card').length, names:[...document.querySelectorAll('.mc-name')].map(e=>e.textContent), selected:INK_BESTIARY.selected, panel:p.height, vh:innerHeight, scroll:document.querySelector('#overlay-content').scrollHeight, client:document.querySelector('#overlay-content').clientHeight, painted:[...document.querySelectorAll('.monster-card canvas')].map(c=>{const d=c.getContext('2d').getImageData(0,0,32,32).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n})}})())`));
  assert.equal(start.cards, 5); assert.deepEqual(start.names, MONSTERS.map(m => m.name)); assert.equal(start.selected, 'gloamling');
  assert.ok(start.panel <= start.vh, 'bestiary panel fits 900px viewport');
  assert.equal(start.scroll <= start.client + 1, true, 'bestiary start screen fits without scrolling');
  assert.deepEqual(start.painted.length, 5); for (const pixels of start.painted) assert.ok(pixels > 150, 'card canvas has visible art: ' + pixels);
  await c.screenshot(snap('monsters-gallery.png'));
  // real pointer selects a card and the start button starts a three-imp round
  const card = await rect('[data-monster="bonecrow"]'); await c.click(card.x, card.y); await sleep(80);
  assert.equal(await c.evaluate('INK_BESTIARY.selected'), 'bonecrow');
  const impCard = await rect('[data-monster="gloamling"]'); await c.click(impCard.x, impCard.y); await sleep(80);
  assert.equal(await c.evaluate('INK_BESTIARY.selected'), 'gloamling');
  const startBtn = await rect('[data-action="start-selected"]'); await c.click(startBtn.x, startBtn.y);
  assert(await c.waitFor('INK_BESTIARY.state === "running"'), 'real click starts trial');
  assert.equal(await c.evaluate('INK_BESTIARY.game.paused'), false);
  assert.equal(await c.evaluate('INK_BESTIARY.game.enemies.length'), 3);
  assert.equal(await c.evaluate('INK_BESTIARY.game.enemies.every(e=>e.type==="gloamling")'), true);
  assert.equal(await c.evaluate('document.getElementById("overlay").hidden && !document.getElementById("hud").hidden'), true);
  assert.equal(await c.evaluate('document.querySelectorAll("#weapon-strip .weapon").length'), 4);
  // real keyboard J goes through Vigil.onKeyDown -> TrialDuel.queue -> auto-aim -> hurtEnemy
  await c.evaluate(`(()=>{const t=INK_BESTIARY,g=t.game; g.enemies=[g.enemies[0]]; const e=g.enemies[0]; e.spawnT=0; e.hp=e.maxHp=200; e.x=g.player.x+58; e.y=g.player.y; e.vx=0; g.player.attackCd=0; g.player.stamina=100; g.player.buffer=null;})()`);
  const hpBefore = await c.evaluate('INK_BESTIARY.game.enemies[0].hp');
  await c.key('KeyJ', 'j', { hold: 40 }); await sleep(350);
  const hpAfter = await c.evaluate('INK_BESTIARY.game.enemies[0].hp');
  assert.ok(hpAfter < hpBefore, `real J should hit: ${hpBefore} -> ${hpAfter}`);
  assert.deepEqual(c.errors, []);

  // ---------- deterministic fixed-step AI checks for all five monsters ----------
  const behaviors = JSON.parse(await c.evaluate(`JSON.stringify((()=>{
    const out=[];
    for(const m of INK_MONSTERS){
      const t=INK_BESTIARY; t.prepare(); t.begin(m.kind,false);
      const g=t.game; g.paused=true;
      const start=g.enemies.map(e=>({x:e.x,y:e.y}));
      const hp0=g.player.hp; let jumped=false, movedX=0, movedY=0, shot=false, bullets=0, frames=0;
      for(let i=0;i<300 && t.state==='running';i++){
        g.step(1/60); frames++;
        for(const e of g.enemies){
          if(e.vy < -180) jumped=true;
          const s=start[g.enemies.indexOf(e)]; if(s){movedX=Math.max(movedX,Math.abs(e.x-s.x));movedY=Math.max(movedY,Math.abs(e.y-s.y));}
        }
        for(const pr of g.projectiles) if(pr.owner==='enemy'){shot=true;bullets++;}
      }
      out.push({kind:m.kind, ai:m.ai, count:start.length, frames, state:t.state, jumped, movedX:Math.round(movedX), movedY:Math.round(movedY), shot, bullets, hpLost:Math.round(hp0-g.player.hp), alive:g.enemies.filter(e=>!e.dead).length, playerDead:g.player.dead});
    }
    return out;
  })())`));
  const byKind = Object.fromEntries(behaviors.map(b => [b.kind, b]));
  assert.deepEqual(behaviors.map(b => b.kind), MONSTERS.map(m => m.kind));
  for (const b of behaviors) {
    assert.equal(b.state, 'running', b.kind + ' still running after five seconds');
    assert.ok(b.frames >= 290, b.kind + ' stepped with fixed dt');
    assert.ok(b.movedX > 14 || b.movedY > 8, b.kind + ' should move: ' + JSON.stringify(b));
    assert.ok(b.alive > 0, b.kind + ' should survive idle player');
  }
  assert.equal(byKind.gloamling.jumped, true, 'gloamling should leap');
  assert.ok(byKind.bonecrow.movedY > 8, 'bonecrow should hover/fly');
  assert.ok(byKind.thornhound.movedX > 40, 'thornhound should chase');
  assert.ok(byKind.emberwisp.shot, 'emberwisp should fire an enemy orb');
  assert.ok(byKind.bellgolem.movedX > 40, 'bellgolem should advance');
  assert.ok(byKind.gloamling.hpLost + byKind.bonecrow.hpLost + byKind.thornhound.hpLost + byKind.emberwisp.hpLost > 0, 'monsters should be able to hurt the player');

  // ---------- melee kill finishes a single-monster trial ----------
  const result = JSON.parse(await c.evaluate(`JSON.stringify((()=>{const t=INK_BESTIARY;t.prepare();t.begin('thornhound',false);const g=t.game;g.paused=true;for(const e of g.enemies)e.spawnT=0;const e=g.enemies[0];g.enemies=[e];e.x=g.player.x+70;e.y=g.player.y;e.hp=6;g.player.attackCd=0;g.player.stamina=100;g.queue(0,true);let i=0;for(;i<40&&e.hp>0;i++)g.step(1/60);const hit={hp:e.hp,frames:i,state:t.state};for(let j=0;j<120&&t.state!=='over';j++)g.step(1/60);return {hit,state:t.state,title:document.querySelector('#overlay-content h1')?.textContent||'',overlay:!document.getElementById('overlay').hidden,defeat:document.querySelector('#overlay-content').classList.contains('defeat'),kills:g.stats.kills};})())`));
  assert.ok(result.hit.hp <= 0, 'J-style melee kills a low-health hound'); assert.equal(result.state, 'over'); assert.ok(result.title.includes('棘犬') && result.title.includes('已讨伐'), JSON.stringify(result)); assert.equal(result.overlay, true); assert.equal(result.defeat, false); assert.ok(result.kills >= 1);

  // ---------- defeat screen ----------
  const lost = JSON.parse(await c.evaluate(`JSON.stringify((()=>{const t=INK_BESTIARY;t.prepare();t.begin('bellgolem',false);const g=t.game;g.paused=true;g.player.invuln=0;g.damagePlayer(9999,1,{raw:true});g.step(1/60);const dying=t.state;for(let i=0;i<80&&t.state!=='over';i++)g.step(1/60);return {dying,state:t.state,title:document.querySelector('#overlay-content h1')?.textContent||'',defeat:document.querySelector('#overlay-content').classList.contains('defeat'),hp:g.player.hp};})())`));
  assert.equal(lost.dying, 'dying'); assert.equal(lost.state, 'over'); assert.equal(lost.title, '身殒'); assert.equal(lost.defeat, true); assert.equal(lost.hp, 0);

  // ---------- the full bestiary gauntlet advances through all five kinds in order ----------
  const run = JSON.parse(await c.evaluate(`JSON.stringify((()=>{
    const t=INK_BESTIARY;t.prepare();t.begin(null,true);const g=t.game;g.paused=true;
    const seen=[]; let mid=[];
    for(let r=0;r<5;r++){
      seen.push({round:t.round,type:g.enemies[0]?.type,n:g.enemies.length,state:t.state,label:document.getElementById('wave-label').textContent});
      for(const e of g.enemies){e.spawnT=0;g.hurtEnemy(e,9999,1,0,{noKnock:true});}
      g.step(1/60); mid.push(t.state);
      for(let i=0;i<70;i++)g.step(1/60);
      if(r<4) mid.push(t.state);
    }
    return {seen,mid,state:t.state,title:document.querySelector('#overlay-content h1')?.textContent||'',deaths:g.stats.deaths};
  })())`));
  assert.deepEqual(run.seen.map(s => s.type), MONSTERS.map(m => m.kind));
  assert.deepEqual(run.seen.map(s => s.n), MONSTERS.map(m => m.count));
  assert.ok(run.mid.includes('victoryWait')); assert.equal(run.state, 'over'); assert.equal(run.title, '群影退散'); assert.deepEqual(run.seen.map(s => s.state), Array(5).fill('running'));
  // result buttons are real controls too
  await c.evaluate(`document.querySelector('[data-action="back"]').click()`); await sleep(120);
  assert.equal(await c.evaluate('INK_BESTIARY.state'), 'ready'); assert.equal(await c.evaluate('document.querySelector("#overlay-content h1").textContent'), '怪物志');

  // ---------- a composed, honest screenshot of a live bellgolem round ----------
  await c.evaluate(`(()=>{const t=INK_BESTIARY;t.prepare();t.begin('bellgolem',false);t.game.paused=true;for(let i=0;i<190;i++)t.game.step(1/60);})()`);
  await sleep(320);
  await c.screenshot(snap('monsters-battle.png'));
  assert.equal(await c.evaluate('INK_BESTIARY.game.enemies[0].type'), 'bellgolem');
  assert.deepEqual(c.errors, []);
  console.log('Monsters browser OK: studio monster family, bestiary cards, real pointer/keyboard trial, 5 live AIs, melee victory, defeat, five-round gauntlet');
} finally {
  await c.close();
}
