import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, fileUrl } from './cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const shots = path.join(root, 'shots');
const page = path.join(root, 'inkwild', 'index.html');
const browser = await launchChrome({ width: 1440, height: 900 });
try {
  await browser.call('Page.navigate', { url: fileUrl(page) });
  const ready = await browser.waitFor('!!(window.INK_BATTLE && window.INK_BATTLE.game && window.INK_BATTLE.game.world && window.INK_BATTLE.game.active)', 12000);
  console.log('ready:', ready);
  await new Promise(r => setTimeout(r, 800));
  console.log('pre-start:', await browser.evaluate(`JSON.stringify({state: INK_BATTLE.state, paused: INK_BATTLE.game.paused, boss: !!INK_BATTLE.game.boss, hp: INK_BATTLE.game.player.hp, max: INK_BATTLE.game.player.maxHp, vw: INK_BATTLE.game.vw, vh: INK_BATTLE.game.vh, px: Math.round(INK_BATTLE.game.player.x), py: Math.round(INK_BATTLE.game.player.y), arena: [INK_BATTLE.arena.left, INK_BATTLE.arena.right, INK_BATTLE.arena.groundY]})`));
  await browser.screenshot(path.join(shots, 'battle-start.png'));
  console.log('errors before start:', JSON.stringify(browser.errors.slice(0, 5)));
  console.log('logs:', JSON.stringify(browser.consoleLogs.slice(0, 10)));

  const btn = await browser.evaluate(`(() => { const r = document.getElementById('start-btn').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; })()`);
  console.log('start button at', btn);
  await browser.click(btn[0], btn[1]);
  await new Promise(r => setTimeout(r, 400));
  console.log('post-click:', await browser.evaluate(`JSON.stringify({state: INK_BATTLE.state, paused: INK_BATTLE.game.paused, boss: INK_BATTLE.game.boss && {phase: INK_BATTLE.game.boss.phase, state: INK_BATTLE.game.boss.state, hp: INK_BATTLE.game.boss.hp, x: Math.round(INK_BATTLE.game.boss.x), y: Math.round(INK_BATTLE.game.boss.y)}, enemies: INK_BATTLE.game.enemies.length, overlay: document.getElementById('overlay').hidden, hud: document.getElementById('hud').hidden, hp: INK_BATTLE.game.player.hp})`));
  await new Promise(r => setTimeout(r, 2300));
  console.log('after intro:', await browser.evaluate(`JSON.stringify({state: INK_BATTLE.state, boss: INK_BATTLE.game.boss && {phase: INK_BATTLE.game.boss.phase, state: INK_BATTLE.game.boss.state, hp: INK_BATTLE.game.boss.hp, attackCd: +INK_BATTLE.game.boss.attackCd.toFixed(2), x: Math.round(INK_BATTLE.game.boss.x), y: Math.round(INK_BATTLE.game.boss.y)}, hp: INK_BATTLE.game.player.hp, px: Math.round(INK_BATTLE.game.player.x), py: Math.round(INK_BATTLE.game.player.y), onGround: INK_BATTLE.game.player.onGround, time: Math.round(INK_BATTLE.game.time), banner: document.getElementById('wave-banner').className, bossBar: document.getElementById('boss-bar').hidden, bossPhase: document.getElementById('boss-phase').textContent})`));
  await browser.screenshot(path.join(shots, 'battle-boss.png'));
  console.log('errors so far:', JSON.stringify(browser.errors.slice(0, 10)));
  console.log('logs tail:', JSON.stringify(browser.consoleLogs.slice(-10)));
} catch (err) {
  console.error('TEST ERROR', err && err.stack || err);
  console.log('browser errors:', JSON.stringify(browser.errors.slice(0, 10)));
  console.log('browser logs:', JSON.stringify(browser.consoleLogs.slice(-20)));
  try { await browser.screenshot(path.join(shots, 'battle-error.png')); } catch {}
} finally {
  await browser.close();
}
