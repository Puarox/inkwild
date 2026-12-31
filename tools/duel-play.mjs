import { launchChrome } from './cdp.mjs';
import assert from 'node:assert/strict';
const c = await launchChrome();
try {
  await c.call('Page.navigate',{url:new URL('../index.html',import.meta.url).href});
  assert(await c.waitFor('!!window.INK_BATTLE'));
  const result = await c.evaluate(`(() => {
    const a=INK_BATTLE, g=a.game;
    a.begin();
    const p=g.player, b=g.boss;
    const key=code=>g.onKeyDown({code,preventDefault(){}});
    let rolls=0, hits=0;
    for(let i=0;i<60*150 && a.state==='running';i++) {
      const dx=b.x-p.x,d=Math.abs(dx),toward=dx>0?'KeyD':'KeyA';
      g.keys.clear();
      if(b.state==='wind' && b.stateT<.065 && !p.dashCd && !p.dashTime){
        key(toward);key('ShiftLeft');rolls++;
      } else if(b.state==='recover' || b.state==='walk' || b.state==='wind') {
        if(d>64 && !p.dashTime) key(toward);
        if(d<121 && !p.attackCd && !p.dashTime && p.stamina>=61 && b.state==='recover' && b.stateT>.44){
          key('KeyK');hits++;
        }
      }
      g.step(1/60);
    }
    return {victory:g.flags.bossDefeated,hp:p.hp,boss:b.hp,seconds:a.elapsed,rolls,hits};
  })()`);
  console.log(result);assert(result.victory);assert.deepEqual(c.errors,[]);
} finally { await c.close(); }
