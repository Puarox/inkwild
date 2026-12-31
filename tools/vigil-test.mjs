import {launchChrome} from './cdp.mjs';
import assert from 'node:assert/strict';
const c=await launchChrome({width:1280,height:800});
try {
 await c.call('Page.navigate',{url:new URL('../index.html',import.meta.url).href});
 assert(await c.waitFor('!!window.INK_BATTLE'),JSON.stringify(c.errors));
 await c.evaluate("document.getElementById('encounter').value='eye';document.getElementById('encounter').onchange()");
 await c.screenshot('vigil-start.png');
 await c.key('Enter','Enter',{vk:13});
 const run=fn=>c.evaluate(`(()=>{const a=INK_BATTLE,g=a.game,p=g.player,b=g.boss,step=n=>{while(n--)g.step(1/60)};return (${fn})();})()`);
 console.log(await run(()=>{g.paused=true;while(b.state!=='telegraph'||b.stateT>.20)step(1);a.refs.banner.classList.remove('show');a.refs.toast.hidden=true;g.renderer.render(g,0);return [a.state,b.state,p.hp]}));
 await c.screenshot('vigil-play.png');
 assert.equal(await run(()=>{step(1800);return a.state}),'over');
 await c.key('KeyR','r');
 console.log(await run(()=>{g.paused=true;step(120);p.hp=50;g.quickHeal();step(58);if(p.hp!==98||p.flasks!==2)throw Error('heal');g.inputQueue.dash=true;step(1);if(!p.dashInvuln||p.stamina!==72)throw Error('roll');step(40);b.x=p.x+55;b.y=p.y-30;b.state='recover';b.stateT=2;g.queue(3,true);step(5);if(b.hp!==720)throw Error('early');step(18);if(b.hp>=720)throw Error('miss');const hp=b.hp;g.hurtBoss(300,1,0);step(65);if(b.phase!==2)throw Error('phase');g.hurtBoss(200,1,0);step(65);if(b.phase!==3)throw Error('phase3');g.hurtBoss(300,1,0);step(160);if(a.state!=='over'||!g.flags.bossDefeated)throw Error('victory');return {hp,win:true}}));
 assert.deepEqual(c.errors,[]);
} finally {await c.close()}
