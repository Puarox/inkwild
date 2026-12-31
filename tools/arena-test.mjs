import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchChrome, fileUrl } from './cdp.mjs';

// 用真实按键把玩家一路走到两边：验证旧空气墙已消失、现在被看得见的实心岩壁挡住。
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const shots = path.join(root, 'shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await launchChrome({ width: 1440, height: 900 });
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''));
  if (!ok) process.exitCode = 1;
}
function evaluate(expr) { return browser.evaluate(expr); }
function view() {
  return evaluate(`(()=>{const g=INK_BATTLE.game,p=g.player,b=g.boss,$=id=>document.getElementById(id);return {
    state:INK_BATTLE.state, paused:g.paused, x:p.x, y:p.y, vx:p.vx, vy:p.vy, onGround:p.onGround, w:p.w, h:p.h, hp:p.hp, dead:p.dead,
    arena:INK_BATTLE.arena, cam:{x:g.cam.x,y:g.cam.y}, boss:b?{x:b.x,y:b.y,phase:b.phase,state:b.state,hp:b.hp,r:b.r,attackCount:b.attackCount}:null,
    errors:0, overlayHidden:$('overlay').hidden, hudHidden:$('hud').hidden,bossBarHidden:$('boss-bar').hidden
  };})()`);
}
async function placePlayer(x) {
  await evaluate(`(()=>{const g=INK_BATTLE.game,p=g.player;p.x=${x};p.vx=0;p.vy=0;p.onGround=true;g.cam.x=${x};g.cam.y=p.y-20;g.snapCamera();})()`);
  await sleep(120);
}
async function quietBoss() {
  await evaluate(`(()=>{const g=INK_BATTLE.game;g.player.invuln=99999;g.player.hp=g.player.maxHp;g.projectiles=[];g.enemies=[];g.boss.state='recover';g.boss.stateT=99999;g.boss.attackCd=99999;g.boss.rainCd=99999;})()`);
  await sleep(80);
}
try {
  await browser.call('Page.navigate', { url: fileUrl(path.join(root, 'inkwild', 'index.html')) });
  check('页面就绪', await browser.waitFor('!!(window.INK_BATTLE && INK_BATTLE.game && INK_BATTLE.game.world && INK_BATTLE.game.active)', 12000));
  await sleep(500);
  let s = await view();
  const a = s.arena, TS = 32, campY = 41;
  check('战场已扩宽：约 85 格（2720px），是旧 26 格（832px）的 3.27 倍', Math.abs((a.right - a.left) - 2720) < 0.01 && a.right - a.left >= 2500, { left: a.left, right: a.right, width: a.right - a.left, oldWidth: 832, ratio: +((a.right - a.left) / 832).toFixed(2) });
  check('出生点在新战场正中，左右各 1360px', Math.abs((a.left + a.right) / 2 - a.centerX) < 0.01 && Math.abs(a.centerX - a.left - 1360) < 0.01, { centerX: a.centerX, leftSpan: a.centerX - a.left, rightSpan: a.right - a.centerX });
  const geo = await evaluate(`(()=>{const g=INK_BATTLE.game,w=g.world,TS=IW.TS,a=INK_BATTLE.arena;const l=a.left/TS,r=a.right/TS;const names=id=>Object.keys(IW.TILE).find(k=>IW.TILE[k]===id);let walls=[];for(const [x,side] of [[l-1,'left'],[r,'right']]){let ids=[];for(let k=0;k<7;k++)ids.push(names(w.tiles[(w.campY-1-k)*IW.W+x]));walls.push({side,x,ids});}let flat=true, solids=0;for(let x=l;x<r;x++){if(g.getTile(x,w.campY)!==IW.TILE.GRASS||w.sy[x]!==w.campY)flat=false;if(g.isSolid(x,w.campY-1))solids++;}return {walls,flat,solids,campFire:names(w.tiles[(w.campY-1)*IW.W+104]),chest:names(w.tiles[(w.campY-1)*IW.W+108]),torches:[99,112,65,84,124,143].map(x=>names(w.tiles[(w.campY-1)*IW.W+x])),cliffCols:Array.from({length:8},(_,i)=>[54+i,147+i].map(x=>{let top=w.campY-1;while(top>0&&g.isSolid(x,top-1))top--;return [x,w.campY-top];}))};})()`);
  check('两端是至少 6 格高的实心岩壁（脚下六格无缺口）', geo.walls.every(w => w.ids.length === 7 && w.ids.slice(0, 6).every(x => x === 'STONE' || x === 'DIRT' || x === 'GRASS') && w.ids[6] === 'AIR'), geo.walls);
  check('谷内 84 列地面完全铺平、没有残留树木或坑洞', geo.flat && geo.solids === 0, { flat: geo.flat, solidCellsJustAboveGround: geo.solids, widthTiles: a.right / TS - a.left / TS });
  check('原营火、木箱与原火把保留，扩出的营地两侧添了火把', geo.campFire === 'CAMPFIRE' && geo.chest === 'CHEST' && geo.torches.every(x => x === 'TORCH'), { campFire: geo.campFire, chest: geo.chest, torches: geo.torches });
  const innerCliffs = [geo.cliffCols[7][0][1], geo.cliffCols[0][1][1]];
  check('与地面相接的两侧内崖各有 6 格，最高峰 13 格', innerCliffs.every(h => h >= 6) && geo.cliffCols.every(p => p[0][1] <= 13 && p[1][1] <= 12) && Math.max(...geo.cliffCols.flat().map(p => p[1])) === 13, { innerCliffs, heights: geo.cliffCols });

  // 开始并在不受到攻击干扰的情况下测试行走边界（只锁 Boss 的 AI 计时器，玩家完全由真实按键驱动）。
  const btn = await evaluate(`(()=>{const r=document.getElementById('start-btn').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];})()`);
  await browser.click(btn[0], btn[1]);
  await sleep(350);
  await quietBoss();

  const leftLimit = a.left + s.w / 2, rightLimit = a.right - s.w / 2;
  await placePlayer(3000);
  await browser.keyDown('KeyA', 'a', { vk: 65 });
  await browser.waitFor('INK_BATTLE.game.player.x < 1996', 6000);
  await sleep(450);
  s = await view();
  await browser.keyUp('KeyA', 'a', { vk: 65 });
  check('按住 A 能越过旧左墙（x=2960），直达新战场左缘', s.x < 1996 && s.x > 1993.9, { stoppedX: s.x, oldWallX: 2960, expectedCollisionCenter: leftLimit });
  check('在左缘是被实心岩壁的碰撞挡住，而不是坐标硬夹', Math.abs(s.x - leftLimit) < 0.6 && s.vx === 0 && await evaluate(`INK_BATTLE.game.isSolidAtWorld(INK_BATTLE.game.player.x - INK_BATTLE.game.player.w / 2 - 2, INK_BATTLE.game.player.y - 12)`), { x: s.x, stopLine: leftLimit, vx: s.vx });
  check('玩家贴墙时脚下有地、没有掉出地图', s.onGround === true && s.y > 1200 && s.y < 1320 && s.dead === false, { y: s.y, onGround: s.onGround });

  // 真实画面：左崖壁 + Boss + HUD。
  await evaluate(`(()=>{const g=INK_BATTLE.game,b=g.boss;b.state='idle';b.stateT=0;b.x=g.player.x+310;b.y=g.player.y-165;b.attackCd=99999;b.rainCd=99999;})()`);
  await sleep(650);
  await browser.screenshot(path.join(shots, 'arena-left.png'));
  check('左缘实机画面无脚本错误', browser.errors.length === 0, browser.errors.slice(0, 3));
  await quietBoss();

  // 旧右墙在 x=3792：从 3600 向右走，确认真实按键可越过。
  await placePlayer(3600);
  await browser.keyDown('KeyD', 'd', { vk: 68 });
  const crossedOld = await browser.waitFor('INK_BATTLE.game.player.x > 3900', 2400);
  await browser.keyUp('KeyD', 'd', { vk: 68 });
  s = await view();
  check('按住 D 能越过旧右墙（x=3792），新战场不再中途夹停', crossedOld && s.x > 3900, { x: s.x, oldWallX: 3792 });

  await placePlayer(4380);
  await browser.keyDown('KeyD', 'd', { vk: 68 });
  await browser.waitFor('INK_BATTLE.game.player.x > 4693', 2500);
  await sleep(400);
  s = await view();
  check('一路向右在新岩壁前停下', s.x < 4694.05 && s.x > 4693.5, { stoppedX: s.x, expectedCollisionCenter: rightLimit });
  check('右缘同样由实心岩壁碰撞拦下', Math.abs(s.x - rightLimit) < 0.6 && s.vx === 0 && await evaluate(`INK_BATTLE.game.isSolidAtWorld(INK_BATTLE.game.player.x + INK_BATTLE.game.player.w / 2 + 2, INK_BATTLE.game.player.y - 12)`), { x: s.x, stopLine: rightLimit, vx: s.vx });

  // 真实画面：右崖壁 + Boss + HUD。
  await evaluate(`(()=>{const g=INK_BATTLE.game,b=g.boss;b.state='idle';b.stateT=0;b.x=g.player.x-310;b.y=g.player.y-165;b.attackCd=99999;b.rainCd=99999;})()`);
  await sleep(650);
  await browser.screenshot(path.join(shots, 'arena-right.png'));
  await quietBoss();
  await browser.keyDown('KeyD', 'd', { vk: 68 });
  await sleep(150);

  // 在崖边反复跳 + 冲刺，确认真实岩壁翻不过去。
  let maxX = -Infinity;
  for (let i = 0; i < 22; i++) {
    await browser.key('Space', ' ', { vk: 32, hold: 90 });
    if (i % 3 === 0) await browser.key('ShiftLeft', 'Shift', { vk: 16, hold: 45 });
    await sleep(70);
    const x = await evaluate('INK_BATTLE.game.player.x');
    if (x > maxX) maxX = x;
  }
  await browser.keyUp('KeyD', 'd', { vk: 68 });
  await sleep(180);
  s = await view();
  check('贴崖反复起跳+冲刺也翻不出去，最大 x 不越界', maxX <= rightLimit + 0.4 && s.x <= rightLimit + 0.4 && s.dead === false, { maxX, rightLimit, finalX: s.x, finalY: s.y });

  // 会飞的首领仍被留在谷内（这不再是玩家的空气墙）。
  await evaluate(`(()=>{const g=INK_BATTLE.game,b=g.boss; b.state='recover';b.stateT=9999;b.x=0;})()`);
  await sleep(150);
  const bx = await evaluate(`(()=>{const b=INK_BATTLE.game.boss;return {left:b.x,expectedLeft:INK_BATTLE.arena.left+b.r};})()`);
  await evaluate(`INK_BATTLE.game.boss.x=99999`);
  await sleep(150);
  const bx2 = await evaluate(`(()=>{const b=INK_BATTLE.game.boss;return {right:b.x,expectedRight:INK_BATTLE.arena.right-b.r};})()`);
  check('Boss 活动范围同步扩展到新边界，不会飞出山谷', Math.abs(bx.left - bx.expectedLeft) < 1 && Math.abs(bx2.right - bx2.expectedRight) < 1, { ...bx, ...bx2 });
  await sleep(250);
  check('扩图测试全程无未捕获脚本错误', browser.errors.length === 0, browser.errors.slice(0, 5));

  const report = { when: new Date().toISOString(), passed: results.filter(x => x.ok).length, failed: results.filter(x => !x.ok).map(x => x.name), results, errors: browser.errors };
  fs.writeFileSync(path.join(shots, 'arena-report.json'), JSON.stringify(report, null, 2));
  console.log('\nSUMMARY', report.passed + '/' + results.length, 'passed;', report.failed.length ? 'FAILED: ' + report.failed.join(' | ') : 'all good');
} catch (err) {
  console.error('TEST CRASH', err && err.stack || err);
  console.log('browser errors:', JSON.stringify(browser.errors.slice(-5)));
  try { await browser.screenshot(path.join(shots, 'arena-error.png')); } catch {}
  process.exitCode = 1;
} finally { await browser.close(); }
