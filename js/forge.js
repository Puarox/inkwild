/* 墨野 INKWILD — 地图工坊：编辑画布、印章、撤销历史、文件与实机试走 */
(function () {
  'use strict';
  const IW = window.IW, Forge = IW.Forge, T = IW.TILE, PA = IW.PixelArt;
  const W = IW.W, H = IW.H, TS = IW.TS, $ = id => document.getElementById(id);
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const SS = 16;

  const S = {
    map: null, renderer: null, surface: null,
    tab: 'brushes', tool: 'brush', brushKey: 'tile:' + T.GRASS, size: 1, stamp: null,
    view: { scale: 2.5, x: 0, y: 0, fit: true },
    hover: { tx: -1, ty: -1, inside: false },
    stroke: null, pan: null, spaceKey: false,
    history: [], future: [], saved: false, surfaceRaf: 0, drawRaf: 0,
    cssW: 0, cssH: 0, dpr: 1, toastTimer: 0, lastSurfaceMs: 0,
    previewOpen: false
  };
  let preview = null;

  // ===================================================================== 画笔目录
  const BRUSH_GROUPS = [
    { label: '地表 / GROUND', items: [T.GRASS, T.DIRT, T.STONE, T.SNOW, T.ICE, T.PLANK, T.BRICK] },
    { label: '矿藏 / ORE', items: [T.ORE_IRON, T.ORE_CRYSTAL] },
    { label: '植物 / FLORA', items: [T.TREE, T.TUFT, T.FLOWER, T.MUSHROOM, T.BUSH] },
    { label: '物件 / OBJECTS', items: [T.TORCH, T.PLATFORM, T.CAMPFIRE, T.LANTERN, T.CHEST, T.WORKBENCH, T.FURNACE, T.ANVIL, T.ALTAR, T.WAYSTONE] },
    { label: '液体 / INK', items: ['liquid'] }
  ];
  const BRUSHES = [];
  for (const group of BRUSH_GROUPS) {
    group.entries = group.items.map(v => {
      const e = v === 'liquid'
        ? { key: 'liquid', kind: 'liquid', id: -1, name: '墨液', meta: '墨液 / INK' }
        : { key: 'tile:' + v, kind: 'tile', id: v, name: IW.TILES[v].name, meta: IW.TILES[v].name + ' / ' + IW.TILES[v].key };
      BRUSHES.push(e); return e;
    });
  }
  const BRUSH_BY_KEY = {};
  BRUSHES.forEach(b => { BRUSH_BY_KEY[b.key] = b; });
  function currentBrush() { return BRUSH_BY_KEY[S.brushKey] || BRUSH_BY_KEY['tile:' + T.GRASS]; }
  function outOfMap(tx, ty) { return tx < 0 || tx >= W || ty < 0 || ty >= H; }
  const pad3 = n => String(n).padStart(3, '0');

  // ===================================================================== 提示 / 状态
  function showToast(msg, kind) {
    const el = $('stage-toast'); if (!el) return;
    el.textContent = msg; el.className = 'stage-toast show' + (kind === 'error' ? ' error' : '');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(() => { el.classList.remove('show'); }, 2400);
  }
  function refreshSaveUI() {
    const el = $('status-save');
    el.textContent = S.saved ? '● 已存于浏览器' : '● 尚未保存';
    el.classList.toggle('saved', S.saved);
  }
  function refreshHistoryUI() {
    $('undo-btn').disabled = !S.history.length || !!S.stroke;
    $('redo-btn').disabled = !S.future.length || !!S.stroke;
    refreshSaveUI();
  }
  function refreshStatsUI() {
    const st = Forge.stats(S.map);
    $('legend-forest').textContent = st.byBiome[0] + ' 列';
    $('legend-swamp').textContent = st.byBiome[1] + ' 列';
    $('legend-snow').textContent = st.byBiome[2] + ' 列';
  }
  function refreshMapHead() {
    $('map-title').textContent = S.map.name;
    $('map-caption').textContent = '种子 ' + S.map.seedText + ' · 436 × 156 格';
    $('atlas-code').textContent = 'No. ' + pad3(Math.abs(S.map.seed) % 1000);
    document.title = '墨野 INKWILD · ' + S.map.name + ' — 地图工坊';
  }
  function refreshModeUI() {
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === S.tool));
    document.querySelectorAll('.tab').forEach(b => {
      const on = b.dataset.tab === S.tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('brush-pane').hidden = S.tab !== 'brushes'; $('stamp-pane').hidden = S.tab !== 'stamps';
    document.querySelectorAll('.tile-btn').forEach(b => b.classList.toggle('active', b.dataset.brush === S.brushKey));
    document.querySelectorAll('#size-group button').forEach(b => b.classList.toggle('active', Number(b.dataset.size) === S.size));
    document.querySelectorAll('.stamp-card').forEach(b => b.classList.toggle('active', b.dataset.stamp === S.stamp));
    const info = S.stamp && Forge.COMPONENT_BY_ID[S.stamp];
    $('stamp-info-name').textContent = info ? info.name : '未选组件';
    $('stamp-info-desc').textContent = info ? info.desc : '点选上面的任意一枚小组件，把它盖进你的舆图。';
    let msg;
    if (S.tool === 'brush') { const b = currentBrush(); msg = '画笔 · ' + b.name + ' · ' + S.size + '×' + S.size; }
    else if (S.tool === 'eraser') msg = '橡皮 · ' + S.size + '×' + S.size + ' · 清除地形与墨液';
    else if (S.tool === 'picker') msg = '吸色 · 单击地图拾起地形或墨液';
    else if (S.tool === 'pan') msg = '抓手 · 按住拖动画布';
    else if (S.tool === 'spawn') msg = '点击脚下的地面方块，设置出生点';
    else if (S.tool === 'decor' || S.tool === 'remove') msg = '点击布景底部的地面格放置 / 移除';
    else if (S.tool === 'fill') msg = '连通填充 · '+currentBrush().name;
    else msg = info ? '印章 · ' + info.name + ' · 单击地图盖下' : '印章 · 从左侧选择小组件';
    $('status-msg').textContent = msg;
  }
  function updateHoverReadout() {
    if (!S.hover.inside) {
      $('status-coords').textContent = '格 — , —';
      $('status-tile').textContent = '把指针移到地图上';
      return;
    }
    const tx = S.hover.tx, ty = S.hover.ty;
    if (outOfMap(tx, ty)) {
      $('status-coords').textContent = '格 — , —'; $('status-tile').textContent = '地图之外';
      return;
    }
    const i = ty * W + tx, b = Forge.BIOME_LABELS[Forge.biomeAtX(tx)];
    let tile;
    if (S.map.liquids[i] === 1) tile = '墨液 · INK';
    else { const id = S.map.tiles[i]; tile = id === 0 ? '空域 · AIR' : (IW.TILES[id] ? IW.TILES[id].name + ' · ' + IW.TILES[id].key : '未知'); }
    $('status-coords').textContent = '格 ' + pad3(tx) + ' , ' + pad3(ty);
    $('status-tile').textContent = b.name + ' / ' + tile;
  }

  // ===================================================================== 侧栏搭建
  function paintBrushIcon(canvas, entry) {
    const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false;
    const art = S.renderer.ensureArt(S.map.seed);
    if (entry.kind === 'liquid') {
      c.fillStyle = PA.INK; c.fillRect(0, 0, 32, 32);
      c.fillStyle = PA.PAPER;
      for (let k = 2; k < 32; k += 4) { c.fillRect(k, 6 + ((k / 4) % 2) * 2, 3, 2); c.fillRect(28 - k, 20 + ((k / 4) % 2) * 2, 3, 2); }
      c.fillStyle = PA.G3; c.fillRect(8, 13, 4, 2); c.fillRect(20, 8, 2, 2); c.fillRect(13, 26, 3, 2);
      return;
    }
    const id = entry.id;
    if (IW.Renderer.isNaturalSolid(id)) { c.drawImage(art.tiles[id][0], 0, 0, 32, 32); return; }
    c.save(); c.scale(2, 2);
    switch (id) {
      case T.TREE: PA.drawTreeTile(c, 0, 0, 0, 0, 'forest', 0.4); if (!art.tiles[0]) PA.drawTreeRoot(c, 0, 0); break;
      case T.TORCH: PA.drawTorch(c, 0, 0, 0, 0, 0.4); break;
      case T.PLATFORM: PA.drawPlatform(c, 0, 0); break;
      case T.WORKBENCH: PA.drawWorkbench(c, 8, 16, 0.4); break;
      case T.FURNACE: PA.drawFurnace(c, 8, 16, 0.4, 0, 0); break;
      case T.ANVIL: PA.drawAnvil(c, 8, 16); break;
      case T.CHEST: PA.drawChest(c, 8, 16, 0.4); break;
      case T.ALTAR: PA.drawAltar(c, 8, 16, 0.4, false, false); break;
      case T.WAYSTONE: PA.drawWaystone(c, 8, 16, 0.4, true, 1); break;
      case T.CAMPFIRE: PA.drawCampfire(c, 8, 16, 0.4, 0, 0); break;
      case T.LANTERN: PA.drawLantern(c, 8, 16, 0.4, 0, 0); break;
      case T.FLOWER: PA.drawFlower(c, 0, 0, 0.4, 0); break;
      case T.TUFT: PA.drawTuft(c, 0, 0, 0.4, 0); break;
      case T.MUSHROOM: PA.drawMushroom(c, 0, 0, 0, 0); break;
      case T.BUSH: PA.drawBush(c, 0, 0, 0.4, 0, 0); break;
    }
    c.restore();
  }
  function buildSidebar() {
    const pane = $('brush-pane'); pane.textContent = '';
    for (const group of BRUSH_GROUPS) {
      const sec = document.createElement('section'); sec.className = 'palette-group';
      const lab = document.createElement('div'); lab.className = 'palette-label'; lab.textContent = group.label; sec.appendChild(lab);
      const grid = document.createElement('div'); grid.className = 'palette-grid';
      for (const entry of group.entries) {
        const btn = document.createElement('button'); btn.className = 'tile-btn'; btn.type = 'button';
        btn.dataset.brush = entry.key; btn.title = entry.meta + '（B 回到画笔，I 可从画布吸色）';
        const cv = document.createElement('canvas'); cv.width = 32; cv.height = 32; cv.setAttribute('aria-hidden', 'true');
        paintBrushIcon(cv, entry);
        const name = document.createElement('span'); name.textContent = entry.name;
        btn.append(cv, name);
        btn.addEventListener('click', () => selectBrush(entry.key));
        grid.appendChild(btn);
      }
      sec.appendChild(grid); pane.appendChild(sec);
    }
    const grid = $('stamp-grid'); grid.textContent = '';
    for (const def of Forge.COMPONENTS) {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'stamp-card'; btn.dataset.stamp = def.id; btn.title = def.name + ' — ' + def.desc;
      const glyph = document.createElement('span'); glyph.className = 'stamp-glyph'; glyph.textContent = def.glyph;
      const copy = document.createElement('span'); copy.className = 'stamp-copy';
      const strong = document.createElement('strong'); strong.textContent = def.name;
      const small = document.createElement('small'); small.textContent = def.tag + ' · ' + def.w + '×' + def.h;
      copy.append(strong, small); btn.append(glyph, copy);
      btn.addEventListener('click', () => selectStamp(def.id));
      grid.appendChild(btn);
    }
  }
  function selectBrush(key) {
    if (S.stroke || !BRUSH_BY_KEY[key]) return;
    S.brushKey = key; S.tool = 'brush'; S.tab = 'brushes';
    refreshModeUI(); updateCursor();
  }
  function selectStamp(id) {
    if (S.stroke || !Forge.COMPONENT_BY_ID[id]) return;
    S.stamp = id; S.tool = 'stamp'; S.tab = 'stamps';
    refreshModeUI(); updateCursor();
  }
  function setTool(tool) {
    if (S.stroke) return;
    if (!['brush','eraser','picker','pan','stamp','fill','spawn','decor','remove'].includes(tool)) return;
    S.tool = tool;
    if (tool === 'stamp') S.tab = 'stamps';
    else if (tool !== 'pan') S.tab = 'brushes';
    refreshModeUI(); updateCursor();
  }
  function switchTab(tab) {
    if (tab === 'stamps') setTool('stamp');
    else { S.tab = 'brushes'; if (S.tool === 'stamp' || S.tool === 'pan') S.tool = 'brush'; refreshModeUI(); updateCursor(); }
  }
  function setBrushSize(size) {
    if (S.stroke) return;
    S.size = clamp(Number(size) || 1, 1, 7);
    refreshModeUI(); updateCursor();
  }

  // ===================================================================== 地图快照与编辑
  function takeSnapshot() {
    return Forge.cloneMap(S.map);
  }
  function applySnapshot(snap) {
    S.map=snap; S.saved=false; $('seed-input').value=snap.seedText; refreshMapHead();
  }
  function commitMap(map) {
    if(S.stroke || S.previewOpen) throw Error('请先结束编辑或试走');
    pushHistorySnapshot(takeSnapshot());applySnapshot(map);markChanged();requestSurface();
  }
  function pushHistorySnapshot(snap) {
    S.history.push(snap); if (S.history.length > 30) S.history.shift();
    S.future.length = 0; S.saved = false;
  }
  function markChanged() {
    S.saved = false;
    refreshHistoryUI(); refreshStatsUI();
  }
  function undo() {
    if (!S.history.length || S.stroke) return;
    S.future.push(takeSnapshot()); applySnapshot(S.history.pop());
    refreshHistoryUI(); refreshStatsUI(); requestSurface(); showToast('已撤销一步');
  }
  function redo() {
    if (!S.future.length || S.stroke) return;
    S.history.push(takeSnapshot()); applySnapshot(S.future.pop());
    refreshHistoryUI(); refreshStatsUI(); requestSurface(); showToast('已重做一步');
  }
  function paintOneCell(tx, ty) {
    if (outOfMap(tx, ty)) return false;
    const m = S.map, i = ty * W + tx, before = m.tiles[i], beforeL = m.liquids[i];
    if (S.tool === 'eraser') { m.tiles[i] = 0; m.liquids[i] = 0; }
    else if (S.tool === 'brush') {
      const b = currentBrush();
      if (b.kind === 'liquid') { m.tiles[i] = 0; m.liquids[i] = 1; }
      else { m.tiles[i] = b.id; m.liquids[i] = 0; }
    } else return false;
    return m.tiles[i] !== before || m.liquids[i] !== beforeL;
  }
  function paintFootprint(tx, ty) {
    const half = Math.floor(S.size / 2); let changed = false;
    for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
      if (paintOneCell(tx + dx, ty + dy)) changed = true;
    }
    return changed;
  }
  function paintLine(x0, y0, x1, y1) {
    let changed = false;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      if (paintFootprint(x0, y0)) changed = true;
      if (x0 === x1 && y0 === y1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
    return changed;
  }
  function pickAt(tx, ty) {
    if (outOfMap(tx, ty)) return;
    const i = ty * W + tx, m = S.map;
    let key = null;
    if (m.liquids[i] === 1) key = 'liquid';
    else if (m.tiles[i] !== 0) key = 'tile:' + m.tiles[i];
    if (!key || !BRUSH_BY_KEY[key]) { showToast('这里没有可以拾起的笔触'); return; }
    S.brushKey = key; S.tool = 'brush'; S.tab = 'brushes';
    refreshModeUI(); updateCursor(); showToast('吸到了「' + BRUSH_BY_KEY[key].name + '」');
  }
  function stampAt(tx, ty) {
    if (!S.stamp || outOfMap(tx, ty)) return;
    const def = Forge.COMPONENT_BY_ID[S.stamp];
    const snap = takeSnapshot();
    Forge.placeAt(S.map, S.stamp, tx, ty);
    S.map.features.push({ id: def.id, name: def.name, x: tx, y: ty });
    pushHistorySnapshot(snap); markChanged(); requestSurface();
    showToast('已盖下「' + def.name + '」 · ' + def.w + '×' + def.h);
  }

  // ===================================================================== 离屏地图画布：引擎渲染器的静态全景
  function paintRidge(ctx, lw, lh, base, amp, phase, fill, line, seed, pines) {
    for (let x = 0; x < lw; x += 4) {
      const y = Math.round(base + Math.sin(x * 0.0019 + phase) * amp + Math.sin(x * 0.0068 + phase * 0.7) * amp * 0.28 + Math.sin(x * 0.00061 + phase * 0.31) * amp * 0.42);
      ctx.fillStyle = fill; ctx.fillRect(x, y, 4, lh - y);
      ctx.fillStyle = line; ctx.fillRect(x, y, 4, 2);
      if (pines && Math.floor(x / 4) % 3 === 0) {
        const r = IW.noise.hash2(Math.floor(x / 24), 19, seed ^ 0x63f1);
        if (r > 0.54) {
          const h = 11 + Math.floor(r * 20);
          ctx.fillStyle = line; ctx.fillRect(x + 1, y - h, 2, h); ctx.fillRect(x, y - h + Math.floor(h * 0.55), 4, 2);
          ctx.fillRect(x, y - h + Math.floor(h * 0.8), 4, 2);
        }
      }
    }
  }
  function paintAtlasSky(ctx, map) {
    const lw = W * SS, lh = H * SS, mix = PA.mixHex;
    const skyH = 1120, bands = 32;
    ctx.fillStyle = '#dedad0'; ctx.fillRect(0, 0, lw, lh);
    for (let i = 0; i < bands; i++) {
      const y0 = Math.floor(i * skyH / bands), y1 = Math.floor((i + 1) * skyH / bands);
      const k = i / (bands - 1);
      ctx.fillStyle = mix('#f8f5ed', '#dfdbd1', k * k); ctx.fillRect(0, y0, lw, y1 - y0 + 1);
    }
    const phase = ((map.seed >>> 0) % 10000) * 0.013;
    // 一枚淡日，挂在霜脊方向的远方
    const sx = Math.round(lw * 0.772) + Math.round(Math.sin(phase) * 18), sy = 178, sr = 84;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 + 0.12, r0 = sr + 11 + (i % 3) * 3, r1 = sr + 22 + (i % 2) * 9;
      PA.lineP(ctx, sx + Math.cos(a) * r0, sy + Math.sin(a) * r0, sx + Math.cos(a) * r1, sy + Math.sin(a) * r1, PA.G3, 2);
    }
    PA.circleP(ctx, sx, sy, sr + 3, PA.INK); PA.circleP(ctx, sx, sy, sr, PA.PAPER); PA.circleP(ctx, sx, sy, sr - 3, PA.WHITE);
    PA.circleP(ctx, sx - Math.round(sr * 0.34), sy - Math.round(sr * 0.3), Math.max(4, Math.round(sr * 0.13)), PA.G2);
    PA.circleP(ctx, sx + Math.round(sr * 0.3), sy + Math.round(sr * 0.26), Math.max(3, Math.round(sr * 0.09)), PA.G2);
    // 两层水墨远山
    paintRidge(ctx, lw, lh, 612, 62, 0.5 + phase, '#e8e5dc', '#c9c5bb', map.seed, false);
    paintRidge(ctx, lw, lh, 680, 51, 2.2 + phase, '#cecac0', '#98958c', map.seed, true);
    // 几朵被风推着的像素云
    const shapes = S.renderer.cloudShapes();
    const clouds = [
      { x: lw * 0.045, y: 116, s: 4.5, i: 0 }, { x: lw * 0.235, y: 205, s: 3.0, i: 1 },
      { x: lw * 0.46, y: 132, s: 4.0, i: 2 }, { x: lw * 0.655, y: 236, s: 2.7, i: 0 }, { x: lw * 0.892, y: 92, s: 3.2, i: 1 }
    ];
    for (const c of clouds) {
      const shape = shapes[c.i];
      ctx.save(); ctx.translate(Math.round(c.x), Math.round(c.y)); ctx.scale(c.s, c.s);
      for (const r of shape) { ctx.fillStyle = '#252422'; ctx.fillRect(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2); }
      for (const r of shape) { ctx.fillStyle = '#fbf9f3'; ctx.fillRect(r[0], r[1], r[2], r[3]); }
      ctx.fillStyle = '#d9d5cb'; ctx.fillRect(shape[1][0] + 3, shape[1][1] + shape[1][3] - 1, Math.max(4, shape[1][2] - 8), 1);
      ctx.restore();
    }
  }
  function shadeUnderground(ctx, map) {
    // 舆图采用「亮地表、暗底土」的剖面画法：越往深处越暗，让三境地貌带跳出来。
    const tops = map.surface && map.surface.length === W ? map.surface : Forge.computeSy(map), lw = W * SS, lh = H * SS;
    for (let x = 0; x < W; x++) {
      const startY = (tops[x] + 7) * SS;
      if (startY >= lh) continue;
      const g = ctx.createLinearGradient(0, startY, 0, lh);
      g.addColorStop(0, 'rgba(14, 14, 12, 0)');
      g.addColorStop(0.07, 'rgba(14, 14, 12, 0.22)');
      g.addColorStop(0.20, 'rgba(14, 14, 12, 0.45)');
      g.addColorStop(0.40, 'rgba(14, 14, 12, 0.65)');
      g.addColorStop(0.72, 'rgba(14, 14, 12, 0.74)');
      g.addColorStop(1, 'rgba(12, 12, 11, 0.79)');
      ctx.fillStyle = g; ctx.fillRect(x * SS, startY, SS, lh - startY);
    }
  }
  function renderSurface() {
    const t0 = performance.now();
    const R = S.renderer, map = S.map, ctx = R.ctx, lw = W * SS, lh = H * SS;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = false;
    const art = R.ensureArt(map.seed);
    paintAtlasSky(ctx, map);
    const fakeWorld = {
      tiles: map.tiles, walls: map.walls, liquids: map.liquids, landmarks: [],
      biomeAt(x) { return IW.BIOMES[Forge.biomeAtX(clamp(x, 0, W - 1))]; }
    };
    const fakeGame = {
      vw: lw, vh: lh, seed: map.seed, weather: 'clear', time: 90, world: fakeWorld, boss: null,
      flags: { bossDefeated: false, bossSpawned: false }, isWaystoneLit() { return true; }, waystoneIndexAt() { return 0; }
    };
    const view = { camL: 0, camT: 0, lw, lh, tx0: 0, tx1: W - 1, ty0: 0, ty1: H - 1 };
    R.drawCanopies(ctx, fakeGame, art, view, 0.55);
    R.drawWalls(ctx, fakeGame, art, view);
    R.drawLiquids(ctx, fakeGame, view, 0.55);
    const lights = [];
    R.drawTiles(ctx, fakeGame, art, view, 0.55, lights);
    shadeUnderground(ctx, map);
    LevelKit.draw(ctx,map,0,0);
    S.lastSurfaceMs = performance.now() - t0;
  }

  // ===================================================================== 主画布与视图
  function clampView() {
    const v = S.view, mw = W * v.scale, mh = H * v.scale;
    const vis = Math.min(96, mw, mh);
    v.x = clamp(v.x, vis - mw, S.cssW - vis);
    v.y = clamp(v.y, vis - mh, S.cssH - vis);
  }
  function updateZoomUI() {
    $('zoom-readout').textContent = (S.view.scale < 10 ? S.view.scale.toFixed(2) : S.view.scale.toFixed(1)) + ' px/格';
    $('zoom-fit-btn').classList.toggle('active', S.view.fit);
    $('stage').classList.toggle('zoomed', !S.view.fit);
  }
  function fitView(redraw) {
    const cw = S.cssW || $('stage').clientWidth, ch = S.cssH || $('stage').clientHeight;
    if (!cw || !ch) return;
    const side = 28, top = 106, bottom = 62;
    const s = Math.min((cw - side * 2) / W, (ch - top - bottom) / H);
    S.view.scale = clamp(s, 1.25, 18); S.view.fit = true;
    S.view.x = (cw - W * S.view.scale) / 2;
    S.view.y = top + (ch - top - bottom - H * S.view.scale) / 2;
    if (redraw !== false) drawCanvas();
    updateZoomUI(); updateCursor();
  }
  function drawCanvas() {
    const cv = $('map-canvas'), ctx = cv.getContext('2d'); if (!S.surface || !cv.width) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); ctx.imageSmoothingEnabled = false;
    const v = S.view, mw = W * v.scale, mh = H * v.scale;
    // 地图下的一层硬阴影，让纸面像一张摊在工作台上的舆图
    ctx.fillStyle = 'rgba(0, 0, 0, .38)'; ctx.fillRect(Math.round(v.x + 9), Math.round(v.y + 9), Math.round(mw), Math.round(mh));
    ctx.drawImage(S.surface, 0, 0, W * SS, H * SS, v.x, v.y, mw, mh);
    ctx.strokeStyle = 'rgba(244, 241, 232, .42)'; ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(v.x) + .5, Math.round(v.y) + .5, Math.round(mw) - 1, Math.round(mh) - 1);
    // 起点标记：试走时旅人从这里落脚
    const sx = v.x + (S.map.spawn.x + 0.5) * v.scale, sy = v.y + S.map.spawn.y * v.scale;
    if (sx > v.x && sx < v.x + mw) {
      const r = Math.max(4, Math.min(7, v.scale * 1.5));
      ctx.beginPath(); ctx.moveTo(sx, sy - 4); ctx.lineTo(sx + r, sy - 4 - r); ctx.lineTo(sx, sy - 4 - r * 2); ctx.lineTo(sx - r, sy - 4 - r); ctx.closePath();
      ctx.fillStyle = PA.PAPER; ctx.fill(); ctx.strokeStyle = PA.INK; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = PA.INK; ctx.beginPath(); ctx.arc(sx, sy - 4 - r, Math.max(1, r * 0.22), 0, Math.PI * 2); ctx.fill();
    }
  }
  function requestDraw() {
    if (S.drawRaf) return;
    S.drawRaf = requestAnimationFrame(() => { S.drawRaf = 0; drawCanvas(); });
  }
  function requestSurface() {
    if (S.surfaceRaf) return;
    S.surfaceRaf = requestAnimationFrame(() => {
      S.surfaceRaf = 0; renderSurface(); drawCanvas();
    });
  }
  function zoomAt(factor, clientX, clientY) {
    const canvas = $('map-canvas'), r = canvas.getBoundingClientRect(), v = S.view;
    const px = clientX == null ? r.width / 2 : clientX - r.left;
    const py = clientY == null ? r.height / 2 : clientY - r.top;
    const ns = clamp(v.scale * factor, 1.2, 44); if (Math.abs(ns - v.scale) < 0.0001) return;
    const tx = (px - v.x) / v.scale, ty = (py - v.y) / v.scale;
    v.scale = ns; v.x = px - tx * ns; v.y = py - ty * ns; v.fit = false;
    clampView(); updateZoomUI(); updateCursor(); requestDraw();
  }
  function focusBiome(id) {
    const info = Forge.BIOME_LABELS[id]; if (!info) return;
    const cw = S.cssW, ch = S.cssH, scale = Math.min(6.6, cw / (info.to - info.from + 18));
    const centers = [91, 251, 377], grounds = [44, 51, 40];
    S.view.scale = scale; S.view.fit = false;
    S.view.x = cw / 2 - centers[id] * scale;
    S.view.y = Math.round(ch * 0.5 - grounds[id] * scale);
    clampView(); updateZoomUI(); updateCursor(); requestDraw();
    showToast('走近 ' + info.name + ' · 滚轮可继续缩放，按住空格拖动');
  }
  function pointInStage(e) {
    const r = $('map-canvas').getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function tileAtPoint(p) {
    const tx = Math.floor((p.x - S.view.x) / S.view.scale), ty = Math.floor((p.y - S.view.y) / S.view.scale);
    return { tx, ty, inside: tx >= 0 && tx < W && ty >= 0 && ty < H };
  }
  function updateCursor() {
    const el = $('map-cursor'), h = S.hover, v = S.view;
    if (S.previewOpen || !h.inside || S.spaceKey || S.tool === 'pan' || S.pan) { el.hidden = true; return; }
    if (outOfMap(h.tx, h.ty)) { el.hidden = true; return; }
    let tx = h.tx, ty = h.ty, w = 1, hh = 1, kind = '';
    if (S.tool === 'stamp') {
      if (!S.stamp) { el.hidden = true; return; }
      const def = Forge.COMPONENT_BY_ID[S.stamp]; tx -= def.ax; ty -= def.ay; w = def.w; hh = def.h; kind = 'stamp';
    } else if (S.tool === 'brush' || S.tool === 'eraser') {
      const half = Math.floor(S.size / 2); tx -= half; ty -= half; w = hh = S.size;
      kind = S.tool === 'eraser' ? 'eraser' : '';
    } else if (S.tool === 'picker') kind = 'picker';
    el.hidden = false; el.className = kind;
    const x = v.x + tx * v.scale, y = v.y + ty * v.scale, sw = w * v.scale, sh = hh * v.scale;
    el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    el.style.width = Math.round(sw) + 'px'; el.style.height = Math.round(sh) + 'px';
  }
  function resizeStage() {
    const stage = $('stage'), cw = stage.clientWidth, ch = stage.clientHeight; if (cw < 2 || ch < 2) return;
    const oldW = S.cssW, oldH = S.cssH, old = S.view;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cv = $('map-canvas'); cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    S.cssW = cw; S.cssH = ch; S.dpr = dpr;
    if (old.fit || !oldW) fitView(false);
    else {
      const cx = (oldW / 2 - old.x) / old.scale, cy = (oldH / 2 - old.y) / old.scale;
      old.x = cw / 2 - cx * old.scale; old.y = ch / 2 - cy * old.scale; clampView();
    }
    drawCanvas(); updateZoomUI(); updateCursor();
  }

  // ===================================================================== 指针 / 键盘
  function beginStroke(e, c) {
    const snap = takeSnapshot();
    S.stroke = { pointerId: e.pointerId, lx: c.tx, ly: c.ty, snap, dirty: false };
    if (paintFootprint(c.tx, c.ty)) { S.stroke.dirty = true; requestSurface(); }
    refreshHistoryUI();
  }
  function endStroke() {
    const st = S.stroke; if (!st) return; S.stroke = null;
    if (st.dirty) { pushHistorySnapshot(st.snap); markChanged(); requestSurface(); }
    else refreshHistoryUI();
  }
  function bindCanvasEvents() {
    const canvas = $('map-canvas');
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      if (S.previewOpen) return;
      if (S.stroke || S.pan) return;
      e.preventDefault();
      const p = pointInStage(e), c = tileAtPoint(p);
      S.hover = { tx: c.tx, ty: c.ty, inside: true }; updateCursor(); updateHoverReadout();
      const panRequested = e.button === 1 || e.button === 2 || S.tool === 'pan' || S.spaceKey;
      if (panRequested) {
        S.pan = { pointerId: e.pointerId, lx: e.clientX, ly: e.clientY, moved: false };
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        updateCursor(); return;
      }
      if (e.button !== 0 || !c.inside) return;
      if (['fill','spawn','decor','remove'].includes(S.tool)) {
        const brush=currentBrush();
        const op={x:c.tx,y:c.ty,op:S.tool==='remove'?'decor':S.tool};
        if(op.op==='decor'){op.sprite=S.tool==='remove'?null:S.sprite;op.scale=2;}
        if(op.op==='fill')op.tile=brush.kind==='liquid'?'WATER':IW.TILES[brush.id].key;
        try { commitMap(LevelKit.edit(S.map,[op]));showToast('已应用 · '+c.tx+', '+c.ty); }
        catch(err){showToast(err.message,'error');}return;
      }
      if (S.tool === 'picker') { pickAt(c.tx, c.ty); return; }
      if (S.tool === 'stamp') { if (!S.stamp) showToast('先从左侧选一枚小组件'); else stampAt(c.tx, c.ty); return; }
      if (S.tool === 'brush' || S.tool === 'eraser') {
        beginStroke(e, c);
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
    });
    canvas.addEventListener('pointermove', e => {
      if (S.previewOpen) return;
      const p = pointInStage(e), c = tileAtPoint(p);
      S.hover = { tx: c.tx, ty: c.ty, inside: true }; updateHoverReadout();
      if (S.pan && S.pan.pointerId === e.pointerId) {
        const dx = e.clientX - S.pan.lx, dy = e.clientY - S.pan.ly;
        if (dx || dy) { S.view.x += dx; S.view.y += dy; S.pan.lx = e.clientX; S.pan.ly = e.clientY; S.pan.moved = true; S.view.fit = false; clampView(); updateZoomUI(); requestDraw(); }
        updateCursor(); return;
      }
      if (S.stroke && S.stroke.pointerId === e.pointerId) {
        if (c.tx !== S.stroke.lx || c.ty !== S.stroke.ly) {
          if (paintLine(S.stroke.lx, S.stroke.ly, c.tx, c.ty)) { S.stroke.dirty = true; requestSurface(); }
          S.stroke.lx = c.tx; S.stroke.ly = c.ty;
        }
      }
      updateCursor();
    });
    const finishPointer = e => {
      if (S.pan && S.pan.pointerId === e.pointerId) { S.pan = null; }
      if (S.stroke && S.stroke.pointerId === e.pointerId) endStroke();
      try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      updateCursor();
    };
    canvas.addEventListener('pointerup', finishPointer);
    canvas.addEventListener('pointercancel', finishPointer);
    canvas.addEventListener('pointerleave', () => {
      if (S.stroke || S.pan) return;
      S.hover.inside = false; updateCursor(); updateHoverReadout();
    });
    canvas.addEventListener('pointerenter', e => {
      if (S.stroke || S.pan || S.previewOpen) return;
      const c = tileAtPoint(pointInStage(e)); S.hover = { tx: c.tx, ty: c.ty, inside: true }; updateCursor(); updateHoverReadout();
    });
    canvas.addEventListener('wheel', e => {
      if (S.previewOpen) return;
      e.preventDefault();
      const intensity = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      zoomAt(Math.exp(-clamp(intensity, -500, 500) * 0.0016), e.clientX, e.clientY);
    }, { passive: false });
  }
  function bindKeys() {
    window.addEventListener('keydown', e => {
      if (S.previewOpen) return;
      if(document.querySelector('dialog[open]'))return;
      const t = e.target, tag = t && t.tagName, typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag==='SELECT' || (t && t.isContentEditable);
      if (e.code === 'Space' && !typing) {
        e.preventDefault();
        if (!S.spaceKey) { S.spaceKey = true; updateCursor(); }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); saveMap(); return; }
      if (typing) {
        if (e.code === 'Enter' && t.id === 'seed-input') { e.preventDefault(); generateFromInput(); t.blur(); }
        else if (e.code === 'Escape') t.blur();
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
      if (mod || e.altKey) return;
      if (e.code === 'KeyB') { e.preventDefault(); setTool('brush'); }
      else if (e.code === 'KeyE') { e.preventDefault(); setTool('eraser'); }
      else if (e.code === 'KeyI') { e.preventDefault(); setTool('picker'); }
      else if (e.code === 'KeyH') { e.preventDefault(); setTool('pan'); }
      else if (e.code === 'Equal' || e.code === 'NumpadAdd') { e.preventDefault(); zoomAt(1.25); }
      else if (e.code === 'Minus' || e.code === 'NumpadSubtract') { e.preventDefault(); zoomAt(0.8); }
      else if (e.code === 'Digit0') { e.preventDefault(); fitView(); }
      else if (e.code === 'BracketLeft') { setBrushSize(S.size - 2); }
      else if (e.code === 'BracketRight') { setBrushSize(S.size + 2); }
      else if (e.code === 'Escape') { if (S.tool === 'stamp' || S.tool === 'pan') setTool('brush'); }
    });
    window.addEventListener('keyup', e => { if (e.code === 'Space') { S.spaceKey = false; updateCursor(); } });
    window.addEventListener('blur', () => {
      S.spaceKey = false; updateCursor();
      if (S.stroke) endStroke();
    });
  }

  // ===================================================================== 生成 / 保存 / 文件
  function resetEditingState() {
    S.history.length = 0; S.future.length = 0; S.stroke = null; S.pan = null;
    S.tool = 'brush'; S.tab = 'brushes'; S.stamp = null; S.saved = false;
  }
  function adoptMap(map, fit) {
    S.map = map; resetEditingState();
    $('seed-input').value = map.seedText;
    refreshMapHead(); refreshStatsUI(); refreshModeUI(); refreshHistoryUI();
    if (fit) { S.view.fit = true; fitView(false); }
    renderSurface(); drawCanvas();
  }
  function generateFromInput() {
    if (S.stroke) return;
    const raw = $('seed-input').value.trim() || Forge.DEFAULT_SEED_TEXT;
    const t0 = performance.now();
    const map = LevelKit.generate({seed:raw,style:$('style').value});
    const ms = Math.round(performance.now() - t0);
    adoptMap(map, true);
    showToast('「' + map.name + '」已生成 · ' + ms + ' ms · ' + map.features.length + ' 枚组件');
  }
  function generateSeed(seedText) { $('seed-input').value = String(seedText); generateFromInput(); }
  function randomGenerate() {
    if (S.stroke) return;
    let n = 0;
    try { const a = new Uint32Array(1); crypto.getRandomValues(a); n = a[0] % 900000000; } catch (err) { n = Math.floor(Math.random() * 900000000); }
    generateSeed(String(100000000 + n));
  }
  function saveMap() {
    if (Forge.storageSave(S.map)) { S.saved = true; refreshSaveUI(); showToast('已保存到浏览器 · 刷新后仍可继续'); }
    else showToast('保存失败：浏览器本地存储不可用或已满', 'error');
  }
  function exportText() { return JSON.stringify(Forge.exportObject(S.map)); }
  function exportMap() {
    const text = exportText(), safe = String(S.map.seedText).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 24) || 'map';
    const blob = new Blob([text + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'inkwild-forge-' + safe + '.json'; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('已导出地图 JSON · ' + Math.round(text.length / 1024) + ' KB');
  }
  function importText(text) {
    let obj; try { obj = JSON.parse(text); } catch (err) { throw new Error('文件不是有效的 JSON'); }
    const map = Forge.importObject(obj);
    adoptMap(map, true); showToast('已导入「' + map.name + '」');
    return map;
  }
  function bindTopbar() {
    $('generate-btn').addEventListener('click', generateFromInput);
    $('dice-btn').addEventListener('click', randomGenerate);
    $('undo-btn').addEventListener('click', undo);
    $('redo-btn').addEventListener('click', redo);
    $('save-btn').addEventListener('click', saveMap);
    $('export-btn').addEventListener('click', exportMap);
    $('import-btn').addEventListener('click', () => $('import-file').click());
    $('import-file').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      f.text().then(text => { try { importText(text); } catch (err) { showToast('导入失败：' + err.message, 'error'); } })
        .catch(() => showToast('导入失败：无法读取文件', 'error'))
        .finally(() => { e.target.value = ''; });
    });
    $('preview-btn').addEventListener('click', () => { if (preview) preview.openMap(S.map); });
    $('zoom-in-btn').addEventListener('click', () => zoomAt(1.25));
    $('zoom-out-btn').addEventListener('click', () => zoomAt(0.8));
    $('zoom-fit-btn').addEventListener('click', () => fitView());
    document.querySelectorAll('[data-focus]').forEach(b => b.addEventListener('click', () => focusBiome(Number(b.dataset.focus))));
    $('tool-row').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
    document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    $('size-group').addEventListener('click', e => { const b = e.target.closest('[data-size]'); if (b) setBrushSize(Number(b.dataset.size)); });
  }

  // ===================================================================== 实机试走：把这张地图装进真正的 IW.Game
  class RoamPreview {
    constructor() {
      this.game = null; this.renderer = null; this.open = false; this.zoneTimer = 0;
    }
    ensure() {
      if (this.game) return;
      const self = this, canvas = $('play-canvas');
      this.renderer = new IW.Renderer(canvas);
      const ui = {
        modal: null, toast() {}, banner() {}, flashSaved() {}, refreshHotbar() {}, refreshInventory() {}, refreshChest() {},
        updateFast() {}, handleModalKey() { return false; }, confirm() {}, showLore() {}, showEnding() {},
        openInventory() {}, openChest() {}, openMap() {}, showDeath() {}, openPause() { self.close(); }
      };
      this.game = new IW.Game(canvas, this.renderer, ui, {});
      this.renderer.game = this.game;
      $('preview-exit').addEventListener('click', () => this.close());
    }
    applyMap(map) {
      const g = this.game, w = g.world;
      w.tiles.set(map.tiles); w.walls.set(map.walls); w.liquids.set(map.liquids);
      w.decor = structuredClone(map.decor || []);
      w.explored.fill(1); w.sy.set(Forge.computeSy(map)); w.lakeTop.fill(-1);
      w.landmarks = []; w.waystonePos = []; w.genChests = {};
      w.campY = map.spawn.y;
      w.spawn = { x: (map.spawn.x + 0.5) * TS, y: map.spawn.y * TS };
      g.chests = {}; g.waystones = [false, false, false]; g.flags = { bossDefeated: false, bossSpawned: false };
      g.questsDone = []; g.questIndex = 0; g.spawn = { x: w.spawn.x, y: w.spawn.y };
      g.hotbar = new Array(10).fill(null); g.bag = IW.emptyBag(); g.sel = 0;
      g.time = 90; g.weather = 'clear'; g.dayInfo = g.getDayInfo();
      const p = g.player = g.makePlayer(w.spawn.x, w.spawn.y - 23.5);
      p.maxHp = 100; p.hp = 100; p.breath = 10;
      g.resetRuntime();
      g.animTime = 0; g.stats.playTime = 0;
      g.cam = { x: p.x, y: p.y - 20 }; g.snapCamera();
      g._lastMood = '';
    }
    openMap(source) {
      if (this.open) return;
      this.ensure();
      const map = Forge.cloneMap(source), g = this.game;
      S.previewOpen = true; $('play-overlay').hidden = false;
      $('play-title').textContent = map.name;
      g.active = false;
      g.syncQuests = function () {}; g.save = function () { return false; }; g.tryInteract = function () {};
      g.updateSpawning = function () {}; g.updateWeather = function () {};
      g.updateEnvironment = function () { this.time = 90; this.dayInfo = this.getDayInfo(); };
      g.damagePlayer = function () { return false; };
      try { IW.audio.setEnabled(false); } catch (err) { /* ignore */ }
      g.newGame(map.seed, map.seedText);
      this.applyMap(map);
      g.ui = this.game.ui;
      g.paused = false; g.acc = 0; g.lastTs = performance.now();
      if (!g.active) g.start();
      this.open = true; this.map = map;
      clearInterval(this.zoneTimer);
      this.zoneTimer = setInterval(() => {
        if (!this.open || !this.game) return;
        $('play-zone').textContent = this.game.zoneInfo || (IW.BIOMES[Forge.biomeAtX(Math.floor(this.game.player.x / TS))] || { name: '墨野' }).name;
      }, 180);
      updateCursor();
    }
    close() {
      if (!this.open) return;
      this.open = false; S.previewOpen = false; clearInterval(this.zoneTimer);
      if (this.game) { this.game.stop(); this.game.releaseInputs(); this.game.keys.clear(); this.game.cursor.inside = false; }
      $('play-overlay').hidden = true;
      updateCursor(); refreshModeUI();
      showToast('已回到工坊 · 地图未改动');
    }
  }

  // ===================================================================== 启动
  function boot() {
    S.surface = document.createElement('canvas'); S.surface.width = W * SS; S.surface.height = H * SS;
    S.renderer = new IW.Renderer(S.surface);
    preview = new RoamPreview();
    const saved = Forge.storageLoad();
    S.map = saved || Forge.generate(Forge.DEFAULT_SEED_TEXT);
    S.saved = !!saved;
    $('seed-input').value = S.map.seedText;
    buildSidebar();
    refreshMapHead(); refreshStatsUI(); refreshModeUI(); refreshHistoryUI();
    renderSurface();
    bindCanvasEvents(); bindKeys(); bindTopbar();
    const ro = new ResizeObserver(() => resizeStage()); ro.observe($('stage'));
    resizeStage(); fitView(false); drawCanvas(); updateZoomUI(); updateHoverReadout();
    window.INK_FORGE = {
      state: S, core: Forge,commitMap,showToast,
      get map() { return S.map; },
      generateFromInput, generateSeed, randomGenerate, adoptMap, selectBrush, selectStamp, setTool, switchTab, setBrushSize,
      undo, redo, saveMap, exportText, exportMap, importText, fitView, zoomAt, focusBiome, requestSurface, renderSurface,
      get preview() { return preview; }
    };
    if (!saved) showToast('三境已铺开 · 按 B 画画，或切到「小组件」盖一座拱门', 'info');
  }
  boot();
})();
