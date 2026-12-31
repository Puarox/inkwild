/* 墨野 INKWILD — 核心玩法：玩家、挖掘、建造、战斗、敌人、Boss、任务与存档 */
(function () {
  'use strict';
  const IW = window.IW;
  const TS = IW.TS, W = IW.W, H = IW.H, TILE = IW.TILE, TILES = IW.TILES, ITEMS = IW.ITEMS;
  const DAY_LEN = IW.DAY_LEN, NIGHT_LEN = IW.NIGHT_LEN, CYCLE = IW.CYCLE;
  const STEP = 1 / 60;
  const MOVE = 232, ACCEL = 2600, AIR_ACCEL = 1750, GRAV = 1760, JUMP = 620;
  const DASH_SPEED = 640, DASH_TIME = 0.165, DASH_CD = 1.0;
  const REACH = 5.4; // 格
  const MAX_ENEMIES = 8;

  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sign = v => v < 0 ? -1 : (v > 0 ? 1 : 0);
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function approach(v, target, delta) { return v < target ? Math.min(v + delta, target) : Math.max(v - delta, target); }
  function overlapRectCircle(rx, ry, rw, rh, cx, cy, cr) {
    const nx = clamp(cx, rx, rx + rw), ny = clamp(cy, ry, ry + rh);
    return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) <= cr * cr;
  }

  const ENEMY_DEFS = {
    slime: { name: '墨团', w: 26, h: 22, r: 15, hp: 34, dmg: 10, speed: 76, ai: 'slime', burns: false, xp: 1 },
    bat: { name: '夜蝠', w: 24, h: 18, r: 13, hp: 22, dmg: 8, speed: 158, ai: 'fly', burns: true, xp: 1 },
    ghoul: { name: '游魂', w: 22, h: 44, r: 17, hp: 56, dmg: 14, speed: 74, ai: 'walker', burns: true, xp: 2 },
    skeleton: { name: '骸骨', w: 22, h: 44, r: 17, hp: 66, dmg: 16, speed: 68, ai: 'walker', burns: false, xp: 2 },
    eye: { name: '墨瞳', w: 28, h: 28, r: 14, hp: 44, dmg: 12, speed: 112, ai: 'ranged', burns: false, xp: 2 },
    eyeling: { name: '蚀月之瞳', w: 20, h: 20, r: 11, hp: 22, dmg: 8, speed: 160, ai: 'fly', burns: false, xp: 0 }
  };

  const INTERACTIVE = {};
  INTERACTIVE[TILE.WORKBENCH] = 'workbench'; INTERACTIVE[TILE.FURNACE] = 'furnace'; INTERACTIVE[TILE.ANVIL] = 'anvil';
  INTERACTIVE[TILE.CHEST] = 'chest'; INTERACTIVE[TILE.ALTAR] = 'altar'; INTERACTIVE[TILE.CAMPFIRE] = 'campfire';
  INTERACTIVE[TILE.WAYSTONE] = 'waystone';
  const STATION_TILE = { workbench: TILE.WORKBENCH, furnace: TILE.FURNACE, anvil: TILE.ANVIL, campfire: TILE.CAMPFIRE };

  class Game {
    constructor(canvas, renderer, ui, app) {
      this.canvas = canvas; this.renderer = renderer; this.ui = ui; this.app = app;
      this.active = false; this.keys = new Set(); this.inputQueue = { jump: false, dash: false };
      this.cursor = { sx: 0, sy: 0, wx: 0, wy: 0, tx: 0, ty: 0, inside: false, down: false, rdown: false, justDown: false };
      this.vw = 640; this.vh = 360; this.pxScale = 2; this.cssW = 1280; this.cssH = 720;
      this.animTime = 0; this.lastTs = 0; this.acc = 0; this._bound = false;
      this._loop = this._loop.bind(this);
      this._lastHudMood = 0; this._lastSavedAt = 0;
      this.paused = false;
      this.bindInput();
    }

    // ============================================================ 初始化 / 存档
    resetRuntime() {
      this.enemies = []; this.projectiles = []; this.drops = []; this.particles = []; this.floatTexts = [];
      this.nextUid = 1; this.boss = null; this.mining = null; this.interact = null;
      this.cameraShake = 0; this.flash = 0; this.autoSaveTimer = 20; this.revealTimer = 0; this.spawnTimer = 1.6;
      this.syncTimer = 0; this.ambientTimer = 0; this.deathTimer = 0; this.deathShown = false; this.deathFade = 0;
      this.moodTimer = 0; this._lastDay = Math.floor(this.time / CYCLE) + 1; this._lastMood = '';
      this.questToastLock = 0; this.hurtPulse = 0; this.endingPending = 0; this.endingShown = false;
      this.uiPrompt = null; this.modalOpenLast = false; this.inputQueue.jump = false; this.inputQueue.dash = false;
      this.cursor.down = false; this.cursor.justDown = false;
    }
    makePlayer(x, y) {
      return {
        x, y, w: 20, h: 46, vx: 0, vy: 0, onGround: false, facing: 1, hp: 100, maxHp: 100,
        invuln: 0, hurtTime: 0, dashTime: 0, dashCd: 0, dashDir: 1, airDash: true, dashInvuln: 0,
        maxStamina: 100, stamina: 100, staminaRegenDelay: 0,
        coyote: 0, jumpBuffer: 0, dropTimer: 0, attackCd: 0, useCd: 0, buildCd: 0, attackAnim: null, swingSeq: 0,
        breath: 10, inLiquid: false, headInLiquid: false, regenDelay: 0, regenTick: 0, walkPhase: 0, moving: false,
        stepTimer: 0, afterimages: [], drownTimer: 0, useToastCd: 0, dead: false, wasLiquid: false,
        errorCd: 0, landDustCd: 0, attackHeld: false
      };
    }
    newGame(seed, seedText) {
      this.seed = (seed >>> 0) || 0x1a2b3c4d; this.seedText = seedText || String(seed);
      this.world = new IW.World(this.seed);
      this.chests = {};
      for (const k of Object.keys(this.world.genChests)) this.chests[k] = this.cloneStacks(this.world.genChests[k], 20);
      this.time = 45;
      this.player = this.makePlayer(this.world.spawn.x, this.world.spawn.y - 23.5);
      this.hotbar = IW.starterHotbar(); this.bag = IW.emptyBag(); this.sel = 0;
      this.waystones = [false, false, false];
      this.flags = { bossDefeated: false, bossSpawned: false };
      this.stats = { treesChopped: 0, workbenchesPlaced: 0, ironSmelted: 0, ironWeaponCrafted: 0, mined: 0, placed: 0, kills: 0, deaths: 0, crafted: 0, playTime: 0, distance: 0 };
      this.questsDone = []; this.questIndex = 0;
      this.spawn = { x: this.world.spawn.x, y: this.world.spawn.y };
      this.resetRuntime();
      this.weather = 'clear'; this.updateWeather();
      if (this.renderer) this.renderer.resize(this);
      this.cam = { x: this.player.x, y: this.player.y - 20 }; this.snapCamera();
      this.world.reveal(Math.floor(this.player.x / TS), Math.floor(this.player.y / TS), 11);
      this.syncQuests(true);
    }
    cloneStacks(arr, len) {
      const out = new Array(len).fill(null);
      if (!arr) return out;
      for (let i = 0; i < len && i < arr.length; i++) {
        const s = arr[i]; if (s && ITEMS[s.id] && s.count > 0) out[i] = { id: s.id, count: Math.min(s.count, IW.maxStack(s.id)) };
      }
      return out;
    }
    loadGame(save) {
      this.seed = (save.seed >>> 0) || 0x1a2b3c4d; this.seedText = save.seedText || String(this.seed);
      this.world = new IW.World(this.seed);
      if (save.layers) this.world.loadLayers(save.layers);
      this.chests = {};
      if (save.chests) for (const k of Object.keys(save.chests)) this.chests[k] = this.cloneStacks(save.chests[k], 20);
      this.time = Number.isFinite(save.time) ? save.time : 45;
      const sp = this.world.spawn;
      this.spawn = { x: sp.x, y: sp.y };
      const pd = save.player || {};
      this.player = this.makePlayer(Number.isFinite(pd.x) ? pd.x : sp.x, Number.isFinite(pd.y) ? pd.y : sp.y - 23.5);
      this.player.maxHp = clamp(pd.maxHp || 100, 100, 1000); this.player.hp = clamp(pd.hp || this.player.maxHp, 1, this.player.maxHp);
       this.player.breath = clamp(pd.breath == null ? 10 : pd.breath, 0, 10); this.player.facing = pd.facing === -1 ? -1 : 1;
       this.player.stamina = clamp(pd.stamina == null ? 100 : pd.stamina, 0, 100);
      this.hotbar = this.cloneStacks(save.hotbar, 10); this.bag = this.cloneStacks(save.bag, 30);
      this.sel = clamp(save.sel || 0, 0, 9);
      this.waystones = [false, false, false]; if (Array.isArray(save.waystones)) for (let i = 0; i < 3; i++) this.waystones[i] = !!save.waystones[i];
      this.flags = Object.assign({ bossDefeated: false, bossSpawned: false }, save.flags || {}); this.flags.bossSpawned = false;
      this.stats = Object.assign({ treesChopped: 0, workbenchesPlaced: 0, ironSmelted: 0, ironWeaponCrafted: 0, mined: 0, placed: 0, kills: 0, deaths: 0, crafted: 0, playTime: 0, distance: 0 }, save.stats || {});
      this.questsDone = Array.isArray(save.questsDone) ? save.questsDone.slice() : [];
      this.questIndex = this.questsDone.length;
      this.resetRuntime();
      this.weather = save.weather || 'clear'; this.updateWeather();
      if (this.renderer) this.renderer.resize(this);
      this.cam = { x: this.player.x, y: this.player.y - 20 }; this.snapCamera();
      this.world.reveal(Math.floor(this.player.x / TS), Math.floor(this.player.y / TS), 11);
      this.syncQuests(true);
    }
    getSaveObject() {
      const p = this.player;
      return {
        v: 1, seed: this.seed, seedText: this.seedText, savedAt: Date.now(), time: this.time, weather: this.weather,
         player: { x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, breath: p.breath, facing: p.facing, stamina: p.stamina },
        hotbar: this.hotbar.map(s => s ? { id: s.id, count: s.count } : null),
        bag: this.bag.map(s => s ? { id: s.id, count: s.count } : null),
        sel: this.sel, chests: JSON.parse(JSON.stringify(this.chests)),
        waystones: this.waystones.slice(), flags: Object.assign({}, this.flags),
        stats: Object.assign({}, this.stats), questsDone: this.questsDone.slice(), questIndex: this.questIndex,
        layers: this.world.serializeLayers()
      };
    }
    save(quiet) {
      try {
        const data = this.getSaveObject();
        localStorage.setItem(IW.SAVE_KEY, JSON.stringify(data));
        this._lastSavedAt = Date.now();
        if (!quiet && this.ui) this.ui.toast('旅程已存档', { mark: '▣', text: '墨野记住了你走过的每一步。' });
        if (this.ui) this.ui.flashSaved();
        return true;
      } catch (err) {
        if (!quiet && this.ui) this.ui.toast('存档失败', { mark: '!', text: '浏览器禁止了本地存储，或空间不足。' });
        return false;
      }
    }
    hasSave() {
      try { const s = localStorage.getItem(IW.SAVE_KEY); return !!(s && s.length > 50); } catch (e) { return false; }
    }
    readSave() {
      try { const s = localStorage.getItem(IW.SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
    }

    // ============================================================ 输入
    bindInput() {
      if (this._bound) return; this._bound = true;
      this._onKeyDown = e => this.onKeyDown(e); this._onKeyUp = e => this.onKeyUp(e);
      this._onMouseMove = e => this.onMouseMove(e); this._onMouseDown = e => this.onMouseDown(e);
      this._onMouseUp = e => this.onMouseUp(e); this._onWheel = e => this.onWheel(e);
      this._onContext = e => { if (this.active && e.target === this.canvas) e.preventDefault(); };
      this._onBlur = () => { this.keys.clear(); this.cursor.down = false; this.cursor.rdown = false; this.cursor.justDown = false; };
      window.addEventListener('keydown', this._onKeyDown, { passive: false });
      window.addEventListener('keyup', this._onKeyUp);
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mousedown', this._onMouseDown);
      window.addEventListener('mouseup', this._onMouseUp);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      this.canvas.addEventListener('contextmenu', this._onContext);
      window.addEventListener('blur', this._onBlur);
      this.canvas.addEventListener('mouseenter', () => { this.cursor.inside = true; });
      this.canvas.addEventListener('mouseleave', () => { this.cursor.inside = false; });
    }
    onKeyDown(e) {
      if (!this.active) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (this.ui && this.ui.modal) { if (this.ui.handleModalKey && this.ui.handleModalKey(e)) { e.preventDefault(); } return; }
      const c = e.code;
      if (c === 'Tab' || c === 'Space' || c.indexOf('Arrow') === 0 || c === 'F1' || c === 'Digit0') e.preventDefault();
      if (e.repeat) { this.keys.add(c); return; }
      this.keys.add(c);
      if (/^Digit[1-9]$/.test(c)) { this.selectSlot(Number(c.slice(5)) - 1); return; }
      if (/^Numpad[1-9]$/.test(c)) { this.selectSlot(Number(c.slice(6)) - 1); return; }
      if (c === 'Digit0' || c === 'Numpad0') { this.selectSlot(9); return; }
      if (c === 'KeyE' || c === 'Tab') { this.ui.openInventory(); return; }
      if (c === 'KeyM') { this.ui.openMap(); return; }
      if (c === 'KeyP' || c === 'Escape') { this.ui.openPause(); return; }
      if (c === 'KeyF') { this.tryInteract(); return; }
      if (c === 'KeyQ') { this.quickHeal(); return; }
      if (c === 'Space' || c === 'KeyW' || c === 'ArrowUp') { this.inputQueue.jump = true; return; }
      if (c === 'ShiftLeft' || c === 'ShiftRight') { this.inputQueue.dash = true; return; }
    }
    onKeyUp(e) { this.keys.delete(e.code); }
    mouseCSS(e) { const r = this.canvas.getBoundingClientRect(); this.cursor.sx = (e.clientX - r.left) * (this.cssW / r.width); this.cursor.sy = (e.clientY - r.top) * (this.cssH / r.height); }
    onMouseMove(e) { this.mouseCSS(e); this.cursor.inside = true; this.updateCursorWorld(); }
    onMouseDown(e) {
      if (!this.active || (this.ui && this.ui.modal)) return;
      this.mouseCSS(e); this.cursor.inside = true; this.updateCursorWorld();
      if (e.button === 0) { this.cursor.down = true; this.cursor.justDown = true; e.preventDefault(); }
      else if (e.button === 2) { this.cursor.rdown = true; e.preventDefault(); this.tryInteract(); }
    }
    onMouseUp(e) {
      if (e.button === 0) { this.cursor.down = false; this.cursor.justDown = false; }
      if (e.button === 2) this.cursor.rdown = false;
    }
    onWheel(e) {
      if (!this.active || (this.ui && this.ui.modal)) return;
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1; this.selectSlot((this.sel + dir + 10) % 10);
    }
    releaseInputs() { this.cursor.down = false; this.cursor.rdown = false; this.cursor.justDown = false; this.inputQueue.jump = false; this.inputQueue.dash = false; this.mining = null; }
    isJumpHeld() { return this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp'); }
    isDownHeld() { return this.keys.has('KeyS') || this.keys.has('ArrowDown'); }
    selectSlot(i) {
      i = ((i % 10) + 10) % 10; if (this.sel === i) return;
      this.sel = i; this.resetMining(); if (this.ui) { this.ui.refreshHotbar(this); IW.audio.sfx('select'); }
    }

    // ============================================================ 主循环
    start() {
      if (this.active) return; this.active = true; this.lastTs = performance.now(); this.acc = 0;
      requestAnimationFrame(this._loop);
    }
    _loop(ts) {
      if (!this.active) return;
      requestAnimationFrame(this._loop);
      let dt = (ts - this.lastTs) / 1000; this.lastTs = ts;
      if (!Number.isFinite(dt) || dt < 0) dt = 0; dt = Math.min(dt, 0.05);
      const modal = !!(this.ui && this.ui.modal);
      if (modal !== this.modalOpenLast) { this.modalOpenLast = modal; if (modal) this.releaseInputs(); this.acc = 0; }
      if (!modal && !this.paused && this.world) {
        this.acc += dt; let n = 0;
        while (this.acc >= STEP && n < 4) { this.step(STEP); this.acc -= STEP; n++; }
        if (n >= 4) this.acc = 0;
      }
      if (this.world) {
        this.renderer.render(this, dt);
        if (performance.now() - this._lastHudMood > 80) { this._lastHudMood = performance.now(); if (this.ui) this.ui.updateFast(this); }
      }
    }
    stop() { this.active = false; }
    destroy() {
      this.active = false;
      window.removeEventListener('keydown', this._onKeyDown); window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('mouseup', this._onMouseUp); window.removeEventListener('blur', this._onBlur);
      this.canvas.removeEventListener('mousemove', this._onMouseMove); this.canvas.removeEventListener('mousedown', this._onMouseDown);
      this.canvas.removeEventListener('wheel', this._onWheel); this.canvas.removeEventListener('contextmenu', this._onContext);
      this._bound = false;
    }

    step(dt) {
      this.animTime += dt; this.stats.playTime += dt; this.time += dt;
      this.updateEnvironment(dt);
      this.updateCursorWorld();
      this.updatePlayer(dt);
      this.updateActions(dt);
      this.updateCamera(dt);
      this.updateEnemies(dt);
      this.updateBoss(dt);
      this.updateProjectiles(dt);
      this.updateDrops(dt);
      this.updateParticles(dt);
      this.updateSpawning(dt);
      this.updateWorldTimers(dt);
      this.cameraShake = Math.max(0, this.cameraShake - dt * 20);
      this.flash = Math.max(0, this.flash - dt * 1.8);
      this.hurtPulse = Math.max(0, this.hurtPulse - dt * 2.4);
    }

    // ============================================================ 环境 / 时间
    getDayInfo() {
      const tod = ((this.time % CYCLE) + CYCLE) % CYCLE;
      const day = Math.floor(this.time / CYCLE) + 1;
      const isNight = tod >= DAY_LEN;
      let nightAmt;
      if (tod < DAY_LEN - 38) nightAmt = 0;
      else if (tod < DAY_LEN) { const t = (tod - (DAY_LEN - 38)) / 38; nightAmt = t * t * (3 - 2 * t); }
      else if (tod < CYCLE - 36) nightAmt = 1;
      else { const t = (tod - (CYCLE - 36)) / 36; nightAmt = 1 - t * t * (3 - 2 * t); }
      let hours;
      if (!isNight) hours = 6 + (tod / DAY_LEN) * 12;
      else hours = 18 + ((tod - DAY_LEN) / NIGHT_LEN) * 12;
      hours = ((hours % 24) + 24) % 24;
      const hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60);
      return { tod, day, isNight, nightAmt, dayFrac: tod / DAY_LEN, nightFrac: (tod - DAY_LEN) / NIGHT_LEN, hh, mm, timeText: String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') };
    }
    updateEnvironment(dt) {
      const env = this.getDayInfo(); this.dayInfo = env;
      const day = env.day;
      if (day !== this._lastDay) { this._lastDay = day; this.updateWeather(); }
      // 音乐情绪
      this.moodTimer -= dt;
      if (this.moodTimer <= 0) {
        this.moodTimer = 0.45;
        const p = this.player, cx = Math.floor(p.x / TS), sy = this.world.sy[clamp(cx, 0, W - 1)];
        const depth = p.y / TS - sy;
        let mood = 'day';
        if (this.boss && !this.boss.dead) mood = 'boss';
        else if (depth > 7.5) mood = 'cave';
        else if (env.nightAmt > 0.45) mood = 'night';
        else if (this.boss && this.boss.dead) mood = 'victory';
        if (mood !== this._lastMood) { this._lastMood = mood; IW.audio.setMood(mood); }
      }
      if (this.endingPending > 0) {
        this.endingPending -= dt;
        if (this.endingPending <= 0 && !this.endingShown) { this.endingShown = true; if (this.ui) this.ui.showEnding(); }
      }
      this.autoSaveTimer -= dt;
      if (this.autoSaveTimer <= 0) { this.autoSaveTimer = 22; if (!this.player.dead) this.save(true); }
    }
    updateWeather() {
      const day = Math.floor(this.time / CYCLE) + 1;
      const r = IW.noise.hash2(day, 777, this.seed ^ 0x51ed);
      this.weather = day <= 2 ? 'clear' : (r < 0.26 ? 'rain' : 'clear');
    }
    biomeAtPlayer() {
      const p = this.player, tx = clamp(Math.floor(p.x / TS), 0, W - 1);
      const b = this.world.biomeAt(tx), sy = this.world.sy[tx];
      return { biome: b, depth: p.y / TS - sy, tx };
    }

    // ============================================================ 光标 / 相机
    updateCursorWorld() {
      const c = this.cursor;
      if (!this.cam) return;
      const k = (2 / (this.pxScale || 2));
      c.wx = this.cam.x - this.vw + c.sx * k; c.wy = this.cam.y - this.vh + c.sy * k;
      c.tx = Math.floor(c.wx / TS); c.ty = Math.floor(c.wy / TS);
    }
    snapCamera() {
      if (!this.cam) this.cam = { x: 0, y: 0 };
      const p = this.player; this.cam.x = p.x; this.cam.y = p.y - 20;
      this.clampCamera();
    }
    clampCamera() {
      const halfW = this.vw, halfH = this.vh; // 逻辑像素 * 2 = 世界像素的一半视野
      const worldW = W * TS, worldH = H * TS;
      this.cam.x = clamp(this.cam.x, halfW, worldW - halfW);
      this.cam.y = clamp(this.cam.y, halfH, worldH - halfH);
    }
    updateCamera(dt) {
      const p = this.player, c = this.cursor;
      const aimX = c.inside ? clamp((c.wx - p.x) * 0.12, -70, 70) : 0;
      const aimY = c.inside ? clamp((c.wy - p.y) * 0.09, -42, 42) : 0;
      const tx = p.x + clamp(p.vx * 0.15, -50, 50) + aimX;
      const ty = p.y - 22 + aimY;
      const f = 1 - Math.exp(-dt * 6.5);
      this.cam.x += (tx - this.cam.x) * f; this.cam.y += (ty - this.cam.y) * f;
      this.clampCamera();
    }
    shake(n) { this.cameraShake = Math.min(18, Math.max(this.cameraShake, n)); }

    // ============================================================ 世界访问与碰撞
    getTile(tx, ty) { return this.world.get(tx, ty); }
    tileAtWorld(wx, wy) { return this.world.get(Math.floor(wx / TS), Math.floor(wy / TS)); }
    isSolid(tx, ty) { const d = TILES[this.world.get(tx, ty)]; return !!(d && d.solid); }
    isSolidAtWorld(wx, wy) { return this.isSolid(Math.floor(wx / TS), Math.floor(wy / TS)); }
    liquidAtWorld(wx, wy) { const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS); if (!this.world.inb(tx, ty)) return false; return this.world.liquids[ty * W + tx] === 1; }
    wallAtWorld(wx, wy) { const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS); if (!this.world.inb(tx, ty)) return 0; return this.world.walls[ty * W + tx]; }
    boxCollides(x, y, w, h, withPlatforms, prevBottom, dropTimer) {
      const x0 = Math.floor((x - w / 2 + 0.01) / TS), x1 = Math.floor((x + w / 2 - 0.01) / TS);
      const y0 = Math.floor((y - h / 2 + 0.01) / TS), y1 = Math.floor((y + h / 2 - 0.01) / TS);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (tx < 0 || tx >= W || ty < 0 || ty >= H) return true;
        const id = this.world.tiles[ty * W + tx], d = TILES[id];
        if (d.solid) return true;
        if (withPlatforms && d.oneway && !(dropTimer > 0) && prevBottom != null && prevBottom <= ty * TS + 0.9) return true;
      }
      return false;
    }
    // 返回是否撞墙；会把 body.x 推出墙体并清零 vx
    moveBodyX(body, dx) {
      if (!dx) return false;
      body.x += dx;
      const x0 = Math.floor((body.x - body.w / 2 + 0.01) / TS), x1 = Math.floor((body.x + body.w / 2 - 0.01) / TS);
      const y0 = Math.floor((body.y - body.h / 2 + 0.01) / TS), y1 = Math.floor((body.y + body.h / 2 - 0.01) / TS);
      let hit = false, boundL = -Infinity, boundR = Infinity;
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (tx < 0 || tx >= W) { hit = true; if (tx < 0) boundL = Math.max(boundL, 0); else boundR = Math.min(boundR, W * TS); continue; }
        if (ty < 0 || ty >= H) continue;
        const d = TILES[this.world.tiles[ty * W + tx]];
        if (d.solid) { hit = true; if (dx > 0) boundR = Math.min(boundR, tx * TS); else boundL = Math.max(boundL, (tx + 1) * TS); }
      }
      if (hit) {
        if (dx > 0) body.x = Math.min(body.x, boundR - body.w / 2 - 0.01);
        else body.x = Math.max(body.x, boundL + body.w / 2 + 0.01);
        body.vx = 0;
      }
      return hit;
    }
    // 返回 {landed, hitCeil, floorTop}
    moveBodyY(body, dy, isPlayer) {
      const prevBottom = body.y + body.h / 2;
      body.y += dy;
      const x0 = Math.floor((body.x - body.w / 2 + 0.01) / TS), x1 = Math.floor((body.x + body.w / 2 - 0.01) / TS);
      const y0 = Math.floor((body.y - body.h / 2 + 0.01) / TS), y1 = Math.floor((body.y + body.h / 2 - 0.01) / TS);
      let hitTop = null, hitBottom = null;
      const drop = isPlayer ? body.dropTimer : 0;
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (tx < 0 || tx >= W) continue;
        if (ty < 0) { if (dy < 0) hitBottom = Math.max(hitBottom == null ? -Infinity : hitBottom, 0); continue; }
        if (ty >= H) { if (dy > 0) hitTop = Math.min(hitTop == null ? Infinity : hitTop, H * TS); continue; }
        const d = TILES[this.world.tiles[ty * W + tx]];
        if (d.solid) { if (dy > 0) hitTop = Math.min(hitTop == null ? Infinity : hitTop, ty * TS); else if (dy < 0) hitBottom = Math.max(hitBottom == null ? -Infinity : hitBottom, (ty + 1) * TS); }
        else if (isPlayer && d.oneway && dy > 0 && !(drop > 0) && prevBottom <= ty * TS + 0.9) {
          hitTop = Math.min(hitTop == null ? Infinity : hitTop, ty * TS);
        }
      }
      if (hitTop != null && dy >= 0) { body.y = hitTop - body.h / 2 - 0.01; body.vy = 0; return { landed: true, hitCeil: false, floorTop: hitTop }; }
      if (hitBottom != null && dy < 0) { body.y = hitBottom + body.h / 2 + 0.01; body.vy = 0; return { landed: false, hitCeil: true }; }
      return { landed: false, hitCeil: false };
    }

    // ============================================================ 玩家
    updatePlayer(dt) {
      const p = this.player;
      // 计时器
      for (const k of ['invuln', 'hurtTime', 'dashCd', 'dashInvuln', 'useCd', 'buildCd', 'dropTimer', 'attackCd', 'useToastCd', 'errorCd', 'landDustCd', 'staminaRegenDelay']) p[k] = Math.max(0, p[k] - dt);
      if (p.staminaRegenDelay <= 0 && p.dashTime <= 0) p.stamina = Math.min(p.maxStamina, p.stamina + (p.recovery || 28) * dt);
      if (p.attackAnim) { p.attackAnim.t += dt; if (p.attackAnim.t >= p.attackAnim.dur) p.attackAnim = null; }
      if (p.dashTime > 0) p.dashTime = Math.max(0, p.dashTime - dt);
      if (p.afterimages.length) { for (const a of p.afterimages) a.life -= dt; p.afterimages = p.afterimages.filter(a => a.life > 0); }
      if (p.dead) {
        this.deathTimer -= dt;
        if (this.deathTimer <= 0 && !this.deathShown && !(this.ui && this.ui.modal)) { this.deathShown = true; this.ui.showDeath(); }
        return;
      }
      const keys = this.keys;
      const ax = ((keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0) - ((keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0);
      const jumpHeld = this.isJumpHeld(), downHeld = this.isDownHeld();
      // 液体
      const centerLiq = this.liquidAtWorld(p.x, p.y + 4), headLiq = this.liquidAtWorld(p.x, p.y - p.h * 0.3);
      if (centerLiq && !p.wasLiquid) { this.spawnParticles(p.x, p.y + 14, 'ink', 8, { speed: 90, life: 0.5, kind: 'square' }); IW.audio.sfx('land'); }
      p.wasLiquid = centerLiq; p.inLiquid = centerLiq; p.headInLiquid = headLiq;
      if (headLiq) {
        p.breath -= dt;
        if (p.breath <= 0) { p.breath = 0; p.drownTimer += dt; if (p.drownTimer >= 0.85) { p.drownTimer = 0; this.damagePlayer(7, 0, { raw: true, noKnock: true }); } }
      } else { p.breath = Math.min(10, p.breath + dt * 3); p.drownTimer = 0; }
      if (p.inLiquid && jumpHeld && p.vy > 0) p.vy -= 560 * dt;
      // 地面与土狼时间
      const groundedBefore = p.onGround;
      if (p.onGround) { p.coyote = 0.1; p.airDash = true; } else p.coyote = Math.max(0, p.coyote - dt);
      // 跳跃
      if (this.inputQueue.jump) {
        this.inputQueue.jump = false;
        const underId = this.tileAtWorld(p.x, p.y + p.h / 2 + 3);
        if (downHeld && underId === TILE.PLATFORM && groundedBefore) {
          p.dropTimer = 0.24; p.y += 2.5; p.onGround = false; p.coyote = 0; IW.audio.sfx('select');
        } else p.jumpBuffer = 0.13;
      } else p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
      if (p.jumpBuffer > 0 && p.dashTime <= 0) {
        if (p.inLiquid) {
          p.vy = -270; p.jumpBuffer = 0; p.onGround = false; IW.audio.sfx('jump');
          this.spawnParticles(p.x, p.y + 20, 'ink', 5, { speed: 70, life: 0.4, kind: 'square' });
        } else if (groundedBefore || p.coyote > 0) {
          p.vy = -JUMP; p.onGround = false; p.coyote = 0; p.jumpBuffer = 0; p.coyote = 0; IW.audio.sfx('jump');
          this.spawnParticles(p.x, p.y + p.h / 2, 'dust', 5, { speed: 65, life: 0.35, kind: 'sq', dir: 0 });
        }
      }
      // 冲刺
      if (this.inputQueue.dash) {
        this.inputQueue.dash = false;
        if (p.dashCd <= 0 && p.dashTime <= 0 && (p.recovery ? groundedBefore && p.stamina >= 28 && !p.attackCd && !p.hurtTime && !p.drink : groundedBefore || p.airDash)) {
          const d = ax !== 0 ? ax : p.facing;
          if (p.recovery) { p.stamina -= 28; p.staminaRegenDelay = 0.55; }
          p.dashTime = p.recovery ? .32 : DASH_TIME; p.dashDir = d; p.dashCd = p.recovery ? .46 : DASH_CD; p.airDash = false; p.onGround = false; p.vy = 0;
          p.dashInvuln = p.recovery ? .24 : .22; p.afterimageTimer = 0;
          IW.audio.sfx('dash'); this.shake(2); this.spawnParticles(p.x - d * 6, p.y + 8, 'dust', 7, { speed: 80, life: 0.35, kind: 'sq', dir: -d });
        }
      }
      // 水平移动
      if (p.dashTime > 0) {
        p.vx = p.dashDir * (p.recovery ? 375 : DASH_SPEED); p.vy = 0;
        p.afterimageTimer = (p.afterimageTimer || 0) - dt;
        if (p.afterimageTimer <= 0) { p.afterimageTimer = 0.028; p.afterimages.push({ x: p.x, y: p.y, facing: p.facing, life: 0.2, max: 0.2, anim: p.walkPhase }); }
      } else {
        const maxSpd = MOVE * (p.drink ? .12 : p.pending ? .3 : p.inLiquid ? .58 : 1);
        const acc = (p.onGround ? ACCEL : AIR_ACCEL) * (p.inLiquid ? 0.55 : 1);
        if (ax !== 0) { p.vx = approach(p.vx, ax * maxSpd, acc * dt); if (!p.attackAnim) p.facing = ax; }
        else p.vx = approach(p.vx, 0, (p.onGround ? 3200 : 500) * dt);
      }
      // 重力
      if (p.dashTime <= 0) {
        if (p.inLiquid) { p.vy += GRAV * 0.3 * dt; p.vy = Math.min(p.vy, 165); }
        else { p.vy += GRAV * (p.vy < 0 && jumpHeld ? 0.82 : 1) * dt; p.vy = Math.min(p.vy, 1060); }
        if (!jumpHeld && p.vy < -220 && !p.inLiquid) p.vy += 1700 * dt;
      }
      const vxBefore = p.vx, dx = p.vx * dt;
      p.onGround = false;
      let hitWall = false;
      if (dx !== 0) {
        const oldX = p.x;
        hitWall = this.moveBodyX(p, dx);
        if (hitWall) {
          if (p.dashTime > 0) p.dashTime = 0;
          // 一格自动上台阶
          if (groundedBefore && p.dashTime <= 0) {
            const nx = oldX + dx, ny = p.y - TS;
            if (!this.boxCollides(nx, ny, p.w, p.h, false) && !this.boxCollides((oldX + nx) / 2, ny, p.w, p.h, false)) {
              p.x = nx; p.y = ny; p.vx = vxBefore; p.onGround = false; hitWall = false;
            }
          }
        }
      }
      p.hitWall = hitWall;
      const fallingSpeed = p.vy;
      const dy = p.vy * dt;
      const yres = this.moveBodyY(p, dy, true);
      if (yres.landed) {
        p.onGround = true; p.coyote = 0.1; p.airDash = true;
        if (!groundedBefore && fallingSpeed > 200 && p.landDustCd <= 0) {
          p.landDustCd = 0.18;
          const n = fallingSpeed > 800 ? 10 : 6;
          this.spawnParticles(p.x, p.y + p.h / 2, 'dust', n, { speed: 75, life: 0.4, kind: 'sq', dir: 0 });
          if (fallingSpeed > 480) { IW.audio.sfx('land'); this.shake(fallingSpeed > 850 ? 3 : 1.2); }
        }
      }
      // 位置边界
      p.x = clamp(p.x, p.w / 2 + 1, W * TS - p.w / 2 - 1);
      // 行走动画与脚步声
      p.moving = Math.abs(p.vx) > 25 && p.onGround;
      if (p.moving) {
        p.walkPhase += Math.abs(p.vx) * dt * 0.055; p.stepTimer -= dt;
        if (p.stepTimer <= 0) { p.stepTimer = 0.29; IW.audio.sfx('step'); if (Math.random() < 0.5) this.spawnParticles(p.x - sign(p.vx) * 6, p.y + p.h / 2, 'dust', 1, { speed: 18, life: 0.3, kind: 'sq' }); }
      } else p.walkPhase = lerp(p.walkPhase, Math.round(p.walkPhase / Math.PI) * Math.PI, 0.2);
      // 回血
      if (!p.recovery && p.hp < p.maxHp) {
        if (p.regenDelay > 0) p.regenDelay -= dt;
        else { p.regenTick += dt; if (p.regenTick >= 1.15) { p.regenTick = 0; p.hp = Math.min(p.maxHp, p.hp + 1); } }
      } else p.regenTick = 0;
    }
    damagePlayer(amount, dirX, opts) {
      opts = opts || {}; const p = this.player;
      if (p.dead) return false; if (!opts.raw && (p.invuln > 0 || p.dashInvuln > 0)) return false;
      const dmg = Math.max(1, Math.round(amount)); p.hp -= dmg; p.regenDelay = 5.5; p.regenTick = 0;
      p.hurtTime = 0.32; if (!opts.raw) p.invuln = 0.88;
      if (!opts.noKnock) {
        p.vx = dirX * (opts.knock || 290); p.vy = Math.min(p.vy, -210); p.onGround = false; p.dashTime = 0; p.dashInvuln = 0;
      }
      this.floatTexts.push({ x: p.x, y: p.y - 28, text: '-' + dmg, kind: 'player', life: 0.85, max: 0.85, vy: -32 });
      this.hurtPulse = 1; this.flash = Math.max(this.flash, 0.16); this.shake(5);
      IW.audio.sfx('hurt'); this.spawnParticles(p.x, p.y - 4, 'ink', 9, { speed: 140, life: 0.5, kind: 'square' });
      if (p.hp <= 0) { p.hp = 0; this.killPlayer(); }
      return true;
    }
    healPlayer(n, silent) {
      const p = this.player; const before = p.hp; p.hp = Math.min(p.maxHp, p.hp + n); const gained = Math.round(p.hp - before);
      if (gained > 0) {
        this.floatTexts.push({ x: p.x, y: p.y - 26, text: '+' + gained, kind: 'heal', life: 0.9, max: 0.9, vy: -28 });
        if (!silent) { IW.audio.sfx('heal'); this.spawnParticles(p.x, p.y - 8, 'spark', 7, { speed: 55, life: 0.6, kind: 'plus', grav: -20 }); }
      }
      return gained;
    }
    killPlayer() {
      const p = this.player; if (p.dead) return; p.dead = true; p.dashTime = 0; p.vx = 0; this.deathTimer = 1.0; this.deathShown = false;
      this.stats.deaths++; this.shake(9); IW.audio.sfx('death');
      this.spawnParticles(p.x, p.y, 'ink', 26, { speed: 190, life: 0.9, kind: 'square' });
      // Boss / 敌人清场，玩家可在营火复活重新挑战（祭坛保留）
      if (this.boss) { this.boss = null; }
      for (const e of this.enemies) if (!e.dead) { e.dead = true; this.spawnParticles(e.x, e.y, 'ink', 6, { speed: 80, life: 0.4, kind: 'square' }); }
      this.enemies = []; this.projectiles = []; this.cursor.down = false; this.mining = null; this.endingPending = 0;
      this.uiPrompt = null;
    }
    respawn() {
      const p = this.player;
      p.dead = false; p.hp = p.maxHp; p.breath = 10; p.stamina = p.maxStamina; p.staminaRegenDelay = 0; p.invuln = 2.4; p.hurtTime = 0; p.dashTime = 0; p.vx = 0; p.vy = 0;
      p.x = this.spawn.x; p.y = this.spawn.y - p.h / 2 - 2; p.regenDelay = 0; p.deathTimer = 0; this.deathShown = false;
      this.projectiles = []; this.drops = []; this.enemies = []; this.boss = null;
      this.snapCamera(); this.world.reveal(Math.floor(p.x / TS), Math.floor(p.y / TS), 11);
      this.flash = 0.6; this.shake(0);
    }
    quickHeal() {
      const p = this.player; if (p.dead) return; if (p.useCd > 0) return;
      const order = p.hp < p.maxHp * 0.45 ? ['tonic', 'cooked_mushroom', 'berry', 'mushroom'] : ['cooked_mushroom', 'berry', 'mushroom', 'tonic'];
      for (const id of order) if (this.countItem(id) > 0 && p.hp < p.maxHp) { this.useFood(id, true); return; }
      if (p.useToastCd <= 0) { p.useToastCd = 0.8; this.ui.toast(p.hp >= p.maxHp ? '生命已满' : '没有可用的食物', { mark: '·' }); }
    }
    useFood(id, fromQuick) {
      const p = this.player; if (p.dead) return false; const it = ITEMS[id]; if (!it || it.type !== 'food') return false;
      if (p.useCd > 0) return false;
      if (p.hp >= p.maxHp) { if (p.useToastCd <= 0) { p.useToastCd = 0.8; this.ui.toast('生命已满', { mark: '·' }); } return false; }
      if (this.countItem(id) <= 0) return false;
      this.removeItem(id, 1); const gained = this.healPlayer(it.heal, true); p.useCd = it.useCd || 0.8; p.regenDelay = Math.max(0, p.regenDelay - 1.2);
      if (id === 'tonic') p.invuln = Math.max(p.invuln, 1.0);
      IW.audio.sfx('eat'); if (fromQuick) { /* 保持当前快捷栏选择 */ }
      this.floatTexts.push({ x: p.x, y: p.y - 36, text: it.name, kind: 'item', life: 0.7, max: 0.7, vy: -18 });
      this.refreshInventory();
      return true;
    }
    updateActions(dt) {
      const p = this.player; if (p.dead) return;
      const stack = this.hotbar[this.sel], item = stack ? ITEMS[stack.id] : null;
      p.useToastCd = Math.max(0, p.useToastCd - dt);
      const snapshot = this.world /* noop */;
      if (this.cursor.justDown) {
        this.cursor.justDown = false;
        if (this.cursor.down && item) {
          if (item.type === 'weapon') this.tryAttack(item);
          else if (item.type === 'food') this.useFood(stack.id);
          else if (item.type === 'block' || item.type === 'place') { p.buildCd = 0; this.tryPlace(true); }
        }
      }
      let doingTool = false;
      if (this.cursor.down && item) {
        if (item.type === 'weapon') { if (p.attackCd <= 0) this.tryAttack(item); }
        else if (item.type === 'tool') { doingTool = true; this.updateMining(dt, stack, item); }
        else if ((item.type === 'block' || item.type === 'place') && p.buildCd <= 0) this.tryPlace(false);
      }
      if (!doingTool) this.resetMining();
    }

    // ============================================================ 挖掘与放置
    resetMining() { this.mining = null; }
    reachable(tx, ty) {
      const p = this.player; const cx = (tx + 0.5) * TS, cy = (ty + 0.5) * TS;
      return Math.hypot(cx - p.x, cy - (p.y - 2)) <= REACH * TS + 10;
    }
    treeRunAt(tx, ty) {
      const w = this.world; let top = ty, bot = ty;
      while (top > 0 && w.get(tx, top - 1) === TILE.TREE) top--;
      while (bot < H - 1 && w.get(tx, bot + 1) === TILE.TREE) bot++;
      return { top, bot };
    }
    updateMining(dt, stack, item) {
      const p = this.player, c = this.cursor;
      if (!c.inside) { this.resetMining(); return; }
      const tx = c.tx, ty = c.ty;
      if (!this.world.inb(tx, ty)) { this.resetMining(); return; }
      const id = this.world.get(tx, ty), t = TILES[id];
      if (!id || !t || t.unbreakable) { this.resetMining(); return; }
      if (!this.reachable(tx, ty)) {
        if (p.errorCd <= 0) { p.errorCd = 1.0; this.ui.toast('手臂够不到那里', { mark: '·' }); }
        this.resetMining(); return;
      }
      const tool = item.tool, kind = tool.kind;
      if (t.tier > tool.tier) {
        if (!this.mining || this.mining.reasonCd !== tx + ',' + ty) {
          this.ui.toast('这把镐不够硬 · 需要墨铁镐或月晶镐', { mark: '!' });
          IW.audio.sfx('error');
        }
        this.resetMining(); this.mining = { blocked: true, reasonCd: tx + ',' + ty }; return;
      }
      let eff = 0.3;
      if (kind === t.tool) eff = tool.speed;
      else if (t.tool === 'pick' && kind === 'axe') eff = tool.speed * 0.35;
      else if (t.tool === 'axe' && kind === 'pick') eff = tool.speed * (id === TILE.TREE ? 0.3 : 0.55);
      let need = Math.max(0.08, t.hardness * (id === TILE.TREE ? 1.05 : 1));
      if (id === TILE.TREE) { const run = this.treeRunAt(tx, ty); need *= 0.8 + (run.bot - run.top + 1) * 0.06; }
      if (!this.mining || this.mining.tx !== tx || this.mining.ty !== ty) this.mining = { tx, ty, progress: 0, need, sfxTimer: 0, hitTimer: 0 };
      const m = this.mining; m.need = need; m.progress += dt * eff;
      m.sfxTimer -= dt; if (m.sfxTimer <= 0) { m.sfxTimer = 0.14; IW.audio.sfx('dig'); this.spawnParticles((tx + 0.5) * TS + rand(-8, 8), (ty + 0.5) * TS + rand(-8, 8), 'tile', 2, { speed: 85, life: 0.35, kind: 'sq', color: id === TILE.STONE || id === TILE.ORE_IRON || id === TILE.ORE_CRYSTAL ? 'stone' : id === TILE.SNOW || id === TILE.ICE ? 'snow' : 'dirt' }); }
      // 挥动工具动画
      p.attackAnim = { mode: 'tool', t: (p.attackAnim && p.attackAnim.mode === 'tool') ? p.attackAnim.t : 0, dur: 0.24, angle: Math.atan2(c.wy - p.y, c.wx - p.x), itemId: stack.id };
      if (p.attackAnim.t >= p.attackAnim.dur) p.attackAnim.t = 0;
      if (m.progress >= m.need) this.breakTile(tx, ty, id, t);
    }
    breakTile(tx, ty, id, t) {
      const w = this.world, p = this.player, idx = ty * W + tx;
      this.mining = null;
      if (id === TILE.TREE) {
        const run = this.treeRunAt(tx, ty), n = run.bot - run.top + 1;
        for (let y = run.top; y <= run.bot; y++) w.set(tx, y, 0);
        const cyTop = (run.top - 0.4) * TS, cyBottom = (run.bot + 0.5) * TS;
        this.spawnParticles(tx * TS + 16, cyTop, 'leaf', 18, { speed: 130, life: 1.2, kind: 'leaf', grav: 90 });
        this.spawnParticles(tx * TS + 16, cyBottom, 'wood', 10, { speed: 120, life: 0.7, kind: 'sq' });
        const wood = n * 2;
        this.spawnDrop('wood', wood, tx * TS + 16, cyBottom - 20);
        if (Math.random() < 0.65) this.spawnDrop('fiber', randi(1, 2), tx * TS + 10, cyBottom - 12);
        if (Math.random() < 0.3) this.spawnDrop('berry', 1, tx * TS + 22, cyBottom - 14);
        this.stats.treesChopped++; IW.audio.sfx('break'); this.shake(2.5);
        this.world.reveal(tx, ty, 3); this.syncQuests(); this.scheduleSync();
        return;
      }
      // 记录宝箱内容
      if (id === TILE.CHEST) {
        const key = tx + ',' + ty, arr = this.chests[key];
        if (arr) for (let i = 0; i < arr.length; i++) if (arr[i]) { const s = arr[i]; this.spawnDrop(s.id, s.count, tx * TS + 16 + rand(-8, 8), ty * TS + 16 - 4); }
        delete this.chests[key];
      }
      w.set(tx, ty, 0); w.liquids[idx] = 0;
      this.stats.mined++;
      if (t.furniture && id === TILE.WORKBENCH) { /* 已计入完成任务，不回退 */ }
      // 掉落物
      const cx = tx * TS + 16, cy = ty * TS + 18;
      const dropSpec = [];
      if (t.drop) dropSpec.push([t.drop, id === TILE.BUSH ? 2 : 1]);
      if (id === TILE.GRASS && Math.random() < 0.4) dropSpec.push(['fiber', 1]);
      if (id === TILE.BUSH) dropSpec.push(['fiber', 1]);
      if (id === TILE.TUFT) dropSpec[0][1] = randi(1, 2);
      if (id === TILE.FLOWER) { dropSpec[0][1] = 1; if (Math.random() < 0.3) dropSpec.push(['berry', 1]); }
      if (id === TILE.MUSHROOM && Math.random() < 0.18) dropSpec.push(['mushroom', 1]);
      for (const [did, dn] of dropSpec) this.spawnDrop(did, dn, cx + rand(-7, 7), cy - 4);
      // 粒子
      const pk = id === TILE.STONE || id === TILE.BRICK || id === TILE.ORE_IRON || id === TILE.ORE_CRYSTAL ? 'stone' : id === TILE.SNOW || id === TILE.ICE ? 'snow' : id === TILE.WORKBENCH || id === TILE.FURNACE || id === TILE.ANVIL || id === TILE.CHEST || id === TILE.ALTAR || id === TILE.CAMPFIRE || id === TILE.LANTERN || id === TILE.TORCH || id === TILE.PLATFORM ? 'wood' : 'dirt';
      this.spawnParticles(cx, cy - 4, pk, 10, { speed: 120, life: 0.6, kind: 'sq' });
      if (id === TILE.ORE_CRYSTAL) this.spawnParticles(cx, cy - 4, 'spark', 7, { speed: 70, life: 0.6, kind: 'plus', grav: -20 });
      if (id === TILE.TORCH || id === TILE.CAMPFIRE || id === TILE.LANTERN || id === TILE.FURNACE) this.spawnParticles(cx, cy - 8, 'ink', 5, { speed: 40, life: 0.7, kind: 'smoke', grav: -35 });
      IW.audio.sfx(id === TILE.FURNACE || id === TILE.ANVIL ? 'break' : 'break'); this.shake(1.6);
      w.revealChanged = true; this.scheduleSync();
    }
    getPlaceError(item, tx, ty) {
      const w = this.world, p = this.player, id = item.tile;
      if (!w.inb(tx, ty)) return '超出了世界边界';
      if (w.get(tx, ty) !== 0) return '这里已被占据';
      if (w.liquids[ty * W + tx] === 1) return '墨水里没法放置东西';
      if (!this.reachable(tx, ty)) return '太远了 · 再靠近一些';
      const cx = (tx + 0.5) * TS, cy = (ty + 0.5) * TS;
      const t = TILES[id];
      // 不能卡进玩家身体
      if (Math.abs(p.x - cx) < (p.w / 2 + TS / 2 - 2) && Math.abs(p.y - cy) < (p.h / 2 + TS / 2 - 2)) return '不能放在自己身上';
      // 需要至少一个相邻支撑
      let neighbor = w.get(tx - 1, ty) !== 0 || w.get(tx + 1, ty) !== 0 || w.get(tx, ty - 1) !== 0 || w.get(tx, ty + 1) !== 0;
      const wall = w.walls[ty * W + tx] > 0;
      if (t.support === 'ground') {
        const below = w.get(tx, ty + 1), bd = TILES[below];
        const grounded = (bd && (bd.solid || bd.oneway));
        if (!grounded) {
          if (id === TILE.TORCH) { if (!(neighbor || wall)) return '火把需要放在地面或支架旁'; }
          else return '需要放在坚实的地面上';
        }
      } else if (!neighbor && !wall) return '这里没有可以依附的支撑';
      return null;
    }
    tryPlace(fromClick) {
      const p = this.player; if (p.dead) return false;
      const stack = this.hotbar[this.sel]; if (!stack) return false; const item = ITEMS[stack.id]; if (!item || (item.type !== 'block' && item.type !== 'place')) return false;
      if (p.buildCd > 0 && !fromClick) return false;
      if (!this.cursor.inside) return false;
      const tx = this.cursor.tx, ty = this.cursor.ty;
      const err = this.getPlaceError(item, tx, ty);
      if (err) {
        if (fromClick) {
          if (p.errorCd <= 0) { p.errorCd = 0.9; this.ui.toast(err, { mark: '·' }); IW.audio.sfx('error'); }
          p.buildCd = 0.25;
        }
        return false;
      }
      const id = item.tile, idx = ty * W + tx;
      this.world.set(tx, ty, id); this.world.liquids[idx] = 0;
      if (id === TILE.CHEST) { const key = tx + ',' + ty; if (!this.chests[key]) this.chests[key] = new Array(20).fill(null); }
      this.stats.placed++;
      if (id === TILE.WORKBENCH) this.stats.workbenchesPlaced++;
      // 消耗物品
      stack.count--; if (stack.count <= 0) this.hotbar[this.sel] = null;
      p.buildCd = 0.16;
      const cx = tx * TS + 16, cy = ty * TS + 16;
      this.spawnParticles(cx, cy + 6, 'dust', 5, { speed: 55, life: 0.35, kind: 'sq' });
      IW.audio.sfx('place'); this.shake(0.7);
      if (this.world.explored[idx]) { /* already explored */ }
      this.refreshHotbar(); this.refreshInventory();
      this.scheduleSync();
      return true;
    }
    spawnDrop(id, count, x, y, opt) {
      if (!ITEMS[id] || count <= 0) return;
      opt = opt || {};
      this.drops.push({ id, count, x, y, vx: opt.vx != null ? opt.vx : rand(-80, 80), vy: opt.vy != null ? opt.vy : rand(-230, -110), w: 10, h: 10, age: 0, delay: opt.delay == null ? 0.26 : opt.delay, bob: Math.random() * 6.28, mag: false });
      while (this.drops.length > 80) this.drops.shift();
    }

    // ============================================================ 战斗
    getAim() {
      const p = this.player, c = this.cursor;
      const ox = p.x, oy = p.y - 4;
      const ang = (c.inside || true) ? Math.atan2(c.wy - oy, c.wx - ox) : (p.facing > 0 ? 0 : Math.PI);
      return { ox, oy, angle: ang, dx: Math.cos(ang), dy: Math.sin(ang) };
    }
    tryAttack(item) {
      const p = this.player; if (p.dead || p.attackCd > 0) return false;
      return this.executeAttack(item, this.getAim());
    }
    executeAttack(item, aim) {
      const p = this.player, w = item.weapon;
      if (w.mode === 'bow') {
        if (this.countItem('arrow') <= 0) {
          p.attackCd = 0.3;
          if (p.useToastCd <= 0) { p.useToastCd = 0.8; this.ui.toast('没有墨箭了 · 用木材和石块削制一些', { mark: '!' }); IW.audio.sfx('error'); }
          return false;
        }
        this.removeItem('arrow', 1);
        const a = aim.angle + rand(-w.spread, w.spread);
        this.projectiles.push({ kind: 'arrow', owner: 'player', x: aim.ox + Math.cos(a) * 18, y: aim.oy + Math.sin(a) * 18, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, dmg: w.dmg, life: 1.25, r: 5, pierce: 1, hitSet: new Set(), angle: a, light: 0.7 });
        p.attackCd = w.cooldown; p.facing = aim.dx >= 0 ? 1 : -1;
        p.attackAnim = { mode: 'bow', t: 0, dur: 0.26, angle: aim.angle, itemId: item.id };
        IW.audio.sfx('shoot'); this.shake(0.8);
        this.spawnParticles(aim.ox + aim.dx * 20, aim.oy + aim.dy * 20, 'dust', 3, { speed: 50, life: 0.25, kind: 'square', dir: aim.angle });
        this.refreshHotbar(); this.refreshInventory(); return true;
      }
      if (w.mode === 'staff') {
        const a = aim.angle;
        this.projectiles.push({ kind: 'orb', owner: 'player', x: aim.ox + Math.cos(a) * 20, y: aim.oy + Math.sin(a) * 20, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, dmg: w.dmg, life: w.life, r: 10, pierce: w.pierce, hitSet: new Set(), angle: a, light: 3.5 });
        p.attackCd = w.cooldown; p.facing = aim.dx >= 0 ? 1 : -1;
        p.attackAnim = { mode: 'staff', t: 0, dur: 0.26, angle: a, itemId: item.id };
        IW.audio.sfx('magic'); this.shake(1.2);
        this.spawnParticles(aim.ox + Math.cos(a) * 20, aim.oy + Math.sin(a) * 20, 'spark', 6, { speed: 70, life: 0.35, kind: 'plus', grav: -30 });
        return true;
      }
      // 剑类
      p.attackCd = w.cooldown; p.swingSeq++; p.facing = aim.dx >= 0 ? 1 : -1;
      p.attackAnim = { mode: 'sword', t: 0, dur: 0.28, angle: aim.angle, itemId: item.id, range: w.range };
      let hitAny = false;
      const halfArc = 1.22, range = w.range + 8;
      const targets = [];
      for (const e of this.enemies) if (!e.dead) targets.push(e);
      if (this.boss && !this.boss.dead) targets.push(this.boss);
      for (const e of targets) {
        const ex = e.x - aim.ox, ey = (e.y - 2) - aim.oy, d = Math.hypot(ex, ey);
        if (d > range + e.r) continue;
        const da = Math.abs(angDiff(Math.atan2(ey, ex), aim.angle));
        if (da > halfArc && d > e.r + 20) continue;
        // 墙体遮挡（粗略）
        const hit = this.hitTarget(e, w.dmg, aim.dx, w.knock, { melee: true, angle: aim.angle });
        if (hit) hitAny = true;
      }
      if (w.wave) this.spawnSwordWave(aim, w);
      IW.audio.sfx('sword', { pitch: hitAny ? 500 : 0 }); this.shake(hitAny ? 2.4 : 0.7);
      if (hitAny) { p.hitStop = 0.035; }
      return true;
    }
    spawnSwordWave(aim, w) {
      const defs = w.twin ? [-0.16, 0.16] : [0];
      for (const off of defs) {
        const a = aim.angle + off;
        this.projectiles.push({ kind: 'wave', owner: 'player', x: aim.ox + Math.cos(a) * 22, y: aim.oy + Math.sin(a) * 22, vx: Math.cos(a) * 650, vy: Math.sin(a) * 650, dmg: w.wave, life: (w.waveRange || 220) / 650, r: 15, pierce: 999, hitSet: new Set(), angle: a, light: 2.4, color: 'paper' });
      }
    }
    hitTarget(e, baseDmg, dirX, knock, opts) {
      opts = opts || {};
      const crit = !opts.noCrit && Math.random() < (opts.critChance == null ? 0.11 : opts.critChance);
      let dmg = baseDmg * rand(0.9, 1.1); if (crit) dmg *= 1.6; dmg = Math.max(1, Math.round(dmg));
      if (e === this.boss) return this.hurtBoss(dmg, dirX, knock, crit);
      return this.hurtEnemy(e, dmg, dirX, knock, { crit });
    }
    hurtEnemy(e, dmg, dirX, knock, opts) {
      opts = opts || {}; if (!e || e.dead || e.spawnT > 0) return false;
      e.hp -= dmg; e.hurtFlash = 0.13; e.knockRes = e.knockRes == null ? 1 : e.knockRes;
      if (!opts.noKnock) {
        const kr = e.type === 'slime' ? 0.9 : (e.type === 'skeleton' || e.type === 'ghoul' ? 0.72 : 0.8);
        e.vx += dirX * knock * kr;
        if (e.def.ai === 'fly' || e.def.ai === 'ranged') { e.vy += -48; if (e.x < this.player.x !== dirX < 0) e.vx += dirX * 30; }
        else if (e.onGround) e.vy = -120;
      }
      this.floatTexts.push({ x: e.x + rand(-4, 4), y: e.y - e.r - 8, text: String(dmg) + (opts.crit ? '!' : ''), kind: opts.crit ? 'crit' : 'enemy', life: 0.72, max: 0.72, vy: -42 });
      this.spawnParticles(e.x, e.y, 'ink', opts.crit ? 8 : 4, { speed: 110, life: 0.4, kind: 'square' });
      IW.audio.sfx('mobHit'); this.shake(opts.crit ? 2.8 : 1.3);
      if (e.hp <= 0) this.killEnemy(e);
      return true;
    }
    enemyDrops(type) {
      const out = [];
      const add = (id, a, b, chance) => { if (chance != null && Math.random() > chance) return; out.push([id, typeof a === 'number' ? a : 1]); if (b != null) { const n = randi(a, b); if (n > 0) out[out.length - 1][1] = n; } };
      if (type === 'slime') { add('gel', 1, 2); if (Math.random() < 0.14) add('berry', 1); }
      else if (type === 'bat') { add('gel', 1, 1, 0.65); add('bone', 1, 1, 0.22); }
      else if (type === 'ghoul') { add('bone', 1, 1, 0.8); add('arrow', 1, 3, 0.35); add('iron_ore', 1, 1, 0.22); }
      else if (type === 'skeleton') { add('bone', 1, 2); add('arrow', 1, 4, 0.5); add('iron_bar', 1, 1, 0.12); add('torch', 1, 1, 0.15); }
      else if (type === 'eye') { add('gel', 1, 1, 0.7); add('crystal', 1, 1, 0.32); add('fiber', 1, 2, 0.22); }
      else if (type === 'eyeling') { add('gel', 1, 1, 0.25); }
      return out;
    }
    killEnemy(e, opts) {
      if (!e || e.dead) return; opts = opts || {}; e.dead = true; this.stats.kills += e.def.xp || 1;
      this.spawnParticles(e.x, e.y, 'ink', e.type === 'skeleton' ? 12 : 10, { speed: 155, life: 0.65, kind: 'square' });
      if (e.type === 'skeleton') this.spawnParticles(e.x, e.y, 'bone', 8, { speed: 125, life: 0.65, kind: 'sq' });
      if (e.type === 'eye') this.spawnParticles(e.x, e.y, 'spark', 7, { speed: 120, life: 0.55, kind: 'plus', grav: 0 });
      IW.audio.sfx('mobDie'); this.shake(e.type === 'skeleton' ? 2.4 : 1.4);
      if (!opts.noDrops) for (const [id, n] of this.enemyDrops(e.type)) this.spawnDrop(id, n, e.x + rand(-8, 8), e.y);
      if (e.type === 'eyeling' && this.boss && this.boss.dead) e.dead = true;
    }

    // ============================================================ 敌人
    spawnEnemy(type, x, y) {
      const d = ENEMY_DEFS[type]; if (!d) return null;
      const e = {
        uid: this.nextUid++, type, def: d, x, y, vx: 0, vy: 0, w: d.w, h: d.h, r: d.r, hp: d.hp, maxHp: d.hp,
        onGround: false, dir: 1, spawnT: 0.75, hurtFlash: 0, dead: false, jumpCd: rand(0.2, 1.0), think: rand(0.2, 0.8),
        phase: Math.random() * 6.28, orbitDir: Math.random() < 0.5 ? 1 : -1, shootCd: rand(1.2, 2.4), hitWall: false,
        burns: d.burns, anim: Math.random() * 10, say: 0, homeX: x, age: 0
      };
      this.enemies.push(e); return e;
    }
    trySpawnAt(offscreenMin, offscreenMax) {
      const p = this.player, w = this.world, ptx = Math.floor(p.x / TS), pty = Math.floor(p.y / TS);
      const ctx = clamp(ptx, 0, W - 1), surfY = w.sy[ctx];
      const depth = p.y / TS - surfY, env = this.getDayInfo();
      const caveMode = depth > 7.5;
      const maxE = caveMode ? 7 : (env.isNight ? MAX_ENEMIES : 5);
      const alive = this.enemies.filter(e => !e.dead && e.type !== 'eyeling').length;
      if (alive >= maxE || this.boss) return false;
      const dirSign = Math.random() < 0.5 ? -1 : 1;
      const wantX = ptx + dirSign * randi(17, 34);
      if (wantX < 6 || wantX > W - 7) return false;
      if (!caveMode) {
        // 地表：找安全生成点
        let ty = -1;
        const scanFrom = Math.max(2, Math.floor(surfY) - 4), scanTo = Math.min(H - 5, Math.floor(surfY) + 18);
        const start = clamp(Math.floor(pty) + randi(-4, 4), scanFrom, scanTo);
        for (let off = 0; off < 12 && ty < 0; off++) {
          for (const yy of [start + off, start - off]) {
            if (yy < 4 || yy >= H - 5) continue;
            if (this.isSolid(wantX, yy) && !this.isSolid(wantX, yy - 1) && !this.isSolid(wantX, yy - 2) && w.liquids[(yy - 1) * W + wantX] === 0) { ty = yy; break; }
          }
        }
        if (ty < 0) return false;
        const biome = w.biomeAt(wantX).id;
        let type = 'slime';
        if (env.isNight) {
          const r = Math.random();
          if (biome === 'swamp') type = r < 0.4 ? 'ghoul' : (r < 0.66 ? 'bat' : 'slime');
          else if (biome === 'snow') type = r < 0.32 ? 'ghoul' : (r < 0.56 ? 'bat' : 'slime');
          else type = r < 0.34 ? 'ghoul' : (r < 0.6 ? 'bat' : 'slime');
        } else {
          type = Math.random() < 0.9 ? 'slime' : 'bat';
        }
        // 不刷在玩家视线附近/营地火堆旁
        if (Math.abs(wantX - IW.WORLD_FEATURES.campX) < 7) return false;
        return !!this.spawnEnemy(type, (wantX + 0.5) * TS, ty * TS - ENEMY_DEFS[type].h / 2 - 2);
      } else {
        // 洞穴：在玩家上下 14 格内找有地板的空间
        for (let tries = 0; tries < 14; tries++) {
          const x = ptx + dirSign * randi(13, 27), y = clamp(Math.floor(pty) + randi(-12, 12), surfY + 8, H - 10);
          if (x < 5 || x > W - 6) continue;
          let fy = -1;
          for (let off = 0; off < 5; off++) for (const yy of [y + off, y - off]) {
            if (yy < 5 || yy >= H - 6) continue;
            if (this.isSolid(x, yy) && !this.isSolid(x, yy - 1) && !this.isSolid(x, yy - 2) && w.liquids[(yy - 1) * W + x] === 0 && w.liquids[(yy - 2) * W + x] === 0) { fy = yy; break; }
          }
          if (fy < 0) continue;
          const r = Math.random();
          const type = r < 0.36 ? 'bat' : (r < 0.67 ? 'skeleton' : (r < 0.94 ? 'eye' : 'slime'));
          return !!this.spawnEnemy(type, (x + 0.5) * TS, fy * TS - ENEMY_DEFS[type].h / 2 - 2);
        }
        return false;
      }
    }
    updateSpawning(dt) {
      if (this.boss || this.player.dead) return;
      this.spawnTimer -= dt; if (this.spawnTimer > 0) return;
      this.spawnTimer = rand(0.6, 1.25);
      // 清理过远 / 已死敌人
      this.enemies = this.enemies.filter(e => {
        if (e.dead) return false;
        const d = dist(e.x, e.y, this.player.x, this.player.y);
        if (e.type === 'eyeling') return !!(this.boss && !this.boss.dead && d < 1600);
        return d < 1900;
      });
      if (this.enemies.length >= MAX_ENEMIES + 2) return;
      this.trySpawnAt();
    }
    updateEnemies(dt) {
      const p = this.player, w = this.world, env = this.dayInfo || this.getDayInfo();
      for (const e of this.enemies) {
        if (e.dead) continue;
        e.age += dt; e.hurtFlash = Math.max(0, e.hurtFlash - dt); e.spawnT = Math.max(0, e.spawnT - dt); e.anim += dt;
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
        // 接触伤害
        if (e.spawnT <= 0 && !p.dead && overlapRectCircle(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, e.x, e.y, e.r * 0.86)) {
          this.damagePlayer(e.def.dmg, sign(p.x - e.x) || 1, { knock: e.type === 'skeleton' || e.type === 'ghoul' ? 310 : 250 });
          e.vx -= sign(p.x - e.x) * 50;
        }
        // 白天灼烧（游魂/夜蝠）
        if (e.burns && !env.isNight && e.spawnT <= 0 && !this.isCaveTop(e)) {
          e.sunT = (e.sunT || 0) + dt;
          if (e.sunT >= 0.25) { e.sunT = 0; e.hp -= 8; if (Math.random() < 0.6) this.spawnParticles(e.x + rand(-6, 6), e.y - e.r, 'smoke', 2, { speed: 25, life: 0.6, kind: 'smoke', grav: -30 }); if (e.hp <= 0) { this.killEnemy(e, { noDrops: Math.random() < 0.6 }); continue; } }
        }
        if (e.spawnT > 0) { if (e.def.ai === 'fly' || e.def.ai === 'ranged') { e.y += Math.sin(e.anim * 3) * 6 * dt; } continue; }
        const ai = e.def.ai;
        if (ai === 'slime') {
          e.jumpCd -= dt;
          if (e.onGround) {
            e.vx = approach(e.vx, 0, 600 * dt);
            if (e.jumpCd <= 0 && d < 1100) {
              e.jumpCd = rand(0.95, 1.6); e.onGround = false;
              e.vx = sign(dx || 1) * rand(66, 125); e.vy = -rand(400, 480);
              if (Math.random() < 0.5) this.spawnParticles(e.x, e.y + e.r, 'dust', 3, { speed: 40, life: 0.3, kind: 'sq' });
            }
          } else { e.vy += 1700 * dt; e.vy = Math.min(e.vy, 900); }
          const hit = this.moveBodyX(e, e.vx * dt);
          if (hit) e.vx = -sign(e.vx) * 30;
          const yr = this.moveBodyY(e, e.vy * dt, false); if (yr.landed) { if (e.vy > 400) this.spawnParticles(e.x, e.y + e.r, 'ink', 3, { speed: 40, life: 0.3, kind: 'square' }); e.onGround = true; e.vx *= 0.3; } else e.onGround = false;
        } else if (ai === 'walker') {
          e.think -= dt;
          const targetDir = Math.abs(dx) > 12 ? sign(dx) : 0;
          if (Math.abs(dx) < 1250) {
            e.vx = approach(e.vx, targetDir * e.def.speed, 720 * dt);
            if (targetDir) e.dir = targetDir;
          } else e.vx = approach(e.vx, 0, 500 * dt);
          if (!e.onGround) e.vy += 1760 * dt; else { e.vy = 0; }
          e.vy = Math.min(e.vy, 950);
          const bx = e.x;
          const hit = this.moveBodyX(e, e.vx * dt);
          if (hit && e.onGround) { e.vy = -470; e.onGround = false; }
          if (e.onGround) {
            // 前方是悬崖或高墙？跳向玩家；玩家在上方时起跳
            const frontX = Math.floor((e.x + e.dir * (e.w / 2 + 6)) / TS), footY = Math.floor((e.y + e.h / 2 + 4) / TS);
            const gapAhead = !this.isSolid(frontX, footY) && !this.isSolid(frontX, footY + 1);
            const playerAbove = p.y < e.y - 28 && Math.abs(dx) < 190;
            e.jumpCd -= dt;
            if ((playerAbove || (gapAhead && Math.abs(dx) < 420 && e.jumpCd <= 0)) && e.jumpCd <= 0) { e.vy = -490; e.onGround = false; e.jumpCd = 0.75; e.vx = sign(dx || e.dir) * Math.max(60, Math.abs(e.vx)); }
          }
          const yr = this.moveBodyY(e, e.vy * dt, false); e.onGround = yr.landed;
          if (e.onGround) e.airT = 0; else e.airT = (e.airT || 0) + dt;
          if (e.y > H * TS - 20) e.dead = true;
        } else if (ai === 'fly') {
          const tx = p.x + Math.sin(e.anim * 1.25 + e.phase) * (e.type === 'bat' ? 70 : 25);
          const ty = p.y - 34 + Math.cos(e.anim * 1.05 + e.phase) * (e.type === 'bat' ? 42 : 20);
          const dx2 = tx - e.x, dy2 = ty - e.y, dd = Math.hypot(dx2, dy2) || 1;
          const spd = e.def.speed * (e.type === 'eyeling' ? 1.0 : (d < 260 ? 1.15 : 1));
          e.vx = approach(e.vx, dx2 / dd * spd, 520 * dt); e.vy = approach(e.vy, dy2 / dd * spd, 520 * dt);
          this.flyMove(e, dt);
        } else if (ai === 'ranged') {
          e.orbitA = (e.orbitA == null ? e.phase : e.orbitA) + e.orbitDir * dt * 0.55;
          const radX = 170 + Math.sin(e.anim * 0.5 + e.phase) * 40, radY = 52;
          const tx = p.x + Math.cos(e.orbitA) * radX, ty = p.y - 62 + Math.sin(e.orbitA) * radY;
          const dx2 = tx - e.x, dy2 = ty - e.y, dd = Math.hypot(dx2, dy2) || 1;
          e.vx = approach(e.vx, dx2 / dd * Math.min(e.def.speed, dd * 2.2), 460 * dt); e.vy = approach(e.vy, dy2 / dd * Math.min(e.def.speed, dd * 2.2), 460 * dt);
          this.flyMove(e, dt);
          e.shootCd -= dt;
          if (e.shootCd <= 0 && d < 560) {
            e.shootCd = rand(2.1, 3.0); e.flash = 0.25;
            const a = Math.atan2(p.y - 6 - e.y, p.x - e.x); const sp = 188;
            this.projectiles.push({ kind: 'orb', owner: 'enemy', x: e.x + Math.cos(a) * 12, y: e.y + Math.sin(a) * 12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: e.def.dmg, life: 4.2, r: 7, pierce: 1, light: 1.2 });
            IW.audio.sfx('shoot'); this.spawnParticles(e.x, e.y, 'ink', 4, { speed: 60, life: 0.35, kind: 'square' });
          }
        }
        if (e.type === 'eyeling' && (!this.boss || this.boss.dead) && e.spawnT <= 0) { e.dead = true; }
      }
      this.enemies = this.enemies.filter(e => !e.dead);
    }
    isCaveTop(e) {
      // 简单判断：生成点所处深度（以该列原始地表为参照）
      const tx = clamp(Math.floor(e.x / TS), 0, W - 1);
      return e.y / TS > this.world.sy[tx] + 4.5;
    }
    flyMove(e, dt) {
      let hitX = this.moveBodyX(e, e.vx * dt); if (hitX) e.vx = -e.vx * 0.55 + rand(-20, 20) * 0; // 反弹
      const oldVy = e.vy; e.y += e.vy * dt;
      const x0 = Math.floor((e.x - e.w / 2 + 1) / TS), x1 = Math.floor((e.x + e.w / 2 - 1) / TS), y0 = Math.floor((e.y - e.h / 2 + 1) / TS), y1 = Math.floor((e.y + e.h / 2 - 1) / TS);
      let hit = false;
      for (let ty = y0; ty <= y1 && !hit; ty++) for (let tx = x0; tx <= x1; tx++) if (tx < 0 || tx >= W || ty < 0 || ty >= H || this.isSolid(tx, ty)) { hit = true; break; }
      if (hit) { e.y -= oldVy * dt; e.vy = -oldVy * 0.5 + rand(-10, 10); }
    }

    // ============================================================ Boss：蚀月之眼
    startBossFight() {
      if (this.flags.bossDefeated) { this.ui.toast('祭坛已沉寂 · 长夜已破', { mark: '·', text: '去自由地建造、探索，或锻造破晓之刃吧。' }); return; }
      if (this.boss) return;
      const p = this.player, dir = p.facing >= 0 ? 1 : -1;
      this.boss = {
        uid: 'boss', type: 'boss', def: { name: '蚀月之眼', ai: 'boss' }, x: clamp(p.x + dir * 420, 140, W * TS - 140), y: p.y - 260, vx: 0, vy: 0, w: 76, h: 76, r: 40,
        hp: 720, maxHp: 720, phase: 1, state: 'intro', stateT: 1.8, attackCd: 2.4, rainCd: 4.5, hurtFlash: 0, dead: false, angle: 0,
        chargeCombo: 0, attackCount: 0, chargeDirX: 0, chargeDirY: 0, chargeTravel: 0, chargeMax: 820, chargeSpeed: 660, introT: 0, spawnT: 0,
        trail: [], roarT: 0, flash: 0, sunBurn: 0, hurtInvuln: 0
      };
      this.flags.bossSpawned = true;
      for (const e of this.enemies) { this.spawnParticles(e.x, e.y, 'ink', 8, { speed: 90, life: 0.5, kind: 'smoke', grav: -20 }); }
      this.enemies = []; this.projectiles = this.projectiles.filter(pr => pr.owner === 'player');
      IW.audio.sfx('bossSummon'); IW.audio.setMood('boss'); this.shake(13); this.flash = 0.45;
      this.ui.banner('蚀月之眼', 'THE ECLIPSE EYE', '长夜凝成一只巨眼。备好箭与药，直视它。', 'boss');
      this.ui.toast('蚀月之眼苏醒了', { mark: '◉', text: '用剑、弓与月晶杖击碎它的凝视。' });
    }
    hurtBoss(dmg, dirX, knock, crit) {
      const b = this.boss; if (!b || b.dead) return false;
      if (b.state === 'intro' || b.state === 'roar') { if (this.player.attackCd <= 0) this.player.attackCd = 0.08; return false; }
      b.hp -= dmg; b.hurtFlash = 0.14; b.hurtInvuln = 0.05;
      if (b.state === 'idle') { b.x += dirX * knock * 0.035; }
      this.floatTexts.push({ x: b.x + rand(-16, 16), y: b.y - 34, text: String(dmg) + (crit ? '!' : ''), kind: crit ? 'crit' : 'enemy', life: 0.8, max: 0.8, vy: -42 });
      this.spawnParticles(b.x + rand(-20, 20), b.y + rand(-20, 20), 'ink', crit ? 12 : 6, { speed: 150, life: 0.5, kind: 'square' });
      IW.audio.sfx('bossHit'); this.shake(crit ? 5 : 2.4);
      const maxHp = b.maxHp;
      if (b.hp <= maxHp * 0.6 && b.phase === 1) { b.phase = 2; b.state = 'roar'; b.stateT = 0.95; b.roarT = 0.95; this.bossPhaseFx(b, 2); }
      if (b.hp <= maxHp * 0.25 && b.phase === 2) { b.phase = 3; b.state = 'roar'; b.stateT = 0.85; b.roarT = 0.85; this.bossPhaseFx(b, 3); }
      if (b.hp <= 0) this.killBoss();
      return true;
    }
    bossPhaseFx(b, phase) {
      IW.audio.sfx('roar'); this.shake(11); this.flash = 0.32;
      if (phase === 2) {
        this.ui.banner('二相 · 裂瞳', 'PHASE II', '它的凝视分裂了。留意连续冲撞与飞散的眼瞳。', 'boss');
        for (let i = 0; i < 2; i++) this.spawnEnemy('eyeling', b.x + rand(-90, 90), b.y + rand(-60, 60));
        this.projectiles = this.projectiles.filter(p => p.owner === 'player');
      } else {
        this.ui.banner('三相 · 蚀月', 'PHASE III', '永夜倾泻而下。躲开落墨，别停下脚步。', 'boss');
        for (let i = 0; i < 2; i++) this.spawnEnemy('eyeling', b.x + rand(-100, 100), b.y + rand(-70, 70));
        b.rainCd = 1.8;
      }
      this.spawnParticles(b.x, b.y, 'ink', 28, { speed: 240, life: 0.8, kind: 'square' });
    }
    updateBoss(dt) {
      const b = this.boss; if (!b) return;
      if (b.dead) { this.boss = null; return; }
      const p = this.player, w = this.world;
      b.angle += dt * (0.4 + b.phase * 0.25); b.hurtFlash = Math.max(0, b.hurtFlash - dt); b.hurtInvuln = Math.max(0, b.hurtInvuln - dt);
      if (p.dead) return;
      const dx = p.x - b.x, dy = (p.y - 12) - b.y, d = Math.hypot(dx, dy) || 1;
      const aimAngle = Math.atan2(dy, dx);
      if (b.state === 'intro') {
        b.stateT -= dt;
        const f = 1 - Math.exp(-dt * 2.2);
        b.x += ((p.x + (p.facing >= 0 ? 320 : -320)) - b.x) * f; b.y += ((p.y - 250) - b.y) * f;
        if (b.stateT <= 0) { b.state = 'idle'; b.attackCd = 1.0; }
      } else if (b.state === 'roar') {
        b.stateT -= dt; b.x += Math.sin(b.stateT * 55) * 1.4; b.y += rand(-2, 2) * 8 * dt;
        if (b.stateT <= 0) { b.state = 'idle'; b.attackCd = 0.7; }
      } else if (b.state === 'idle') {
        // 悬停到观察位置
        let side = b.x >= p.x ? 1 : -1;
        let tx = p.x + side * (300 + b.phase * 28), ty = p.y - 210 + Math.sin(this.animTime * 1.3) * 26;
        if (tx < 150) tx = p.x + 300; if (tx > W * TS - 150) tx = p.x - 300;
        tx = clamp(tx, 130, W * TS - 130); ty = clamp(ty, 90, H * TS - 220);
        const f = 1 - Math.exp(-dt * (1.35 + b.phase * 0.35));
        b.x += (tx - b.x) * f; b.y += (ty - b.y) * f; b.vx = 0; b.vy = 0;
        b.attackCd -= dt; b.rainCd -= dt;
        if (b.phase >= 3 && b.rainCd <= 0) { b.rainCd = 4.4; this.bossRain(b); }
        if (b.attackCd <= 0) {
          b.attackCount++;
          if (b.attackCount % 2 === 0) this.bossOrbs(b, aimAngle);
          else {
            b.state = 'telegraph'; b.stateT = b.phase === 1 ? 0.78 : (b.phase === 2 ? 0.56 : 0.43);
            b.chargeSpeed = 610 + (b.phase - 1) * 90; b.chargeMax = 760 + (b.phase - 1) * 120;
            b.chargeCombo = b.phase === 1 ? 0 : (b.phase === 2 ? (Math.random() < 0.65 ? 1 : 0) : 2);
            IW.audio.sfx('roar'); this.shake(4);
          }
        }
      } else if (b.state === 'telegraph') {
        b.stateT -= dt; b.x += Math.sin(this.animTime * 70) * 0.8;
        const prog = 1 - b.stateT / (b.phase === 1 ? 0.78 : (b.phase === 2 ? 0.56 : 0.43));
        if (prog > 0.55) { b.chargeDirX = dx / d; b.chargeDirY = dy / d; b.aimAngle = Math.atan2(dy, dx); }
        if (b.chargeDirX === 0 && b.chargeDirY === 0) { b.chargeDirX = dx / d; b.chargeDirY = dy / d; }
        if (b.stateT <= 0) {
          b.state = 'charge'; b.stateT = 0.68; b.chargeTravel = 0; b.chargeDirX = dx / d; b.chargeDirY = dy / d;
          IW.audio.sfx('dash'); this.shake(8);
          this.spawnParticles(b.x, b.y, 'ink', 14, { speed: 160, life: 0.5, kind: 'square' });
        }
      } else if (b.state === 'charge') {
        b.stateT -= dt; const step = b.chargeSpeed * dt; b.x += b.chargeDirX * step; b.y += b.chargeDirY * step; b.chargeTravel += step;
        b.trail.push({ x: b.x, y: b.y, life: 0.35, max: 0.35 }); if (b.trail.length > 14) b.trail.shift();
        if (Math.random() < 0.7) this.spawnParticles(b.x + rand(-18, 18), b.y + rand(-18, 18), 'ink', 1, { speed: 35, life: 0.5, kind: 'square' });
        if (b.x < 100 || b.x > W * TS - 100) { b.chargeDirX *= -1; b.x = clamp(b.x, 100, W * TS - 100); }
        if (b.y < 70 || b.y > H * TS - 150) { b.chargeDirY *= -1; b.y = clamp(b.y, 70, H * TS - 150); }
        if (b.stateT <= 0 || b.chargeTravel >= b.chargeMax) {
          if (b.chargeCombo > 0) { b.chargeCombo--; b.state = 'telegraph'; b.stateT = b.phase >= 3 ? 0.4 : 0.48; b.chargeSpeed += 50; b.chargeDirX = 0; b.chargeDirY = 0; }
          else { b.state = 'recover'; b.stateT = 0.55; b.vx = 0; b.vy = 0; }
        }
      } else if (b.state === 'recover') {
        b.stateT -= dt; b.x += Math.sin(this.animTime * 2.2) * 0.3;
        if (b.stateT <= 0) { b.state = 'idle'; b.attackCd = b.phase === 1 ? 1.75 : (b.phase === 2 ? 1.2 : 0.86); }
      }
      // 接触伤害
      if (b.state === 'charge' && b.spawnT <= 0) {
        if (overlapRectCircle(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, b.x, b.y, b.r * 0.86)) {
          this.damagePlayer(b.phase >= 3 ? 24 : 20, sign(p.x - b.x) || 1, { knock: 480 });
        }
      } else if (b.state !== 'intro' && b.state !== 'roar' && b.state !== 'charge') {
        if (overlapRectCircle(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, b.x, b.y, b.r * 0.72)) this.damagePlayer(14, sign(p.x - b.x) || 1, { knock: 330 });
      }
      // 尾迹衰减
      for (const t of b.trail) t.life -= dt; b.trail = b.trail.filter(t => t.life > 0);
      if (b.x > W * TS - 80) b.x = W * TS - 80; if (b.x < 80) b.x = 80; if (b.y < 60) b.y = 60; if (b.y > H * TS - 200) b.y = H * TS - 200;
    }
    bossOrbs(b, aimAngle) {
      const p = this.player; const n = b.phase === 1 ? 5 : (b.phase === 2 ? 8 : 12);
      const ring = b.phase >= 3 && (b.attackCount % 4 === 0);
      const speed = 190 + (b.phase - 1) * 26;
      for (let i = 0; i < n; i++) {
        const a = ring ? (i / n) * Math.PI * 2 + this.animTime * 0.4 : aimAngle + (i - (n - 1) / 2) * 0.24;
        this.projectiles.push({ kind: 'orb', owner: 'boss', x: b.x + Math.cos(a) * 30, y: b.y + Math.sin(a) * 30, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: b.phase >= 3 ? 14 : 12, life: 4.5, r: 8, pierce: 1, light: 1.5, angle: a });
      }
      b.attackCd = b.phase === 1 ? 2.5 : (b.phase === 2 ? 2.0 : 1.55);
      IW.audio.sfx('magic'); this.shake(3.5);
      this.spawnParticles(b.x, b.y, 'spark', 10, { speed: 130, life: 0.5, kind: 'plus', grav: 0 });
    }
    bossRain(b) {
      const p = this.player;
      for (let i = 0; i < 5; i++) {
        const tx = clamp(p.x + (i - 2) * 78 + rand(-18, 18), 80, W * TS - 80);
        const col = clamp(Math.floor(tx / TS), 0, W - 1);
        // 从天空落下，落到地面或者玩家头顶
        let topY = p.y - 520; if (topY < 10) topY = 10;
        this.projectiles.push({ kind: 'rain', owner: 'boss', x: tx, y: topY, vx: 0, vy: 560, dmg: 15, life: 4.2, r: 8, pierce: 1, delay: 0.82 + i * 0.09, light: 1.3, warnX: tx, warnY: p.y - 56 });
      }
      IW.audio.sfx('roar'); this.shake(3);
    }
    killBoss() {
      const b = this.boss; if (!b || b.dead) return; b.dead = true; b.hp = 0; this.flags.bossDefeated = true;
      for (const e of this.enemies) if (e.type === 'eyeling' && !e.dead) { e.dead = true; this.spawnParticles(e.x, e.y, 'ink', 6, { speed: 90, life: 0.5, kind: 'square' }); }
      this.enemies = this.enemies.filter(e => !e.dead);
      this.projectiles = this.projectiles.filter(p => p.owner === 'player');
      this.spawnParticles(b.x, b.y, 'ink', 48, { speed: 300, life: 1.3, kind: 'square' });
      this.spawnParticles(b.x, b.y, 'spark', 30, { speed: 240, life: 1.1, kind: 'plus', grav: 0 });
      this.floatTexts.push({ x: b.x, y: b.y - 46, text: '破晓', kind: 'crit', life: 1.5, max: 1.5, vy: -22, big: true });
      this.spawnDrop('crystal', 8, b.x - 15, b.y, { vy: -300 }); this.spawnDrop('iron_bar', 6, b.x + 12, b.y, { vy: -280 }); this.spawnDrop('tonic', 2, b.x, b.y + 8, { vy: -330 });
      IW.audio.sfx('bossDie'); IW.audio.sfx('victory'); IW.audio.setMood('victory'); this._lastMood = 'victory';
      this.shake(17); this.flash = 1; this.endingPending = 2.1; this.endingShown = false; this.boss = null; this.autoSaveTimer = Math.min(this.autoSaveTimer, 5);
      this.ui.banner('破晓', 'DAYBREAK', '长夜退去。世界重新变得安静，而故事仍在继续。', 'victory');
      this.syncQuests(); this.scheduleSync();
    }

    // ============================================================ 弹射物
    spawnEnemyOrb(x, y, vx, vy, dmg, r, kind) {
      this.projectiles.push({ kind: kind || 'orb', owner: 'boss', x, y, vx, vy, dmg, life: 4.4, r: r || 8, pierce: 1, light: 1.4 });
    }
    updateProjectiles(dt) {
      const p = this.player;
      for (const pr of this.projectiles) {
        if (pr.dead) continue;
        if (pr.delay > 0) { pr.delay -= dt; if (pr.delay <= 0) pr.delay = 0; else continue; }
        pr.life -= dt; if (pr.life <= 0) { pr.dead = true; continue; }
        if (pr.kind === 'arrow') { pr.vy += 105 * dt; pr.angle = Math.atan2(pr.vy, pr.vx); }
        else if (pr.kind === 'rain') { pr.vy = 580; }
        pr.x += pr.vx * dt; pr.y += pr.vy * dt;
        // 固体墙碰撞
        if (this.isSolidAtWorld(pr.x, pr.y)) {
          pr.dead = true;
          if (pr.kind === 'orb' || pr.kind === 'wave') this.spawnParticles(pr.x, pr.y, pr.owner === 'player' ? 'spark' : 'ink', 6, { speed: 90, life: 0.4, kind: 'square' });
          else if (pr.kind === 'arrow') this.spawnParticles(pr.x, pr.y, 'dust', 3, { speed: 40, life: 0.25, kind: 'sq' });
          else if (pr.kind === 'rain') { this.spawnParticles(pr.x, pr.y, 'ink', 7, { speed: 80, life: 0.45, kind: 'square' }); }
          continue;
        }
        if (pr.kind === 'orb' && Math.random() < 0.65) this.spawnParticles(pr.x, pr.y, pr.owner === 'player' ? 'spark' : 'ink', 1, { speed: 15, life: 0.3, kind: 'plus', grav: 0 });
        if (pr.kind === 'wave' && Math.random() < 0.9) this.spawnParticles(pr.x + rand(-4, 4), pr.y + rand(-4, 4), 'spark', 1, { speed: 20, life: 0.3, kind: 'plus', grav: 0 });
        if (pr.kind === 'rain' && pr.y > p.y + 240) { /* 未命中玩家则消失 */ }
        if (pr.owner === 'player') {
          let hit = false;
          if (this.boss && !this.boss.dead && !pr.hitSet.has('boss')) {
            const b = this.boss; if (dist(pr.x, pr.y, b.x, b.y) <= pr.r + b.r) {
              pr.hitSet.add('boss'); const crit = Math.random() < 0.11; let dmg = pr.dmg * rand(0.92, 1.08) * (crit ? 1.6 : 1); dmg = Math.max(1, Math.round(dmg));
              this.hurtBoss(dmg, sign(pr.vx) || 1, 80, crit); pr.pierce--; if (pr.pierce <= 0) { pr.dead = true; hit = true; }
            }
          }
          if (!hit) for (const e of this.enemies) {
            if (e.dead || pr.hitSet.has(e.uid)) continue;
            if (dist(pr.x, pr.y, e.x, e.y) <= pr.r + e.r) {
              pr.hitSet.add(e.uid);
              this.hitTarget(e, pr.dmg, sign(pr.vx) || 1, pr.kind === 'arrow' ? 230 : (pr.kind === 'wave' ? 260 : 190), { noCrit: false });
              pr.pierce--; if (pr.pierce <= 0) { pr.dead = true; break; }
            }
          }
        } else {
          // 敌方弹幕 / Boss
          if (pr.delay <= 0 && pr.kind === 'rain' && pr.y > p.y + 300) { pr.dead = true; continue; }
          if (overlapRectCircle(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, pr.x, pr.y, pr.r)) {
            const dealt = this.damagePlayer(pr.dmg, sign(pr.vx) || sign(p.x - pr.x) || 1, { knock: pr.kind === 'rain' ? 300 : 260 });
            if (dealt || pr.kind === 'orb' || pr.kind === 'rain') {
              pr.dead = true; this.spawnParticles(pr.x, pr.y, 'ink', 7, { speed: 90, life: 0.4, kind: 'square' });
            }
          }
        }
        if (Math.abs(pr.x - p.x) > 2400 || Math.abs(pr.y - p.y) > 1800) pr.dead = true;
      }
      this.projectiles = this.projectiles.filter(pr => !pr.dead);
    }

    // ============================================================ 掉落物
    updateDrops(dt) {
      const p = this.player;
      for (const d of this.drops) {
        d.age += dt; d.delay = Math.max(0, d.delay - dt);
        const dx = p.x - d.x, dy = (p.y - 2) - d.y, dd = Math.hypot(dx, dy) || 1;
        if (!p.dead && d.delay <= 0 && dd < 96) d.mag = true;
        if (d.mag && !p.dead) {
          const sp = 380 + Math.min(420, (96 - Math.min(dd, 96)) * 3.2);
          d.vx = approach(d.vx, dx / dd * sp, 1700 * dt); d.vy = approach(d.vy, dy / dd * sp, 1700 * dt);
          d.x += d.vx * dt; d.y += d.vy * dt;
          if (dd < 22) this.collectDrop(d);
          continue;
        }
        d.vy += 1150 * dt; d.vy = Math.min(d.vy, 760);
        const oldVx = d.vx;
        const hitX = this.moveBodyX(d, d.vx * dt); if (hitX) { d.vx = -oldVx * 0.35; }
        const yr = this.moveBodyY(d, d.vy * dt, false);
        if (yr.landed) { d.vy = 0; d.vx *= 0.78; if (Math.abs(d.vx) < 8) d.vx = 0; }
        if (d.age > 260) d.dead = true;
      }
      this.drops = this.drops.filter(d => !d.dead);
    }
    collectDrop(d) {
      if (d.dead) return; const added = this.addItem(d.id, d.count, { silent: true });
      if (added <= 0) { if (this.player.useToastCd <= 0) { this.player.useToastCd = 1.2; this.ui.toast('行囊已满', { mark: '·' }); } d.delay = 0.8; d.mag = false; return; }
      d.count -= added; if (d.count <= 0) d.dead = true;
      this.floatTexts.push({ x: d.x, y: d.y - 6, text: '+' + added + ' ' + ITEMS[d.id].name, kind: 'item', life: 0.8, max: 0.8, vy: -26 });
      IW.audio.sfx('pickup', { n: Math.min(6, added) }); this.refreshHotbar(); this.refreshInventory(); this.scheduleSync();
    }
    spawnParticles(x, y, color, count, opt) {
      opt = opt || {};
      if (this.particles.length > 750) count = Math.min(count, 4);
      for (let i = 0; i < count; i++) {
        const life = (opt.life || 0.6) * rand(0.65, 1.15), ang = opt.dir != null ? (opt.dir + rand(-0.7, 0.7) + (opt.dir === 0 ? rand(0, Math.PI * 2) : 0)) : rand(0, Math.PI * 2), sp = (opt.speed || 100) * rand(0.35, 1.1);
        this.particles.push({ x: x + rand(-4, 4), y: y + rand(-4, 4), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - (opt.grav ? 20 : 0), life, max: life, color, kind: opt.kind || 'square', size: opt.size || (Math.random() < 0.3 ? 3 : 2), grav: opt.grav == null ? 420 : opt.grav });
      }
    }
    updateParticles(dt) {
      for (const q of this.particles) {
        q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.grav == null ? 420 : q.grav) * dt; q.vx *= (1 - Math.min(0.6, dt * 1.0));
        if (q.life <= 0) q.dead = true;
      }
      this.particles = this.particles.filter(q => !q.dead);
      for (const f of this.floatTexts) { f.life -= dt; f.y += f.vy * dt; f.vy *= Math.max(0, 1 - dt * 2.2); }
      this.floatTexts = this.floatTexts.filter(f => f.life > 0);
      // 环境粒子（落叶 / 萤火 / 洞穴微尘）
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0) {
        this.ambientTimer = 0.14;
        const p = this.player, bi = this.biomeAtPlayer(), env = this.dayInfo || this.getDayInfo();
        const x = p.x + rand(-this.vw * 2, this.vw * 2), y = p.y + rand(-this.vh * 2, this.vh * 2);
        if (bi.depth < 5) {
          if (env.isNight && Math.random() < 0.4) this.particles.push({ x, y, vx: rand(-10, 10), vy: rand(-20, 5), life: 3.2, max: 3.2, color: 'firefly', kind: 'firefly', size: 2, grav: 0 });
          else if (!env.isNight && Math.random() < (this.weather === 'rain' ? 0.5 : 0.25) && this.weather === 'clear') this.particles.push({ x, y: p.y - rand(80, 200), vx: rand(-35, -10), vy: rand(18, 42), life: 3.2, max: 3.2, color: 'leaf', kind: 'leaf', size: 2, grav: 4 });
        } else if (Math.random() < 0.28) this.particles.push({ x, y, vx: rand(-8, 8), vy: rand(-12, 2), life: 2.6, max: 2.6, color: 'dust', kind: 'sq', size: 1, grav: 0 });
      }
    }
    // 小工具：光照颜色仅存字符串 key，渲染器解释

    floatText(x, y, text, kind) { this.floatTexts.push({ x, y, text, kind: kind || 'enemy', life: 0.75, max: 0.75, vy: -40 }); }

    // ============================================================ 物品栏
    eachSlot(cb) {
      for (let i = 0; i < 10; i++) cb(this.hotbar, i);
      for (let i = 0; i < 30; i++) cb(this.bag, i);
    }
    countItem(id) {
      let n = 0; for (let i = 0; i < 10; i++) { const s = this.hotbar[i]; if (s && s.id === id) n += s.count; }
      for (let i = 0; i < 30; i++) { const s = this.bag[i]; if (s && s.id === id) n += s.count; }
      return n;
    }
    // 返回实际加入数量
    addItem(id, count, opts) {
      opts = opts || {}; const it = ITEMS[id]; if (!it || count <= 0) return 0;
      const max = IW.maxStack(id); let rem = count; const lists = [this.hotbar, this.bag];
      // 先尝试叠加到已有堆
      for (const list of lists) for (let i = 0; i < list.length && rem > 0; i++) {
        const s = list[i]; if (s && s.id === id && s.count < max) { const take = Math.min(max - s.count, rem); s.count += take; rem -= take; }
      }
      // 空位：背包优先，其次快捷栏
      for (const list of [this.bag, this.hotbar]) for (let i = 0; i < list.length && rem > 0; i++) {
        if (!list[i]) { const put = Math.min(max, rem); list[i] = { id, count: put }; rem -= put; }
      }
      const added = count - rem;
      if (!opts.silent && added > 0) { this.refreshHotbar(); this.refreshInventory(); }
      if (rem > 0 && !opts.noDrop) { // 放不下：掉在脚边
        this.spawnDrop(id, rem, this.player.x + rand(-14, 14), this.player.y - 18, { delay: 1.0, vy: -160 });
      }
      return added;
    }
    removeItem(id, count) {
      let rem = count;
      // 背包从后往前，快捷栏从后往前，尽量不动前面的常用格
      for (const list of [this.bag, this.hotbar]) for (let i = list.length - 1; i >= 0 && rem > 0; i--) {
        const s = list[i]; if (s && s.id === id) { const take = Math.min(s.count, rem); s.count -= take; rem -= take; if (s.count <= 0) list[i] = null; }
      }
      if (rem < count) { this.refreshHotbar(); this.refreshInventory(); }
      return count - rem;
    }
    refreshHotbar() { if (this.ui) this.ui.refreshHotbar(this); }
    refreshInventory() { if (this.ui && this.ui.modal === 'inventory') this.ui.refreshInventory(this); else if (this.ui && this.ui.modal === 'chest') this.ui.refreshChest(this); }

    // ============================================================ 交互与休憩
    findInteraction() {
      const p = this.player, ptx = Math.floor(p.x / TS), pty = Math.floor(p.y / TS);
      let best = null, bestD = 1e9;
      for (let ty = pty - 4; ty <= pty + 4; ty++) for (let tx = ptx - 5; tx <= ptx + 5; tx++) {
        if (!this.world.inb(tx, ty)) continue;
        const id = this.world.get(tx, ty), kind = INTERACTIVE[id]; if (!kind) continue;
        // 祭坛 / 纪碑视觉较高，锚点在底部，用中心点计算即可
        const d = dist(p.x, p.y, (tx + 0.5) * TS, (ty + 0.5) * TS);
        if (d > 4.5 * TS) continue;
        // 有更近的同类/其他：取最近
        if (d < bestD) { bestD = d; best = { tx, ty, id, kind }; }
      }
      if (!best) return null;
      let label = '';
      if (best.kind === 'workbench' || best.kind === 'furnace' || best.kind === 'anvil') label = '打开' + TILES[best.id].name + ' · 手作';
      else if (best.kind === 'chest') label = '打开木箱';
      else if (best.kind === 'campfire') label = '在营火旁休憩';
      else if (best.kind === 'altar') label = this.flags.bossDefeated ? '察看唤夜祭坛' : (this.boss ? '祭坛正在共鸣' : '唤醒蚀月之眼');
      else if (best.kind === 'waystone') label = this.isWaystoneLit(best.tx, best.ty) ? '触碰远古纪碑' : '唤醒远古纪碑';
      best.label = label; return best;
    }
    getNearbyStations() {
      const p = this.player, ptx = Math.floor(p.x / TS), pty = Math.floor(p.y / TS), out = { workbench: false, furnace: false, anvil: false, campfire: false, list: [] };
      for (let ty = pty - 6; ty <= pty + 6; ty++) for (let tx = ptx - 7; tx <= ptx + 7; tx++) {
        const id = this.world.get(tx, ty); for (const k of Object.keys(STATION_TILE)) if (STATION_TILE[k] === id) { if (!out[k]) { out[k] = true; out.list.push(k); } }
      }
      return out;
    }
    isWaystoneLit(tx, ty) {
      const pos = this.world.waystonePos;
      for (let i = 0; i < pos.length; i++) if (pos[i] && pos[i].x === tx && pos[i].y === ty) return !!this.waystones[i];
      return false;
    }
    waystoneIndexAt(tx, ty) {
      const pos = this.world.waystonePos; for (let i = 0; i < pos.length; i++) if (pos[i] && pos[i].x === tx && pos[i].y === ty) return i; return -1;
    }
    tryInteract() {
      const p = this.player; if (p.dead || !this.world) return;
      const it = this.findInteraction(); if (!it) return;
      const tile = it.id;
      if (it.kind === 'workbench' || it.kind === 'furnace' || it.kind === 'anvil') { IW.audio.sfx('open'); this.ui.openInventory({ focusStation: it.kind }); return; }
      if (it.kind === 'chest') {
        const key = it.tx + ',' + it.ty; if (!this.chests[key]) this.chests[key] = new Array(20).fill(null);
        IW.audio.sfx('open'); this.ui.openChest(it.tx, it.ty); return;
      }
      if (it.kind === 'campfire') {
        IW.audio.sfx('click');
        this.ui.confirm({ kicker: 'REST', title: '在营火旁休憩？', text: '火焰会替你守夜，直到下一个清晨。\n若附近有敌人，它们可不会等你醒来。', confirm: '休憩至清晨', cancel: '再等等', onConfirm: () => this.restAtCampfire() });
        return;
      }
      if (it.kind === 'altar') {
        if (this.flags.bossDefeated) { IW.audio.sfx('click'); this.ui.toast('祭坛已沉寂 · 长夜已破', { mark: '·', text: '世界仍在等待你的下一座小屋。' }); return; }
        if (this.boss) { this.ui.toast('蚀月之眼正在凝视你', { mark: '◉' }); return; }
        IW.audio.sfx('click');
        this.ui.confirm({ kicker: 'THE ECLIPSE EYE', title: '唤醒「蚀月之眼」？', text: '古老的守夜者将从祭坛上空降临。\n它会冲撞、喷吐墨弹，在残血时召唤蚀月之雨。\n失败没有惩罚——回到营火，重整旗鼓再来。', confirm: '敲响祭坛', cancel: '暂缓', danger: true, onConfirm: () => this.startBossFight() });
        return;
      }
      if (it.kind === 'waystone') {
        const idx = this.waystoneIndexAt(it.tx, it.ty); if (idx < 0) return;
        if (this.waystones[idx]) { this.healPlayer(this.player.maxHp, true); IW.audio.sfx('waystone'); this.ui.showLore(idx, IW.WAYSTONE_LORE[idx], true); return; }
        this.waystones[idx] = true; this.player.maxHp += 15; this.healPlayer(this.player.maxHp, true);
        this.spawnParticles((it.tx + 0.5) * TS, (it.ty + 0.5) * TS - 20, 'spark', 26, { speed: 150, life: 1.0, kind: 'plus', grav: -10 });
        this.flash = 0.5; this.shake(6); IW.audio.sfx('waystone');
        this.syncQuests(); this.scheduleSync();
        this.ui.showLore(idx, IW.WAYSTONE_LORE[idx], false, () => this.checkWaystonesAfter());
        return;
      }
    }
    checkWaystonesAfter() { this.syncQuests(); }
    restAtCampfire() {
      const p = this.player;
      if (this.boss) { this.ui.toast('战斗正酣 · 无法休憩', { mark: '!' }); return; }
      const near = this.enemies.some(e => !e.dead && e.spawnT <= 0 && dist(e.x, e.y, p.x, p.y) < 430);
      if (near) { this.ui.toast('附近还有敌人 · 先清理干净', { mark: '!' }); IW.audio.sfx('error'); return; }
      const next = (Math.floor(this.time / CYCLE) + 1) * CYCLE;
      this.time = next + 0.1; this.autoSaveTimer = Math.min(this.autoSaveTimer, 4);
      p.hp = p.maxHp; p.breath = 10; p.regenDelay = 0; p.invuln = 2.5; p.hurtTime = 0;
      this.enemies = []; this.projectiles = []; this.weather = 'clear'; this.updateWeather();
      this.flash = 0.45; IW.audio.sfx('rest');
      this.spawnParticles(p.x, p.y - 10, 'spark', 20, { speed: 90, life: 1.0, kind: 'plus', grav: -20 });
      this._lastDay = Math.floor(this.time / CYCLE) + 1;
      this.ui.banner('第 ' + this._lastDay + ' 天', 'A NEW MORNING', '火焰燃尽了长夜。你揉了揉眼睛，世界又是崭新的一张白纸。', 'day');
      this.ui.toast('你在营火旁睡到了清晨', { mark: '☼', text: '生命已恢复，黑夜与敌人暂时退去。' });
      this.world.reveal(Math.floor(p.x / TS), Math.floor(p.y / TS), 11);
    }

    // ============================================================ 任务 / 提示 / 世界计时器
    scheduleSync() { if (this.syncTimer > 0.1) this.syncTimer = 0.08; }
    syncQuests(fromLoad) {
      let guard = 0;
      while (guard++ < 10) {
        const q = IW.QUESTS.find(q => this.questsDone.indexOf(q.id) < 0); if (!q) break;
        if (q.progress(this) < q.goal) break;
        this.questsDone.push(q.id);
        if (!fromLoad) {
          if (q.reward) for (const rwd of q.reward) this.addItem(rwd.id, rwd.count, { silent: true });
          IW.audio.sfx('craft');
          this.ui.toast('任务完成 · ' + q.title, { mark: '✓', text: '获得 ' + q.rewardText, accent: true });
        }
      }
      this.questIndex = IW.QUESTS.findIndex(q => this.questsDone.indexOf(q.id) < 0); if (this.questIndex < 0) this.questIndex = IW.QUESTS.length;
      this.refreshHotbar(); if (this.ui && this.ui.modal === 'inventory') this.ui.refreshInventory(this);
    }
    onCrafted(recipe) {
      this.stats.crafted++;
      if (recipe.out === 'iron_bar') this.stats.ironSmelted++;
      if (['iron_sword', 'crystal_blade', 'moon_staff', 'dawn_blade'].indexOf(recipe.out) >= 0) this.stats.ironWeaponCrafted = 1;
      this.syncQuests();
    }
    updateWorldTimers(dt) {
      this.syncTimer -= dt; if (this.syncTimer <= 0) { this.syncTimer = 0.5; this.syncQuests(false); }
      // 地图探索
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        this.revealTimer = 0.22; const p = this.player, tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
        const bi = this.biomeAtPlayer(); this.world.reveal(tx, ty, bi.depth > 8 ? 8 : (this.boss ? 15 : 11));
        if (this.boss) this.world.reveal(Math.floor(this.boss.x / TS), Math.floor(this.boss.y / TS), 6);
      }
      // 交互提示对象
      const it = this.findInteraction(); this.interact = it;
      // 玩家所在的区域名称（用于 UI 显示，不弹横幅）
      const bi = this.biomeAtPlayer();
      this.zoneInfo = bi.depth > 60 ? '深渊裂隙' : bi.depth > 12 ? '幽暗洞窟' : bi.depth > 6 ? '地下岩层' : bi.biome.name;
      this.zoneEn = bi.depth > 60 ? 'THE ABYSS' : bi.depth > 12 ? 'DEEP HOLLOW' : bi.depth > 6 ? 'UNDERCAVERN' : bi.biome.en;
      this.zoneDepth = Math.max(0, Math.round(bi.depth));
      // 死亡时仍需要 ui 处理
    }
  }

  IW.Game = Game;
  IW.GAME_CONST = { STEP, REACH, ENEMY_DEFS, INTERACTIVE, MOVE, JUMP, DASH_CD };
})();
