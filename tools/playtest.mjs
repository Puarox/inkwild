import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchChrome, fileUrl } from './cdp.mjs';

// 实际打开页面、发键鼠事件、走完三阶段与胜败重开。截图写入 shots/。
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const shots = path.join(root, 'shots');
const page = path.join(root, 'inkwild', 'index.html');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await launchChrome({ width: 1440, height: 900 });
const failures = [];
const results = [];
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail });
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''));
  if (!cond) failures.push(name);
}
function evaluate(expression) { return browser.evaluate(expression); }
function state() {
  return evaluate(`(() => { const g = INK_BATTLE.game, b = g.boss, p = g.player, $ = id => document.getElementById(id);
    return { battle: INK_BATTLE.state, paused: g.paused, elapsed: INK_BATTLE.elapsed, hp: p.hp, maxHp: p.maxHp, dead: p.dead,
      px: p.x, py: p.y, onGround: p.onGround, sel: g.sel, items: g.hotbar.slice(0,4).map(x => x && x.id),
      boss: b ? { phase: b.phase, state: b.state, hp: b.hp, maxHp: b.maxHp, x: b.x, y: b.y, attackCount: b.attackCount, stateT: b.stateT } : null,
      enemies: g.enemies.filter(e => !e.dead).map(e => e.type), projectiles: g.projectiles.map(p => p.kind + ':' + p.owner),
      flags: { defeated: g.flags.bossDefeated }, arrows: g.countItem('arrow'), berries: g.countItem('berry'),
      overlayHidden: $('overlay').hidden, hudHidden: $('hud').hidden, bossBarHidden: $('boss-bar').hidden,
      hpText: $('hp-text').textContent, bossPhase: $('boss-phase').textContent, topPhase: $('enemy-count').textContent,
      resultTitle: $('overlay-content').querySelector('h1') ? $('overlay-content').querySelector('h1').textContent : '',
      selected: [...document.querySelectorAll('.weapon')].map(x => x.classList.contains('selected')),
      banner: $('wave-banner').className, wbTitle: $('wb-title').textContent,
      focus: document.activeElement && (document.activeElement.id || document.activeElement.getAttribute('data-action')) };
  })()`);
}
function pointAtBoss() {
  return evaluate(`(() => { const g = INK_BATTLE.game, b = g.boss, r = document.getElementById('game').getBoundingClientRect();
    return { x: r.left + (b.x - g.cam.x + g.vw) * g.pxScale / 2, y: r.top + (b.y - g.cam.y + g.vh) * g.pxScale / 2, bx: b.x, by: b.y, cx: g.cam.x, cy: g.cam.y };
  })()`);
}
async function aimAndHold(ms, shotFile) {
  // 持续把鼠标跟随 Boss 当前位置（真实玩家也会跟着移动的目标准星）
  let pt = await pointAtBoss();
  await browser.mouseMove(pt.x, pt.y);
  await sleep(60);
  pt = await pointAtBoss();
  await browser.mouseMove(pt.x, pt.y);
  await browser.mouseDown(pt.x, pt.y);
  let shot = false;
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(60);
    pt = await pointAtBoss();
    await browser.mouseMove(pt.x, pt.y);
    if (shotFile && !shot && Date.now() - t0 > 100) {
      await browser.screenshot(path.join(shots, shotFile));
      shot = true;
    }
  }
  await browser.mouseUp(pt.x, pt.y);
  await sleep(150);
}
/** 把 Boss 停在某个位置，方便用真实输入验证每件武器都能命中。 */
async function stageBoss(offsetX, offsetY) {
  return evaluate(`(() => { const g = INK_BATTLE.game, b = g.boss, p = g.player;
    g.projectiles = []; g.player.attackCd = 0; g.player.invuln = 999; g.player.vx = 0;
    b.state = 'recover'; b.stateT = 999; b.attackCd = 999; b.rainCd = 999;
    b.x = p.x + (${offsetX}); b.y = p.y + (${offsetY});
    return { x: b.x, y: b.y, state: b.state, hp: b.hp };
  })()`);
}

