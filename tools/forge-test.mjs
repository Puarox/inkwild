// 墨野 · 地图工坊回归：真实键鼠编辑、印章、撤销、种子、存取、文件、引擎试走
// 运行：node inkwild/tools/forge-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, fileUrl } from './cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const shots = path.join(root, 'shots');
const downloadDir = path.join(root, '.tools', 'forge-downloads');
const pageUrl = fileUrl(path.join(root, 'inkwild', 'forge.html'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const checks = [];
let failed = 0;
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: detail == null ? '' : String(detail) });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail != null ? '  · ' + detail : ''));
  if (!ok) failed++;
}
const DIGEST = `(() => { const m = INK_FORGE.map; let h = 2166136261; for (let i = 0; i < m.tiles.length; i++) { h = Math.imul(h ^ m.tiles[i], 16777619); h = Math.imul(h ^ (m.liquids[i] + 7), 16777619); h = Math.imul(h ^ (m.walls[i] + 13), 16777619); } return h >>> 0; })()`;
const digest = browser => browser.evaluate(DIGEST);

const browser = await launchChrome({ width: 1440, height: 900 });
let browser2 = null;
try {
  fs.rmSync(downloadDir, { recursive: true, force: true });
  fs.mkdirSync(downloadDir, { recursive: true });
  let downloadMode = null;
  try {
    await browser.call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true });
    downloadMode = 'Browser';
  } catch (err) {
    try { await browser.call('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir }); downloadMode = 'Page'; } catch (err2) { downloadMode = 'unavailable'; }
  }
  await browser.call('Page.navigate', { url: pageUrl });
  const ready = await browser.waitFor('!!(window.INK_FORGE && INK_FORGE.state.map && INK_FORGE.state.cssW > 0)', 15000);
  check('工坊页面与生成器启动', ready);
  await sleep(2800);

  const boot = await browser.evaluate(`JSON.stringify((() => { const f=INK_FORGE, s=f.state, m=f.map, st=f.core.stats(m); return {
    version:m.version, format:m.format, name:m.name, seed:m.seed, seedText:m.seedText, features:m.features.length, st,
    brushBtns:document.querySelectorAll('.tile-btn').length, stampBtns:document.querySelectorAll('.stamp-card').length,
    components:f.core.COMPONENTS.map(c=>c.id), sidebar:[document.querySelector('.sidebar').clientHeight,document.querySelector('.sidebar').scrollHeight],
    topbar:[document.querySelector('.topbar').clientWidth,document.querySelector('.topbar').scrollWidth], view:s.view, saved:s.saved,
    history:[s.history.length,s.future.length], title:document.title, surface:Array.from(m.surface).slice(0,5)
  }; })())`);
  const b = JSON.parse(boot);
  check('默认铺开三境舆图（436×156）', b.format === 'inkwild-forge-map' && b.version === 1 && b.name === '三境归途');
  check('三列地貌分区完整', JSON.stringify(b.st.byBiome) === '[184,134,118]', JSON.stringify(b.st.byBiome));
  check('生成器落笔 16 处地标、含墨液与矿藏', b.features === 16 && b.st.liquids > 0 && b.st.ores > 0 && b.st.trees > 0, JSON.stringify(b.st));
  check('组件目录 10 枚 · 画笔 25 支（含墨液）', b.components.length === 10 && b.brushBtns === 25 && b.stampBtns === 10, b.components.join(','));
  check('首屏完整布局不截断（1440×900）', b.sidebar[1] <= b.sidebar[0] + 1 && b.topbar[1] <= b.topbar[0] + 1, 'sidebar ' + b.sidebar.join('/') + ' topbar ' + b.topbar.join('/'));
  check('首屏为整图适应视图 · 初始未保存', b.view.fit === true && b.saved === false && b.history[0] === 0 && b.history[1] === 0);
  await browser.screenshot(path.join(shots, 'forge-world.png'));

  const generators = JSON.parse(await browser.evaluate(`JSON.stringify((() => { const F=INK_FORGE.core; const a=F.generate('20261225'), b=F.generate('20261225'), c=F.generate('inktest'); let same=0,diff=0; for(let i=0;i<a.tiles.length;i++){ if(a.tiles[i]!==b.tiles[i]||a.liquids[i]!==b.liquids[i]||a.walls[i]!==b.walls[i]) same++; if(a.tiles[i]!==c.tiles[i]) diff++; } let maxStep=0; for(let x=1;x<a.width;x++) maxStep=Math.max(maxStep,Math.abs(a.surface[x]-a.surface[x-1])); return {same,diff,maxStep,aOre:a.tiles.reduce((n,v)=>n+(v===19||v===20?1:0),0),aLiquid:a.liquids.reduce((n,v)=>n+v,0),names:[a.name,c.name],features:a.features.length}; })())`));
  check('同种子逐格可复现', generators.same === 0 && generators.diff > 1000, '变化格 ' + generators.diff);
  check('地表相邻高差 ≤ 1（无需跳跃也能走到霜脊）', generators.maxStep <= 1, 'maxStep=' + generators.maxStep);
  check('不同种子重塑地貌并重新落笔', generators.names[0] !== generators.names[1] && generators.aOre > 400 && generators.aLiquid > 40 && generators.features === 16, generators.names.join(' / '));

  // ---------------------------------------------------------------- 画笔、笔径、拖动、撤销、重做
  const base = await digest(browser);
  const center = async sel => {
    const r = await browser.evaluate(`(() => { const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
    if (!r) throw new Error('missing element ' + sel);
    return r;
  };
  const tap = async sel => { const p = await center(sel); await browser.click(Math.round(p.x), Math.round(p.y)); await sleep(130); };
  const tilePoint = async (tx, ty) => browser.evaluate(`(() => { const f=INK_FORGE, s=f.state, r=document.getElementById('map-canvas').getBoundingClientRect(); return [Math.round(r.left + s.view.x + (${tx} + 0.5) * s.view.scale), Math.round(r.top + s.view.y + (${ty} + 0.5) * s.view.scale)]; })()`);
  const clickTile = async (tx, ty) => { const p = await tilePoint(tx, ty); await browser.click(p[0], p[1]); await sleep(300); };
  const cell = async (x, y) => browser.evaluate(`(() => { const m=INK_FORGE.map,i=${y}*436+${x}; return {t:m.tiles[i],l:m.liquids[i]}; })()`);
  const dragTiles = async (x0, y0, x1, y1) => {
    const a = await tilePoint(x0, y0), b = await tilePoint(x1, y1);
    await browser.mouseMove(a[0], a[1]); await browser.mouseDown(a[0], a[1]);
    for (let i = 1; i <= 6; i++) {
      await browser.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(a[0] + (b[0] - a[0]) * i / 6), y: Math.round(a[1] + (b[1] - a[1]) * i / 6), button: 'left', buttons: 1 });
      await sleep(35);
    }
    await browser.mouseUp(b[0], b[1]);
  };

  await tap('.tile-btn[data-brush="tile:3"]');
  check('点击调色板选中岩石画笔', (await browser.evaluate(`INK_FORGE.state.brushKey`)) === 'tile:3');
  await clickTile(30, 15);
  check('真实鼠标点击在天空画下岩石', JSON.stringify(await cell(30, 15)) === '{"t":3,"l":0}', JSON.stringify(await cell(30, 15)));
  check('首次编辑生成撤销历史并标记未保存', (await browser.evaluate(`JSON.stringify({h:INK_FORGE.state.history.length,f:INK_FORGE.state.future.length,saved:INK_FORGE.state.saved,undo:document.getElementById('undo-btn').disabled,save:document.getElementById('status-save').textContent})`)) === JSON.stringify({ h: 1, f: 0, saved: false, undo: false, save: '● 尚未保存' }));
  await browser.key('KeyZ', 'z', { modifiers: 2 });
  await sleep(450);
  check('Ctrl+Z 撤销绘画并恢复逐格摘要', (await digest(browser)) === base && JSON.stringify(await cell(30, 15)) === '{"t":0,"l":0}');
  await browser.key('KeyY', 'y', { modifiers: 2 });
  await sleep(450);
  check('Ctrl+Y 重做绘画', JSON.stringify(await cell(30, 15)) === '{"t":3,"l":0}' && (await digest(browser)) !== base);
  await browser.key('KeyZ', 'z', { modifiers: 2 });
  await sleep(450);
  check('回到绘画前底图', (await digest(browser)) === base);

  await tap('.tile-btn[data-brush="tile:2"]');
  await tap('#size-group [data-size="3"]');
  check('3×3 笔径生效', (await browser.evaluate(`INK_FORGE.state.size`)) === 3);
  await dragTiles(50, 16, 56, 16);
  await sleep(450);
  const dragCells = JSON.parse(await browser.evaluate(`JSON.stringify([[50,16],[52,15],[55,17],[56,16]].map(p=>{const m=INK_FORGE.map,i=p[1]*436+p[0];return m.tiles[i];}))`));
  check('按住拖动沿路径连续铺草土 · 3×3 覆盖', dragCells.every(v => v === 2), JSON.stringify(dragCells));
  check('一次笔画只记一步历史', (await browser.evaluate(`INK_FORGE.state.history.length`)) === 1);
  await tap('#undo-btn');
  check('工具栏撤销整段拖动', (await digest(browser)) === base && (await browser.evaluate(`INK_FORGE.state.future.length`)) === 1);
  await tap('#redo-btn');
  check('工具栏重做整段拖动', (await cell(52, 15)).t === 2);
  await browser.key('KeyZ', 'z', { modifiers: 2 });
  await sleep(400);
  check('再次撤销回到底图', (await digest(browser)) === base);

  await tap('#size-group [data-size="1"]');
  await browser.key('KeyE', 'e', { vk: 69 });
  check('E 切换橡皮', (await browser.evaluate(`INK_FORGE.state.tool`)) === 'eraser');
  const ground45 = await browser.evaluate(`INK_FORGE.map.surface[45]`);
  const ground45Before = await cell(45, ground45);
  await clickTile(45, ground45);
  check('橡皮擦掉实地地表', (await cell(45, ground45)).t === 0 && ground45Before.t !== 0, 'before ' + JSON.stringify(ground45Before));
  await browser.key('KeyZ', 'z', { modifiers: 2 }); await sleep(400);
  check('撤销橡皮恢复原地形', (await digest(browser)) === base && (await cell(45, ground45)).t === ground45Before.t);

  await browser.key('KeyI', 'i', { vk: 73 });
  const campfire = JSON.parse(await browser.evaluate(`JSON.stringify((() => { const m=INK_FORGE.map; for(let y=25;y<70;y++){const i=y*436+32;if(m.tiles[i]===17)return {x:32,y};} return null; })())`));
  await clickTile(campfire.x, campfire.y);
  const picked = JSON.parse(await browser.evaluate(`JSON.stringify({tool:INK_FORGE.state.tool,key:INK_FORGE.state.brushKey})`));
  check('I 吸色从营火取到营火笔触', picked.key === 'tile:17' && picked.tool === 'brush', JSON.stringify(picked));

  await tap('.tile-btn[data-brush="liquid"]');
  await clickTile(70, 18);
  check('墨液画笔写入 liquid 层且地形留空', JSON.stringify(await cell(70, 18)) === '{"t":0,"l":1}');
  await browser.key('KeyI', 'i', { vk: 73 }); await clickTile(70, 18);
  check('吸色也能拾起墨液', (await browser.evaluate(`INK_FORGE.state.brushKey`)) === 'liquid');
  await browser.key('KeyE', 'e', { vk: 69 }); await clickTile(70, 18);
  check('橡皮同时清除墨液', JSON.stringify(await cell(70, 18)) === '{"t":0,"l":0}');
  await browser.key('KeyZ', 'z', { modifiers: 2 }); await sleep(300);
  await browser.key('KeyZ', 'z', { modifiers: 2 }); await sleep(450);
  check('两次撤销收回墨液与橡皮操作', (await digest(browser)) === base && JSON.stringify(await cell(70, 18)) === '{"t":0,"l":0}');

  // ---------------------------------------------------------------- 小组件印章与撤销
  await tap('#tab-stamps');
  const stampMode = JSON.parse(await browser.evaluate(`JSON.stringify({tab:INK_FORGE.state.tab,tool:INK_FORGE.state.tool,hidden:document.getElementById('stamp-pane').hidden,shown:document.querySelectorAll('.stamp-card').length})`));
  check('切到小组件面板即进入落印模式', stampMode.tab === 'stamps' && stampMode.tool === 'stamp' && stampMode.hidden === false && stampMode.shown === 10, JSON.stringify(stampMode));
  await tap('.stamp-card[data-stamp="moon_altar"]');
  const chosen = JSON.parse(await browser.evaluate(`JSON.stringify({stamp:INK_FORGE.state.stamp,name:document.getElementById('stamp-info-name').textContent,glyph:document.querySelector('.stamp-card.active .stamp-glyph').textContent})`));
  check('选择「唤夜石台」并显示组件说明', chosen.stamp === 'moon_altar' && chosen.name === '唤夜石台' && chosen.glyph === '坛', JSON.stringify(chosen));
  const anchor = JSON.parse(await browser.evaluate(`JSON.stringify({x:118,y:INK_FORGE.map.surface[118],features:INK_FORGE.map.features.length})`));
  await clickTile(anchor.x, anchor.y);
  const afterStamp = JSON.parse(await browser.evaluate(`JSON.stringify({altar:INK_FORGE.map.tiles[(${anchor.y}-3)*436+118],brick:INK_FORGE.map.tiles[(${anchor.y}-1)*436+118],features:INK_FORGE.map.features.length,h:INK_FORGE.state.history.length,last:INK_FORGE.map.features[INK_FORGE.map.features.length-1].name})`));
  check('石台整枚落印：祭坛、砖台与记录一起出现', afterStamp.altar === 15 && afterStamp.brick === 7 && afterStamp.features === anchor.features + 1 && afterStamp.h === 1 && afterStamp.last === '唤夜石台', JSON.stringify(afterStamp));
  await browser.screenshot(path.join(shots, 'forge-stamps.png'));
  await browser.key('KeyZ', 'z', { modifiers: 2 }); await sleep(450);
  check('撤销印章恢复整张底图与组件记录', (await digest(browser)) === base && (await browser.evaluate(`INK_FORGE.map.features.length`)) === anchor.features);
  await browser.key('KeyY', 'y', { modifiers: 2 }); await sleep(400);
  check('重做印章还原石台', (await cell(118, anchor.y - 3)).t === 15);
  await browser.key('KeyZ', 'z', { modifiers: 2 }); await sleep(400);
  check('印章测试后清回底图', (await digest(browser)) === base);

  // ---------------------------------------------------------------- 走近看看 / 缩放 / 抓手
  const view0 = JSON.parse(await browser.evaluate(`JSON.stringify(INK_FORGE.state.view)`));
  await tap('[data-focus="1"]');
  await sleep(350);
  const focus = JSON.parse(await browser.evaluate(`JSON.stringify({view:INK_FORGE.state.view, zoomed:document.getElementById('stage').classList.contains('zoomed'), head:getComputedStyle(document.querySelector('.stage-head')).opacity, label:document.getElementById('status-msg').textContent})`));
  check('「墨沼」聚焦放大并隐藏被地图覆盖的标题', focus.view.fit === false && focus.view.scale > view0.scale * 2 && focus.zoomed === true && Number(focus.head) < 0.05, JSON.stringify(focus.view));
  await sleep(2500);
  await browser.screenshot(path.join(shots, 'forge-focus-swamp.png'));
  await tap('#zoom-fit-btn'); await sleep(250);
  const fitBack = JSON.parse(await browser.evaluate(`JSON.stringify({fit:INK_FORGE.state.view.fit,scale:INK_FORGE.state.view.scale,zoomed:document.getElementById('stage').classList.contains('zoomed')})`));
  check('「适应」回到整张舆图并恢复标题', fitBack.fit === true && Math.abs(fitBack.scale - view0.scale) < 0.001 && fitBack.zoomed === false);
  const wheelAt = await center('#map-canvas');
  await browser.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: Math.round(wheelAt.x), y: Math.round(wheelAt.y), deltaX: 0, deltaY: -260 });
  await sleep(300);
  const zoomed = JSON.parse(await browser.evaluate(`JSON.stringify(INK_FORGE.state.view)`));
  check('滚轮以指针为中心放大', zoomed.fit === false && zoomed.scale > view0.scale * 1.25, zoomed.scale);
  await tap('#zoom-fit-btn'); await sleep(200);
  await tap('[data-tool="pan"]');
  const p0 = await center('#map-canvas');
  await browser.mouseMove(p0.x, p0.y); await browser.mouseDown(Math.round(p0.x), Math.round(p0.y)); await sleep(60);
  await browser.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(p0.x + 86), y: Math.round(p0.y + 44), button: 'left', buttons: 1 });
  await sleep(80); await browser.mouseUp(Math.round(p0.x + 86), Math.round(p0.y + 44)); await sleep(250);
  const panned = JSON.parse(await browser.evaluate(`JSON.stringify({view:INK_FORGE.state.view,tool:INK_FORGE.state.tool})`));
  check('抓手拖动平移画布', panned.tool === 'pan' && panned.view.fit === false && Math.abs((panned.view.x - view0.x) - 86) < 2 && Math.abs((panned.view.y - view0.y) - 44) < 2, JSON.stringify(panned.view));
  await tap('#zoom-fit-btn'); await browser.key('KeyB', 'b', { vk: 66 }); await sleep(180);
  check('B 回到画笔 · 整图视图复位', (await browser.evaluate(`INK_FORGE.state.tool`)) === 'brush' && (await browser.evaluate(`INK_FORGE.state.view.fit`)) === true);

  // ---------------------------------------------------------------- 种子输入、重新生成、复现
  const setSeed = async text => {
    const p = await center('#seed-input'); await browser.click(Math.round(p.x), Math.round(p.y)); await sleep(70);
    await browser.key('KeyA', 'a', { modifiers: 2, vk: 65 }); await browser.call('Input.insertText', { text });
    await browser.key('Enter', 'Enter', { vk: 13 });
  };
  await setSeed('inktest');
  const genOk = await browser.waitFor(`INK_FORGE.state.map.seedText==='inktest' && INK_FORGE.map.features.length===16`, 5000);
  await sleep(300);
  const gen2 = JSON.parse(await browser.evaluate(`JSON.stringify((() => { const f=INK_FORGE,m=f.map,s=f.state; return {name:m.name,seedText:m.seedText,seed:m.seed,digest:${DIGEST},stats:f.core.stats(m),h:s.history.length,fut:s.future.length,undo:document.getElementById('undo-btn').disabled,fit:s.view.fit,html:document.getElementById('map-title').textContent,features:m.features.length}; })())`));
  check('输入文字种子并回车生成另一张三境', genOk && gen2.name === '古道回声' && gen2.seedText === 'inktest' && gen2.html === '古道回声' && gen2.seed !== 20261225, gen2.name + ' / ' + gen2.seed);
  check('新世界重新统计地貌并清空历史与印章选择', JSON.stringify(gen2.stats.byBiome) === '[184,134,118]' && gen2.stats.features === 16 && gen2.features === 16 && gen2.h === 0 && gen2.fut === 0 && gen2.undo === true && gen2.fit === true, JSON.stringify(gen2.stats));
  check('新世界与旧世界逐格不同', gen2.digest !== base);
  await setSeed('20261225');
  await browser.waitFor(`INK_FORGE.state.map.seedText==='20261225'`, 5000); await sleep(500);
  const regen = JSON.parse(await browser.evaluate(`JSON.stringify({digest:${DIGEST},seed:INK_FORGE.map.seed,features:INK_FORGE.map.features.length,title:document.getElementById('map-title').textContent})`));
  check('改回 20261225 逐格复现原始世界', regen.seed === 20261225 && regen.digest === base && regen.features === 16 && regen.title === '三境归途', String(regen.digest));

  // ---------------------------------------------------------------- 保存当前改动 → 刷新恢复
  await tap('.tile-btn[data-brush="tile:5"]');
  await clickTile(25, 15);
  check('另画一块寒冰用于验证保存', JSON.stringify(await cell(25, 15)) === '{"t":5,"l":0}');
  await tap('#save-btn'); await sleep(250);
  const savedDigest = await digest(browser);
  const savedState = JSON.parse(await browser.evaluate(`JSON.stringify({saved:INK_FORGE.state.saved,msg:document.getElementById('status-save').textContent,stored:!!localStorage.getItem(INK_FORGE.core.STORE_KEY),len:(localStorage.getItem(INK_FORGE.core.STORE_KEY)||'').length})`));
  check('保存到浏览器 localStorage', savedState.saved === true && savedState.msg === '● 已存于浏览器' && savedState.stored && savedState.len > 1000, JSON.stringify(savedState));
  await browser.call('Page.reload');
  const reloaded = await browser.waitFor('!!(window.INK_FORGE && INK_FORGE.state.map && INK_FORGE.state.cssW > 0)', 15000);
  await sleep(700);
  const afterReload = JSON.parse(await browser.evaluate(`JSON.stringify({saved:INK_FORGE.state.saved,digest:${DIGEST},ice:INK_FORGE.map.tiles[15*436+25],h:INK_FORGE.state.history.length,undo:document.getElementById('undo-btn').disabled,features:INK_FORGE.map.features.length,surface:Array.from(INK_FORGE.map.surface).slice(0,3),title:document.getElementById('map-title').textContent})`));
  check('刷新后从浏览器恢复改过的地图与寒冰', reloaded && afterReload.saved === true && afterReload.digest === savedDigest && afterReload.ice === 5 && afterReload.features === 16 && afterReload.title === '三境归途', JSON.stringify(afterReload));
  check('恢复后历史为空并同步地表元数据', afterReload.h === 0 && afterReload.undo === true && afterReload.surface.length === 3 && afterReload.surface.every(v => v > 20 && v < 70));

  // ---------------------------------------------------------------- 导出 JSON → 下载 → 导入
  await browser.screenshot(path.join(shots, 'forge-saved.png'));
  await tap('#export-btn');
  const exportFile = path.join(downloadDir, 'inkwild-forge-20261225.json');
  let downloaded = false;
  for (let i = 0; i < 80; i++) { if (fs.existsSync(exportFile) && fs.statSync(exportFile).size > 500) { downloaded = true; break; } await sleep(100); }
  check('导出按钮通过浏览器下载真实 JSON 文件', downloaded, '下载方式 ' + downloadMode);
  let exported = null;
  if (downloaded) {
    try { exported = JSON.parse(fs.readFileSync(exportFile, 'utf8')); } catch (err) { exported = null; }
  }
  check('导出格式含 RLE 地形与地表元数据', !!exported && exported.format === 'inkwild-forge-map' && exported.width === 436 && exported.height === 156 && Array.isArray(exported.tiles) && exported.tiles.length % 2 === 0 && Array.isArray(exported.surface) && exported.surface.length === 436 && exported.features.length === 16, exported ? 'tiles RLE ' + exported.tiles.length + ' 项' : 'no file');
  await setSeed('other');
  await browser.waitFor(`INK_FORGE.state.map.seedText==='other'`, 5000); await sleep(400);
  const other = JSON.parse(await browser.evaluate(`JSON.stringify({digest:${DIGEST},title:document.getElementById('map-title').textContent})`));
  check('导入前已换成另一张地图', other.digest !== savedDigest && other.title !== '三境归途', JSON.stringify(other));
  if (exported) {
    const raw = fs.readFileSync(exportFile, 'utf8');
    await browser.evaluate(`(() => { const dt=new DataTransfer(); dt.items.add(new File([${JSON.stringify(raw)}],'saved-atlas.json',{type:'application/json'})); const inp=document.getElementById('import-file'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); })()`);
    await browser.waitFor(`INK_FORGE.state.map.seedText==='20261225' && INK_FORGE.state.map.features.length===16`, 6000);
    await sleep(600);
    const imported = JSON.parse(await browser.evaluate(`JSON.stringify({digest:${DIGEST},saved:INK_FORGE.state.saved,h:INK_FORGE.state.history.length,fut:INK_FORGE.state.future.length,ice:INK_FORGE.map.tiles[15*436+25],title:document.getElementById('map-title').textContent,feat:INK_FORGE.map.features.length,surface:Array.from(INK_FORGE.map.surface).slice(0,3)})`));
    check('通过真实文件输入框导入导出文件并逐格还原', imported.digest === savedDigest && imported.ice === 5 && imported.title === '三境归途' && imported.feat === 16 && imported.h === 0 && imported.fut === 0 && imported.saved === false && imported.surface.every(v => v > 20), JSON.stringify(imported));
    // 坏文件必须被拒绝，且不能破坏当前地图
    await browser.evaluate(`(() => { const dt=new DataTransfer(); dt.items.add(new File(['{"format":"wrong-map"}'],'bad.json',{type:'application/json'})); const inp=document.getElementById('import-file'); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true})); })()`);
    const badShown = await browser.waitFor(`document.getElementById('stage-toast').textContent.indexOf('导入失败') >= 0`, 3000);
    check('错误地图文件被拒绝且当前图不被破坏', badShown && (await digest(browser)) === savedDigest, await browser.evaluate(`document.getElementById('stage-toast').textContent`));
    await sleep(200);
  }

  // ---------------------------------------------------------------- 实机试走：真正的 IW.Game / Renderer
  await tap('#preview-btn');
  const opened = await browser.waitFor(`!!(INK_FORGE.preview && INK_FORGE.preview.open && INK_FORGE.preview.game && INK_FORGE.preview.game.active)`, 6000);
  await sleep(900);
  const walkStart = JSON.parse(await browser.evaluate(`JSON.stringify((() => { const p=INK_FORGE.preview, g=p.game, pl=g.player, m=INK_FORGE.map; let tiles=0,walls=0,liquids=0; for(let i=0;i<m.tiles.length;i++){ if(g.world.tiles[i]!==m.tiles[i])tiles++; if(g.world.walls[i]!==m.walls[i])walls++; if(g.world.liquids[i]!==m.liquids[i])liquids++; } return {open:p.open,pending:INK_FORGE.state.previewOpen,hidden:document.getElementById('play-overlay').hidden,active:g.active,paused:g.paused,player:{x:pl.x,y:pl.y,onGround:pl.onGround,hp:pl.hp},expectX:(m.spawn.x+0.5)*32,tiles,walls,liquids,enemies:g.enemies.length,boss:g.boss,time:g.time,weather:g.weather,zone:g.zoneInfo,hotbar:g.hotbar.filter(Boolean).length,title:document.getElementById('play-title').textContent}; })())`));
  check('试走遮罩打开并把当前地图灌入真实 World', opened && walkStart.open && walkStart.pending && walkStart.hidden === false && walkStart.active && walkStart.tiles === 0 && walkStart.walls === 0 && walkStart.liquids === 0 && walkStart.title === '三境归途', JSON.stringify(walkStart));
  check('试走从泉边出生点落地：满血、无敌人、固定白昼', Math.abs(walkStart.player.x - walkStart.expectX) < 0.1 && Math.abs(walkStart.player.hp - 100) < 0.01 && walkStart.player.onGround === true && walkStart.enemies === 0 && walkStart.boss === null && Math.round(walkStart.time) === 90 && walkStart.weather === 'clear' && walkStart.hotbar === 0 && walkStart.zone === '白桦林', JSON.stringify(walkStart.player) + ' zone=' + walkStart.zone);
  await browser.screenshot(path.join(shots, 'forge-preview.png'));
  await browser.keyDown('KeyD', 'd', { vk: 68 });
  let walkMoved = false;
  for (let i = 0; i < 45; i++) { await sleep(100); const px = await browser.evaluate(`INK_FORGE.preview.game.player.x`); if (px > walkStart.player.x + 28) { walkMoved = true; break; } }
  await browser.keyUp('KeyD', 'd', { vk: 68 });
  await sleep(160);
  const walked = JSON.parse(await browser.evaluate(`JSON.stringify({x:INK_FORGE.preview.game.player.x,y:INK_FORGE.preview.game.player.y,onGround:INK_FORGE.preview.game.player.onGround,vx:INK_FORGE.preview.game.player.vx})`));
  check('真实 D 键让试走旅人沿引擎物理前进', walkMoved && walked.x > walkStart.player.x + 28, 'Δx=' + (walked.x - walkStart.player.x).toFixed(1));
  await browser.key('Escape', 'Escape', { vk: 27 });
  const closed = await browser.waitFor(`!INK_FORGE.preview.open && document.getElementById('play-overlay').hidden`, 4000);
  await sleep(350);
  const afterWalk = JSON.parse(await browser.evaluate(`JSON.stringify({open:INK_FORGE.preview.open,active:INK_FORGE.preview.game.active,pending:INK_FORGE.state.previewOpen,digest:${DIGEST},toast:document.getElementById('stage-toast').textContent,tool:INK_FORGE.state.tool})`));
  check('Esc 返回工坊：引擎停止、地图与工具状态未被试走改动', closed && afterWalk.open === false && afterWalk.active === false && afterWalk.pending === false && afterWalk.digest === savedDigest && afterWalk.tool === 'brush' && afterWalk.toast.indexOf('回到工坊') >= 0, JSON.stringify(afterWalk));

  check('整轮交互无页面异常 / 控制台错误', browser.errors.length === 0, JSON.stringify(browser.errors.slice(0, 3)));
  await browser.screenshot(path.join(shots, 'forge-world-final.png'));

  // ---------------------------------------------------------------- 1280×720 小桌布局
  browser2 = await launchChrome({ width: 1280, height: 720 });
  await browser2.call('Page.navigate', { url: pageUrl });
  const readySmall = await browser2.waitFor('!!(window.INK_FORGE && INK_FORGE.state.cssW > 0)', 15000);
  await sleep(2800);
  const small = JSON.parse(await browser2.evaluate(`JSON.stringify((() => { const s=INK_FORGE.state, top=document.querySelector('.topbar'), side=document.querySelector('.sidebar'), st=document.getElementById('stage'); const buttons=[...document.querySelectorAll('.topbar button, .topbar a')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect();return {id:e.id||e.textContent.trim().slice(0,8),l:Math.round(r.left),r:Math.round(r.right),t:Math.round(r.top),b:Math.round(r.bottom)};}); return {w:innerWidth,h:innerHeight,css:[s.cssW,s.cssH],top:[top.clientWidth,top.scrollWidth,top.clientHeight],side:[side.clientHeight,side.scrollHeight,side.clientWidth],view:s.view,buttons,doc:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],legend:document.querySelector('.legend').getBoundingClientRect().toJSON(),focus:document.querySelector('.focus-bar').getBoundingClientRect().toJSON()}; })())`));
  check('1280×720 可启动，三栏没有挤坏', readySmall && small.w === 1280 && small.h === 720 && small.css[0] > 900 && small.css[1] > 500 && small.top[1] <= small.top[0] + 1 && small.doc[0] <= small.w && small.doc[1] <= small.h, JSON.stringify({ css: small.css, top: small.top, side: small.side }));
  const overflowButtons = small.buttons.filter(b => b.l < 0 || b.r > small.w || b.t < 0 || b.b > small.top[2]);
  check('1280×720 顶栏全部按钮都在视口内', overflowButtons.length === 0, JSON.stringify(overflowButtons));
  check('1280×720 画布视图已适应且图例 / 聚焦栏不相撞', small.view.fit === true && small.view.scale > 1.8 && small.legend.right < small.focus.left, 'scale=' + small.view.scale.toFixed(2) + ' legendR=' + Math.round(small.legend.right) + ' focusL=' + Math.round(small.focus.left));
  await browser2.screenshot(path.join(shots, 'forge-1280x720.png'));
  check('1280×720 无页面异常', browser2.errors.length === 0, JSON.stringify(browser2.errors.slice(0, 3)));
} catch (err) {
  failed++;
  checks.push({ name: '测试执行异常', ok: false, detail: String(err && err.stack || err) });
  console.error('TEST ERROR', err && err.stack || err);
  try { console.log('page errors', JSON.stringify(browser.errors.slice(0, 8))); console.log('logs', JSON.stringify(browser.consoleLogs.slice(-12))); } catch { /* ignore */ }
  try { await browser.screenshot(path.join(shots, 'forge-test-error.png')); } catch { /* ignore */ }
} finally {
  await browser.close();
  if (browser2) await browser2.close();
}
const passed = checks.filter(c => c.ok).length;
const report = { at: new Date().toISOString(), url: 'inkwild/forge.html', passed, total: checks.length, failed, checks };
fs.mkdirSync(shots, { recursive: true });
fs.writeFileSync(path.join(shots, 'forge-report.json'), JSON.stringify(report, null, 2));
console.log(`\nFORGE ${passed}/${checks.length} passed` + (failed ? ` · ${failed} failed` : ''));
if (failed) process.exitCode = 1;
