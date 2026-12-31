import {launchChrome} from './cdp.mjs';
import assert from 'node:assert/strict';
const c=await launchChrome({width:1280,height:800});
try {
 await c.call('Page.navigate',{url:new URL('../index.html',import.meta.url).href});
 assert(await c.waitFor('!!window.INK_BATTLE'),JSON.stringify(c.errors));
 await c.screenshot('knight-start.png');
 await c.key('Enter','Enter',{vk:13});
 const run=fn=>c.evaluate(`(()=>{const a=INK_BATTLE,g=a.game,p=g.player,b=g.boss,step=n=>{while(n--)g.step(1/60)};return (${fn})();})()`);
 assert.equal(await run(()=>{
   g.paused=true; a.refs.banner.classList.remove('show');
   for(let i=0;i<300&&b.state!=='wind';i++)step(1);
   step(26);g.renderer.render(g,0);return b.move;
 }),'drag');
 await c.screenshot('knight.png');
 assert.equal(await run(()=>{
   step(20);g.inputQueue.dash=true;step(20);return p.hp;
 }),120);
 assert.equal(await run(()=>{step(1800);return a.state}),'over');
 await c.key('KeyR','r');
 assert.equal(await run(()=>{
   g.paused=true;a.refs.banner.classList.remove('show');step(120);g.hurtBoss(500);a.refs.banner.classList.remove('show');
   for(let i=0;i<300&&b.state!=='wind';i++)step(1);
   step(32);g.renderer.render(g,0);return b.move;
 }),'leap');
 await c.screenshot('knight-fire.png');
 assert.equal(await run(()=>{step(44);return b.waves.length}),2);
 console.log(await run(()=>{
   const seen=new Set();
   for(let i=0;i<600;i++){p.invuln=1;step(1);seen.add(b.move)}
   if(!seen.has('turn')||!seen.has('cleave'))throw Error([...seen]);
   g.hurtBoss(600);step(160);return [a.state,...seen];
 }));
 assert.equal(await run(()=>{document.querySelector('#encounter').value='eye';a.begin();return g.boss.def.name}),'蚀月之眼');
 assert.deepEqual(c.errors,[]);
}finally{await c.close()}