try {
  const errorsAt = label => console.log('errors[' + label + ']:', JSON.stringify(browser.errors.slice(-6)));
  await browser.call('Page.navigate', { url: fileUrl(page) });
  check('页面加载并建立 Game', await browser.waitFor('!!(window.INK_BATTLE && INK_BATTLE.game && INK_BATTLE.game.world && INK_BATTLE.game.active)', 12000));
  await sleep(700);
  let s = await state();
  check('开始页为暂停的 ready 状态', s.battle === 'ready' && s.paused === true, { battle: s.battle, paused: s.paused });
  check('开始前没有 Boss、满血 200、四把武器', s.boss === null && s.hp === 200 && s.maxHp === 200 && s.items.join(',') === 'wood_sword,wood_bow,moon_staff,crystal_blade', { hp: s.hp, items: s.items });
  check('开始遮罩可见、HUD 隐藏', s.overlayHidden === false && s.hudHidden === true, { overlayHidden: s.overlayHidden, hudHidden: s.hudHidden });
  check('页面加载无脚本错误', browser.errors.length === 0, browser.errors.slice(0, 3));
  await browser.screenshot(path.join(shots, 'battle-start.png'));

  // ---- 用真实鼠标点击开始按钮
  const btn = await evaluate(`(() => { const r = document.getElementById('start-btn').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await browser.click(btn[0], btn[1]);
  await sleep(450);
  s = await state();
  check('点击后立即进入 running，Boss 为 720HP 第一阶段', s.battle === 'running' && s.paused === false && s.boss && s.boss.hp === 720 && s.boss.phase === 1, { battle: s.battle, boss: s.boss });
  check('战斗 HUD 出现、开始遮罩隐藏', s.hudHidden === false && s.overlayHidden === true && s.bossBarHidden === false, { hud: s.hudHidden, overlay: s.overlayHidden, bossBar: s.bossBarHidden });
  check('没有波次小怪（Boss 开场时场上敌人为 0）', s.enemies.length === 0, s.enemies);
  check('武器条默认选中木剑', s.selected.join(',') === 'true,false,false,false' && s.sel === 0, s.selected);

  // ---- 放手让 Boss 完成入场、发动第一次攻击
  await browser.waitFor(`(()=>{const g=INK_BATTLE.game;return g.boss && g.boss.state==='telegraph';})()`, 5000);
  await browser.screenshot(path.join(shots, 'battle-phase1.png'));
  check('Boss 完成入场并开始攻击', await browser.waitFor(`(()=>{const g=INK_BATTLE.game;return g.boss && g.boss.attackCount>=1 && g.player.hp<g.player.maxHp;})()`, 4200));
  s = await state();
  check('Boss 的攻击确实会伤害站桩的玩家', s.hp < 200 && s.battle === 'running', { hp: s.hp, bossState: s.boss && s.boss.state, attackCount: s.boss && s.boss.attackCount });
  check('第一相 HUD 文案正确', s.bossPhase === '一相 · 凝视' && s.topPhase === '第 1 / 3 相' && s.hpText === s.hp + ' / 200', { bossPhase: s.bossPhase, topPhase: s.topPhase, hpText: s.hpText });
  errorsAt('live phase 1');

  // ---- 真实键盘：移动、跳跃、冲刺、切换武器、回血
  await evaluate(`(() => { const g = INK_BATTLE.game; g.boss.attackCd = 999; g.boss.state = 'recover'; g.boss.stateT = 1; g.player.invuln = 20; g.player.hp = 100; g.player.attackCd = 0; g.player.vx = 0; })()`);
  await sleep(80);
  let before = await state();
  await browser.keyDown('KeyD', 'd', { vk: 68 }); await sleep(480); await browser.keyUp('KeyD', 'd', { vk: 68 }); await sleep(80);
  s = await state();
  check('按住 D 实际向右移动', s.px > before.px + 35, { from: before.px, to: s.px });
  await browser.keyDown('Space', ' ', { vk: 32 }); await sleep(130);
  let air = await state();
  await browser.keyUp('Space', ' ', { vk: 32 });
  check('空格实际起跳（离地且 vy < 0）', air.onGround === false && air.py < s.py, { pyBefore: s.py, pyAir: air.py, onGround: air.onGround });
  await sleep(900);
  await browser.keyDown('KeyD', 'd', { vk: 68 }); await sleep(80);
  const beforeDash = await state();
  await browser.key('ShiftLeft', 'Shift', { vk: 16, hold: 70 }); await sleep(30);
  s = await state();
  await browser.keyUp('KeyD', 'd', { vk: 68 });
  check('Shift 实际触发冲刺（dashCd 生效且向前位移）', s.px > beforeDash.px + 20, { before: beforeDash.px, after: s.px });
  await sleep(250);
  const hpBeforeHeal = (await state()).hp;
  await browser.key('KeyQ', 'q', { vk: 81 });
  await sleep(120);
  s = await state();
  check('Q 实际喝白莓回血并消耗 1 颗', s.hp > hpBeforeHeal && s.berries === 29, { hpBeforeHeal, hp: s.hp, berries: s.berries });
  await browser.key('Digit3', '3', { vk: 51 }); await sleep(100);
  s = await state();
  check('数字键 3 实际选中月晶杖', s.sel === 2 && s.selected.join(',') === 'false,false,true,false', { sel: s.sel, selected: s.selected });
  errorsAt('controls');

  // ---- 四件武器分别用真实鼠标输入攻击站定的 Boss
  let w = await stageBoss(55, -20);
  await browser.key('Digit1', '1', { vk: 49 }); await sleep(80);
  let hp0 = (await state()).boss.hp;
  await aimAndHold(120);
  s = await state();
  check('1 木剑：点击命中 Boss 并扣血', s.boss && s.boss.hp < hp0, { before: hp0, after: s.boss && s.boss.hp });

  w = await stageBoss(240, -100);
  await browser.key('Digit2', '2', { vk: 50 }); await sleep(80);
  let arrowsBefore = (await state()).arrows; hp0 = (await state()).boss.hp;
  await aimAndHold(1250);
  s = await state();
  check('2 短弓：实际射箭、消耗墨箭并伤害 Boss', s.boss && s.boss.hp < hp0 && s.arrows < arrowsBefore - 0, { arrowsBefore, arrowsAfter: s.arrows, before: hp0, after: s.boss && s.boss.hp });

  w = await stageBoss(260, -100);
  await browser.key('Digit3', '3', { vk: 51 }); await sleep(80);
  hp0 = (await state()).boss.hp;
  await aimAndHold(620, 'battle-weapons.png');
  s = await state();
  check('3 月晶杖：真实输入发射法球并伤害 Boss', s.boss && s.boss.hp < hp0 && s.sel === 2, { before: hp0, after: s.boss && s.boss.hp });

  w = await stageBoss(180, -60);
  await browser.key('Digit4', '4', { vk: 52 }); await sleep(80);
  hp0 = (await state()).boss.hp;
  await aimAndHold(560);
  s = await state();
  check('4 月刃：真实输入发出剑气并伤害 Boss', s.boss && s.boss.hp < hp0 && s.sel === 3, { before: hp0, after: s.boss && s.boss.hp });
  check('真实输出后 Boss 仍为第一阶段', s.boss && s.boss.phase === 1, s.boss && s.boss.phase);
  errorsAt('weapons');

  // ---- 第二阶段：把血量打到 60% 阈值以内，检查切换演出、召唤与 HUD
  await evaluate(`(() => { const g = INK_BATTLE.game, b = g.boss; b.state = 'recover'; b.stateT = 5; b.hp = Math.min(b.hp, 720); g.hurtBoss(Math.max(1, b.hp - 425), 1, 0, false); })()`);
  await sleep(220);
  s = await state();
  check('Boss 血量过 60% 进入第二相并咆哮', s.boss && s.boss.phase === 2 && s.boss.state === 'roar', { phase: s.boss && s.boss.phase, state: s.boss && s.boss.state, hp: s.boss && s.boss.hp });
  check('第二相 HUD 与横幅正确', s.bossPhase === '二相 · 裂瞳' && s.topPhase === '第 2 / 3 相' && s.wbTitle === '二相 · 裂瞳' && /boss/.test(s.banner), { bossPhase: s.bossPhase, topPhase: s.topPhase, banner: s.banner, title: s.wbTitle });
  check('Boss 机制生成 2 只飞瞳（非波次小怪）', s.enemies.filter(x => x === 'eyeling').length === 2, s.enemies);
  await browser.screenshot(path.join(shots, 'battle-phase2.png'));
  await browser.waitFor(`(()=>{const b=INK_BATTLE.game.boss;return b && b.state==='idle';})()`, 2500);
  await sleep(250);
  errorsAt('phase 2');

  // ---- 第三阶段：25% 阈值以内，检查天降落墨
  await evaluate(`(() => { const g = INK_BATTLE.game, b = g.boss; g.player.hp = 200; g.hurtBoss(Math.max(1, b.hp - 170), 1, 0, false); })()`);
  await sleep(220);
  s = await state();
  check('Boss 血量过 25% 进入第三相并咆哮', s.boss && s.boss.phase === 3 && s.boss.state === 'roar', { phase: s.boss && s.boss.phase, state: s.boss && s.boss.state, hp: s.boss && s.boss.hp });
  check('第三相 HUD 与横幅正确', s.bossPhase === '三相 · 蚀月' && s.topPhase === '第 3 / 3 相' && s.wbTitle === '三相 · 蚀月', { bossPhase: s.bossPhase, topPhase: s.topPhase, wbTitle: s.wbTitle });
  check('第三相又生成 2 只飞瞳', s.enemies.filter(x => x === 'eyeling').length === 4, s.enemies);
  await browser.screenshot(path.join(shots, 'battle-phase3.png'));
  check('第三相实际释放落墨雨', await browser.waitFor(`INK_BATTLE.game.projectiles.some(p=>p.kind==='rain')`, 4200));
  await browser.screenshot(path.join(shots, 'battle-phase3-rain.png'));
  errorsAt('phase 3');

  // ---- 击杀：2.4 秒破晓演出 → 胜利结算
  await evaluate(`(() => { const g = INK_BATTLE.game, b = g.boss; g.player.invuln = 50; g.player.hp = 180; g.hurtBoss(b.hp + 5, 1, 0, false); })()`);
  check('击杀后 Boss 清场并标记 bossDefeated', await browser.waitFor(`(()=>{const g=INK_BATTLE.game;return g.flags.bossDefeated && !g.boss && INK_BATTLE.state==='victoryWait';})()`, 1000));
  check('胜利结算在破晓演出后出现', await browser.waitFor(`INK_BATTLE.state==='over' && !document.getElementById('overlay').hidden`, 4500));
  await sleep(250);
  s = await state();
  const victoryCopy = await evaluate(`document.getElementById('overlay-content').innerText`);
  check('胜利遮罩是“破晓”，显示 3/3 阶段与重开按钮', s.resultTitle === '破晓' && /DAYBREAK/.test(victoryCopy) && /3 \/ 3/.test(victoryCopy) && /再战一次/.test(victoryCopy), { title: s.resultTitle, focus: s.focus });
  check('胜利后暂停、Boss 血条隐藏、HUD 阶段为试炼结束', s.paused === true && s.bossBarHidden === true && s.topPhase === '试炼结束', { paused: s.paused, bossBarHidden: s.bossBarHidden, topPhase: s.topPhase });
  await browser.screenshot(path.join(shots, 'battle-victory.png'));
  errorsAt('victory');

  // ---- 点击“再战一次”重开
  const retryBtn = await evaluate(`(() => { const r = document.querySelector('#overlay-content [data-action="retry"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await browser.click(retryBtn[0], retryBtn[1]); await sleep(400);
  s = await state();
  check('点击再战一次：重置 200HP、720HP 三阶段 Boss、四武器', s.battle === 'running' && s.hp === 200 && s.boss && s.boss.hp === 720 && s.boss.phase === 1 && s.enemies.length === 0 && s.overlayHidden === true && s.hudHidden === false, { battle: s.battle, hp: s.hp, boss: s.boss, enemies: s.enemies });
  check('重开清除上一局旗标与物品', s.flags.defeated === false && s.berries === 30 && s.arrows === 999, { flags: s.flags, berries: s.berries, arrows: s.arrows });
  check('重开后 Boss 重新开始入场', s.boss.state === 'intro' && s.selected.join(',') === 'true,false,false,false', { state: s.boss.state, selected: s.selected });
  errorsAt('retry victory');

  // ---- 失败：实际由 damagePlayer 击杀 → 1.1 秒败北结算
  await sleep(500);
  await evaluate(`INK_BATTLE.game.damagePlayer(999, 1, { raw: true, noKnock: true })`);
  check('玩家死亡进入 dying 并清理 Boss', await browser.waitFor(`INK_BATTLE.state==='dying' && !INK_BATTLE.game.boss`, 1000));
  check('败北结算出现', await browser.waitFor(`INK_BATTLE.state==='over' && !document.getElementById('overlay').hidden`, 3200));
  await sleep(250);
  s = await state();
  const defeatCopy = await evaluate(`document.getElementById('overlay-content').innerText`);
  check('失败遮罩是“败北”，显示到达阶段与坚持时间', s.resultTitle === '败北' && /DEFEAT/.test(defeatCopy) && /到达阶段/.test(defeatCopy) && /坚持时间/.test(defeatCopy) && /Boss 剩余生命/.test(defeatCopy), { title: s.resultTitle });
  check('失败后暂停、重开按钮获得焦点', s.paused === true && s.focus === 'retry' && s.hudHidden === false, { paused: s.paused, focus: s.focus });
  await browser.screenshot(path.join(shots, 'battle-defeat.png'));
  errorsAt('defeat');

  // ---- Enter 重开并验证 1280x720 布局
  await browser.key('Enter', 'Enter', { vk: 13 }); await sleep(420);
  s = await state();
  check('败北后按 Enter 也能立刻重开', s.battle === 'running' && s.boss && s.boss.hp === 720 && s.hp === 200 && s.overlayHidden === true, { battle: s.battle, hp: s.hp, boss: s.boss && { hp: s.boss.hp, state: s.boss.state } });
  await browser.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  await browser.screenshot(path.join(shots, 'battle-1280x720.png'));
  const layout = await evaluate(`(() => { const ids=['hud','boss-bar','weapon-strip','toast','wave-banner']; const out={inner:[innerWidth,innerHeight], vw:INK_BATTLE.game.vw, vh:INK_BATTLE.game.vh, pxScale:INK_BATTLE.game.pxScale}; for(const id of ids){const r=document.getElementById(id).getBoundingClientRect();out[id]=[r.left,r.top,r.right,r.bottom];} return out; })()`);
  check('1280x720 下渲染分辨率随窗口更新且 HUD 在视口内', layout.inner[0] === 1280 && layout.pxScale === 2 && layout.vw === 640 && layout['boss-bar'][0] >= 0 && layout['boss-bar'][2] <= 1280 && layout['weapon-strip'][0] >= 0 && layout['weapon-strip'][2] <= 1280 && layout['weapon-strip'][3] <= 720, layout);
  check('1280x720 下阶段横幅不遮挡 Boss 血条', layout['wave-banner'][1] >= layout['boss-bar'][3], { bannerTop: layout['wave-banner'][1], bossBarBottom: layout['boss-bar'][3] });
  errorsAt('layout');

  await sleep(1500);
  check('全流程无未捕获脚本错误', browser.errors.length === 0, browser.errors.slice(0, 5));
  const report = { when: new Date().toISOString(), passed: results.filter(r => r.ok).length, failed: failures, results, consoleLogs: browser.consoleLogs.slice(-20) };
  fs.writeFileSync(path.join(shots, 'playtest-report.json'), JSON.stringify(report, null, 2));
  console.log('\nSUMMARY', report.passed + '/' + results.length, 'passed;', failures.length ? 'FAILED: ' + failures.join(' | ') : 'all good');
} catch (err) {
  console.error('TEST CRASH', err && err.stack || err);
  console.log('browser errors:', JSON.stringify(browser.errors.slice(-10)));
  console.log('browser logs:', JSON.stringify(browser.consoleLogs.slice(-20)));
  try { await browser.screenshot(path.join(shots, 'battle-error.png')); } catch {}
  process.exitCode = 1;
} finally {
  await browser.close();
}
