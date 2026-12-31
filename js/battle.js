/* 墨野 INKWILD — Boss 战试炼：直面「蚀月之眼」的三阶段首领战（无背包、无合成、无地图、无存档） */
(function () {
  'use strict';
  const IW = window.IW;
  const $ = id => document.getElementById(id);
  const TS = IW.TS;

  const WEAPONS = [
    { slot: 0, id: 'wood_sword', key: '1', name: '木剑', kind: '近战 · 宽弧挥砍' },
    { slot: 1, id: 'wood_bow', key: '2', name: '短弓', kind: '远程 · 消耗墨箭' },
    { slot: 2, id: 'moon_staff', key: '3', name: '月晶杖', kind: '法术 · 穿透法球' },
    { slot: 3, id: 'crystal_blade', key: '4', name: '月刃', kind: '重斩 · 33 精力' }
  ];

  const MAX_HP = 200;
  const START_SEED = 20261225;
  const BOSS_PHASES = ['一相 · 凝视', '二相 · 裂瞳', '三相 · 蚀月'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }

  class BattleUi {
    constructor(battle) { this.battle = battle; this.modal = null; }
    toast(title, opts) {
      if (title && /没有墨箭/.test(title)) title = '墨箭用尽了 · 先换一件武器吧';
      this.battle.say(title);
    }
    banner(title, en, sub, type) { this.battle.showBanner(title, en, sub, type); }
    flashSaved() {}
    refreshHotbar() { this.battle.updateWeaponStrip(); }
    refreshInventory() {}
    refreshChest() {}
    updateFast() {}
    handleModalKey() { return false; }
    openInventory() {}
    openChest() {}
    openMap() {}
    openPause() {}
    confirm() {}
    showLore() {}
    showDeath() {}
    showEnding() {}
  }

  const Battle = {
    game: null, renderer: null, ui: null,
    state: 'boot', timer: 0, elapsed: 0, arena: null,
    bossStarted: false, lastBossPhase: 1, lastBossHpPct: 100,
    toastTimer: 0, overlayOpen: true,

    init() {
      this.refs = {
        hud: $('hud'), overlay: $('overlay'), overlayContent: $('overlay-content'),
        hpFill: $('hp-fill'), hpText: $('hp-text'), healthPanel: document.querySelector('.health-panel'),
        staminaFill: $('stamina-fill'), staminaText: $('stamina-text'),
        waveLabel: $('wave-label'), enemyCount: $('enemy-count'),
        bossBar: $('boss-bar'), bossFill: $('boss-fill'), bossPhase: $('boss-phase'), bossHpText: $('boss-hp-text'),
        banner: $('wave-banner'), wbKicker: $('wb-kicker'), wbTitle: $('wb-title'), wbEn: $('wb-en'), wbSub: $('wb-sub'),
        toast: $('toast'), weaponStrip: $('weapon-strip')
      };
      this.buildWeaponStrip();
      const canvas = $('game');
      this.renderer = new IW.Renderer(canvas);
      this.game = new IW.Duel(canvas, this.renderer, new BattleUi(this), this);
      const brief = document.querySelector('.phase-brief'), eyeBrief = brief.innerHTML;
      const note = document.querySelector('.note');
      const preview = () => {
        if (!$('title')) return;
        const k = $('encounter').value === 'knight';
        $('title').textContent = k ? '暮钟骑士' : '蚀月之眼';
        $('story').innerHTML = k ? '钟楼塌了。守钟人把最后一口铜钟铸成了剑。<br>看剑尖闪光再滚。绕到背后，提防回身横扫。' : '每逢月蚀，火旁便多一柄剑。<br>红线锁定后翻滚，等最后一击落地再近身反击。';
        brief.innerHTML = k ? '<span><b>一相 · 缄默</b>　拖剑、迟斩、跃砸</span><span><b>二相 · 熔钟</b>　火刃连斩、地火波</span>' : eyeBrief;
        note.textContent = 'Enter 开战　 /　 R 重试　 /　 结算时可更换首领与遗物';
      };
      $('encounter').onchange = preview; preview();
      this.renderer.game = this.game;

      $('overlay').addEventListener('click', e => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        if (btn.dataset.action === 'start' || btn.dataset.action === 'retry') this.begin();
      });
      this.refs.weaponStrip.addEventListener('click', e => {
        const btn = e.target.closest('.weapon');
        if (!btn || this.state !== 'running') return;
        this.game.selectSlot(Number(btn.dataset.slot));
      });
      window.addEventListener('keydown', e => {
        if (this.overlayOpen && (e.code === 'Enter' || e.code === 'KeyR')) {
          e.preventDefault();
          this.begin();
        }
      });

      // 先把场景准备好放在开始遮罩后面；点击后再解除暂停并唤醒 Boss。
      this.prepare();
      window.INK_BATTLE = this;
      if (location.search==='?forge=1') {
        this.waiting=true;
        $('start-btn').disabled=true; $('start-btn').textContent='等待工坊地图 · 请从试战进入';
        const receive=e=>{
          const fromForge=e.source===opener && (location.protocol==='file:' ? e.origin==='null' : e.origin===location.origin);
          if(!opener||!fromForge||e.data?.type!=='ink:level')return;
          try {
            const m=IW.Forge.importObject(e.data.map);LevelKit.checkArena(m);
            this.custom=m;this.prepare();this.waiting=false;
            $('start-btn').disabled=false;$('start-btn').textContent='试战 · '+m.name;
            window.removeEventListener('message',receive);
          }catch(err){$('start-btn').textContent=err.message;}
        };
        window.addEventListener('message',receive);
        window.opener?.postMessage('ink:ready',location.protocol==='file:'?'*':location.origin);
      }
    },

    buildWeaponStrip() {
      const strip = this.refs.weaponStrip;
      strip.innerHTML = '';
      for (const w of WEAPONS) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'weapon'; b.dataset.slot = String(w.slot);
        b.setAttribute('aria-label', w.key + ' ' + w.name + ' ' + w.kind);
        const key = document.createElement('span'); key.className = 'w-key'; key.textContent = w.key;
        const img = document.createElement('img'); img.alt = ''; img.draggable = false; img.src = IW.iconURL(w.id, 64);
        const copy = document.createElement('span'); copy.className = 'w-name'; copy.textContent = w.name;
        const small = document.createElement('span'); small.className = 'w-kind'; small.textContent = w.kind; copy.appendChild(small);
        b.append(key, img, copy);
        strip.appendChild(b);
      }
    },

    /** 新开或重开：重建世界，但保留同一个 Game / Renderer 实例。 */
    prepare() {
      const g = this.game;
      clearTimeout(this.toastTimer);
      this.refs.toast.hidden = true;
      this.refs.banner.classList.remove('show', 'boss', 'victory');
      this.refs.overlayContent.className = 'panel start-panel';
      this.refs.hud.hidden = true;
      this.overlayOpen = true;
      this.refs.overlay.hidden = false;

      g.newGame(START_SEED, String(START_SEED));
      this.configureDemo(g);

      this.state = 'ready'; this.timer = 0; this.elapsed = 0; this.bossStarted = false;
      g.paused = true; g.acc = 0; g.lastTs = performance.now();
      this.updateHud();
      if (!g.active) g.start();
    },

    /**
     * 把营地改成比视野还宽的封闭山谷：地面统一铺平，左右用可见、实心的岩壁收边。
     * 不再用坐标硬夹玩家——走到尽头撞到的是石头，不是空气墙。
     */
    shapeArena(g) {
      const w = g.world, TILE = IW.TILE, W = IW.W;
      if(this.custom){
        const m=this.custom,{x,y}=m.spawn;
        w.tiles.set(m.tiles);w.walls.set(m.walls);w.liquids.set(m.liquids);w.sy.set(IW.Forge.computeSy(m));
        w.decor=m.decor;w.landmarks=[];w.campY=y;w.spawn={x:(x+.5)*TS,y:y*TS};
        this.arena={centerX:w.spawn.x,groundY:y*TS,left:(x-16)*TS,right:(x+17)*TS};
        w.reveal(x,y,48);return;
      }
      const cx = IW.WORLD_FEATURES.campX, campY = w.campY;
      const floorLeft = cx - 42, floorRight = cx + 42;
      // 两侧崖壁从场地边缘向外逐级升高；内侧至少 6 格，冲刺+跳跃也翻不过去。
      const cliffs = [
        [cx - 50, 4], [cx - 49, 6], [cx - 48, 8], [cx - 47, 11], [cx - 46, 13], [cx - 45, 11], [cx - 44, 9], [cx - 43, 6],
        [cx + 43, 6], [cx + 44, 8], [cx + 45, 10], [cx + 46, 12], [cx + 47, 11], [cx + 48, 9], [cx + 49, 7], [cx + 50, 4]
      ];
      const block = (x, y, id) => { const i = y * W + x; w.tiles[i] = id; w.liquids[i] = 0; };

      // 大扫除前先记下原营地的营火、木箱和两支火把（它们是非固体布景）。
      const keep = [];
      for (let y = campY - 8; y < campY; y++) for (let x = cx - 14; x <= cx + 17; x++) {
        const id = w.tiles[y * W + x];
        if (id === TILE.TORCH || id === TILE.CAMPFIRE || id === TILE.CHEST) keep.push([x, y, id]);
      }
      // 清掉旧营地外原来的坡地、树干、洞穴口与杂草，重新铺一块宽台地。
      for (let x = cx - 50; x <= cx + 50; x++) {
        for (let y = 0; y < campY; y++) {
          const i = y * W + x;
          w.tiles[i] = 0; w.liquids[i] = 0; w.walls[i] = 0;
        }
      }
      for (let x = floorLeft; x <= floorRight; x++) {
        for (let y = campY; y <= campY + 8; y++) {
          block(x, y, y === campY ? TILE.GRASS : TILE.DIRT);
          w.walls[y * W + x] = y === campY ? 0 : 1;
        }
        w.sy[x] = campY; // 光照/深度按新的地表高度计算
      }
      for (const [x, h] of cliffs) {
        const topY = campY - h;
        for (let y = topY; y <= campY + 8; y++) {
          // 草皮 → 土层 → 墨岩，形成有层次的天然崖壁。
          const id = y === topY ? TILE.GRASS : (y <= topY + 1 ? TILE.DIRT : TILE.STONE);
          block(x, y, id);
          w.walls[y * W + x] = y === topY ? 0 : 1;
        }
      }
      // 崖顶长几丛草、两棵矮树，让边界像山崖而不是方盒子。
      const crests = {
        [cx - 50]: 4, [cx - 49]: 6, [cx - 48]: 8, [cx - 47]: 11, [cx - 46]: 13, [cx - 45]: 11, [cx - 44]: 9, [cx - 43]: 6,
        [cx + 43]: 6, [cx + 44]: 8, [cx + 45]: 10, [cx + 46]: 12, [cx + 47]: 11, [cx + 48]: 9, [cx + 49]: 7, [cx + 50]: 4
      };
      for (const x of [cx - 49, cx - 47, cx - 40, cx + 44, cx + 47, cx + 49]) {
        w.tiles[(campY - crests[x] - 1) * W + x] = TILE.TUFT;
      }
      for (const x of [cx - 46, cx + 46]) w.tiles[(campY - crests[x] - 1) * W + x] = TILE.FLOWER;
      // 矮树只长在肩部，不占最高的尖峰（也能让整个树冠留在画面内）。
      for (const [x, n] of [[cx - 48, 4], [cx - 44, 3], [cx + 44, 4], [cx + 48, 3]]) {
        for (let k = 1; k <= n; k++) w.tiles[(campY - crests[x] - k) * W + x] = TILE.TREE;
      }
      for (const [x, y, id] of keep) w.tiles[y * W + x] = id;

      // 营地两侧添一些可穿行的草、花与旧火把，让扩出来的地方仍像墨野的一部分。
      const tufts = [66, 70, 74, 78, 82, 87, 91, 97, 116, 120, 124, 129, 133, 137, 140, 145];
      const flowers = [68, 76, 84, 95, 118, 126, 135, 143];
      const torches = [65, 84, 124, 143];
      for (const x of tufts) if (!w.tiles[(campY - 1) * W + x]) block(x, campY - 1, TILE.TUFT);
      for (const x of flowers) if (!w.tiles[(campY - 1) * W + x]) block(x, campY - 1, TILE.FLOWER);
      for (const x of torches) block(x, campY - 1, TILE.TORCH);

      this.arena = {
        centerX: g.world.spawn.x, groundY: campY * TS,
        left: floorLeft * TS, right: (floorRight + 1) * TS
      };
      w.reveal(cx, campY - 2, 48);
    },

    configureDemo(g) {
      // 固定白昼，让画面清晰稳定；Demo 不需要昼夜循环。
      g.time = 90; g.weather = 'clear'; g.autoSaveTimer = 1e9;
      g.dayInfo = g.getDayInfo();
      // 关闭背包/合成/自动存档/交互，只保留战斗。
      g.save = function () { return false; };
      g.syncQuests = function () {};
      g.tryInteract = function () {};
      g.updateSpawning = function (dt) { Battle.update(dt); };

      this.shapeArena(g);

      // 试炼补给每局重置。
      const hb = new Array(10).fill(null);
      WEAPONS.forEach((w, i) => { hb[i] = { id: w.id, count: 1 }; });
      g.hotbar = hb;
      g.bag = IW.emptyBag();
      g.bag[0] = { id: 'arrow', count: 12 };
      g.sel = 0;
      g.enemies = []; g.projectiles = []; g.drops = []; g.particles = []; g.floatTexts = [];
      g.mining = null; g.boss = null; g.flags.bossDefeated = false; g.flags.bossSpawned = false;
      g.stats.kills = 0; g.questsDone = []; g.stats.playTime = 0;
      g.time = 90;

      const p = g.player;
      p.maxHp = MAX_HP; p.hp = MAX_HP; p.breath = 10; p.dead = false;
      p.x = g.world.spawn.x; p.y = g.world.spawn.y - p.h / 2 - 2; p.vx = 0; p.vy = 0;
      p.facing = 1; p.invuln = 0.8; p.stamina = p.maxStamina;
      g.cam.x = p.x; g.cam.y = p.y - 20; g.snapCamera();
      g.world.reveal(Math.floor(p.x / TS), Math.floor(p.y / TS), 48);

      this.elapsed = 0; this.state = 'ready'; this.timer = 0; this.bossStarted = false;
      this.lastBossPhase = 1; this.lastBossHpPct = 100; this.elapsed = 0;
      this.refs.bossBar.hidden = true;
      this.refs.healthPanel.classList.remove('low');
      this.refs.banner.classList.remove('show', 'boss', 'victory');
      this.updateWeaponStrip(); g._lastMood = '';
    },

    /** 点击开始 / 再战：“蚀月之眼”立刻入场。 */
    begin() {
      if(this.waiting)return;
      if (this.state !== 'ready' && this.state !== 'over') return;
      if (this.state === 'over') this.prepare();
      const g = this.game;
      // 必须在用户手势中创建 AudioContext。
      IW.audio.ensure(); IW.audio.setEnabled(true); IW.audio.sfx('click');
      this.refs.overlay.hidden = true; this.overlayOpen = false;
      this.refs.hud.hidden = false;
      this.state = 'running'; this.elapsed = 0; this.timer = 0;
      this.lastBossPhase = 1; this.lastBossHpPct = 100;
      g.keys.clear(); g.releaseInputs();
      const green = $('ring').value === 'green';
      Object.assign(g.player,{hp:green?120:150,maxHp:green?120:150,recovery:green?45:33,flasks:3});
      g.paused = false; g.acc = 0; g.lastTs = performance.now();
      g._lastMood = 'boss'; IW.audio.setMood('boss');
      if (!g.active) g.start();

      this.knight = $('encounter').value === 'knight';
      this.phases = this.knight ? 2 : 3;
      const name = this.knight ? '暮钟骑士' : '蚀月之眼';
      $('wave-label').textContent = 'BOSS · '+name;
      document.querySelector('.boss-name').textContent = name;
      $('boss-en').textContent = this.knight ? 'KNIGHT OF THE LAST BELL' : 'THE ECLIPSE EYE';
      const marks = document.querySelectorAll('.boss-mark');
      marks[0].style.left = this.knight ? '50%' : '60%'; marks[1].hidden = this.knight;
      g.startBossFight();
      this.bossStarted = true;
      this.updateHud();
    },

    // ============================================================ 每帧逻辑（由 Game 固定步长调用）
    update(dt) {
      const g = this.game; if (!g || !g.world || !g.player) return;
      const p = g.player;
      g.time = 294;

      if (this.state === 'running') {
        this.elapsed += dt;
        if (p.dead) {
          this.state = 'dying'; this.timer = 1.1;
          IW.audio.setMood('night');
          this.updateHud(); return;
        }
        // 玩家由实心岩壁挡住；只把会飞的首领与飞瞳留在谷内。
        this.clampActors();
        const b = g.boss;
        if (b && !b.dead) {
          this.lastBossPhase = clamp(b.phase || 1, 1, 3);
          this.lastBossHpPct = Math.max(0, b.hp / b.maxHp * 100);
        }
        if (g.flags.bossDefeated) this.onBossDefeated();
      } else if (this.state === 'dying') {
        this.timer -= dt;
        if (this.timer <= 0) { this.finish('defeat'); return; }
      } else if (this.state === 'victoryWait') {
        this.timer -= dt;
        if (IW.audio.mood !== 'victory') IW.audio.setMood('victory');
        if (this.timer <= 0) { this.finish('victory'); return; }
      }
      this.updateHud();
    },

    clampActors() {
      const g = this.game, a = this.arena;
      // 玩家没有坐标硬夹；两端是 6~13 格高的天然岩壁，由碰撞系统拦下。
      for (const e of g.enemies) {
        if (!e || e.dead) continue;
        const pad = 17;
        if (e.x < a.left + pad) { e.x = a.left + pad; e.vx = Math.abs(e.vx) * 0.6 + 10; }
        if (e.x > a.right - pad) { e.x = a.right - pad; e.vx = -(Math.abs(e.vx) * 0.6 + 10); }
        if (e.y > a.groundY + 260) { e.y = a.groundY - 80; e.vy = 0; }
        if (e.type === 'bat' || e.type === 'eye' || e.type === 'eyeling') e.y = Math.min(e.y, a.groundY - 22);
      }
      const b = g.boss;
      if (b && !b.dead) {
        b.x = clamp(b.x, a.left + b.r, a.right - b.r);
        b.y = clamp(b.y, 50, a.groundY - (b.knight ? 54 : 58));
      }
    },

    onBossDefeated() {
      if (this.state !== 'running') return;
      this.state = 'victoryWait'; this.timer = 2.4;
      this.lastBossPhase = this.phases; this.lastBossHpPct = 0;
      IW.audio.setMood('victory');
      this.updateHud();
    },

    // ============================================================ 结局遮罩
    finish(kind) {
      if (this.state === 'over') return;
      this.state = 'over';
      const g = this.game;
      g.paused = true; g.releaseInputs(); g.keys.clear();
      this.showResult(kind);
      this.updateHud(); // 结束后右上角从“长夜已破 / 第 n 相”切为“试炼结束”
    },

    showResult(kind) {
      const g = this.game, p = g.player;
      const victory = kind === 'victory';
      const c = this.refs.overlayContent;
      c.className = 'panel result' + (victory ? '' : ' defeat');
      const relic = $('ring').parentElement;
      const encounter = $('encounter').parentElement;
      if (victory) {
        c.innerHTML =
          '<div class="kicker">BOSS FIGHT · VICTORY</div>' +
          '<h1>破晓</h1>' +
          '<div class="result-en">DAYBREAK</div>' +
           '<p class="lead">天亮时，才看清那些剑上刻的都是同一个名字。<br>旧营地的火，还亮着。</p>' +
          '<div class="result-stats">' +
            '<div><b>' + fmtTime(this.elapsed) + '</b><span>用时</span></div>' +
            '<div><b>' + Math.max(1, Math.ceil(p.hp)) + ' / ' + Math.round(p.maxHp) + '</b><span>剩余生命</span></div>' +
            '<div><b>'+this.phases+' / '+this.phases+'</b><span>击破阶段</span></div>' +
          '</div>' +
          '<button class="primary" type="button" data-action="retry">再战一次 <span>↻</span></button>' +
          '<p class="note">按 Enter / R 也可以重新开始</p>';
      } else {
        c.innerHTML =
          '<div class="kicker">BOSS FIGHT · DEFEAT</div>' +
          '<h1>败北</h1>' +
          '<div class="result-en">THE ECLIPSE EYE PREVAILS</div>' +
           '<p class="lead">身殒。火旁又多了一柄剑。<br>看清冲锋的轨迹，躲开落墨，再试一次。</p>' +
          '<div class="result-stats">' +
            '<div><b>' + this.lastBossPhase + ' / '+this.phases+'</b><span>到达阶段</span></div>' +
            '<div><b>' + fmtTime(this.elapsed) + '</b><span>坚持时间</span></div>' +
            '<div><b>' + Math.round(this.lastBossHpPct) + '%</b><span>Boss 剩余生命</span></div>' +
          '</div>' +
          '<button class="primary" type="button" data-action="retry">再战一次 <span>↻</span></button>' +
          '<p class="note">按 Enter / R 也可以重新开始</p>';
      }
      this.refs.overlay.hidden = false;
      this.overlayOpen = true;
      const btn = c.querySelector('button[data-action="retry"]');
      if (this.knight) {
        c.querySelector('h1').textContent = victory ? '钟声止息' : '身殒';
        c.querySelector('.result-en').textContent = victory ? 'THE LAST TOLL' : 'THE BELL STILL TOLLS';
        c.querySelector('.lead').textContent = victory ? '剑身裂成两片。山谷里，迟了许多年的晚钟终于响了。' : '举剑不等于出剑。等剑尖闪光再滚，落地的火浪可以跳过。';
      }
      btn.before(encounter,relic);
      if (btn) btn.focus({ preventScroll: true });
    },

    // ============================================================ HUD
    updateWeaponStrip() {
      if (!this.refs || !this.refs.weaponStrip) return;
      const sel = this.game ? this.game.sel : 0;
      for (const b of this.refs.weaponStrip.children) b.classList.toggle('selected', Number(b.dataset.slot) === sel);
    },

    updateHud() {
      if (!this.refs || !this.game || !this.game.player) return;
      const g = this.game, p = g.player, r = this.refs;
      const hp = Math.max(0, Math.min(p.maxHp, p.hp));
      const pct = p.maxHp > 0 ? hp / p.maxHp : 0;
      const width = (pct * 100).toFixed(1) + '%';
      if (r.hpFill.style.width !== width) r.hpFill.style.width = width;
      const hpText = Math.ceil(hp) + ' / ' + Math.round(p.maxHp);
      if (r.hpText.textContent !== hpText) r.hpText.textContent = hpText;
      r.healthPanel.classList.toggle('low', pct > 0 && pct <= 0.3);
      if (r.staminaFill) r.staminaFill.style.width = ((p.stamina / p.maxStamina) * 100).toFixed(1) + '%';
      if (r.staminaText) r.staminaText.textContent = Math.ceil(p.stamina) + ' / ' + Math.round(p.maxStamina);

      const b = g.boss;
      let tag = '三阶段';
      $('supplies').textContent = (p.drink ? '饮用中…' : 'Q  余烬瓶 × '+p.flasks) + '　箭 × '+g.countItem('arrow');
      $('cue').textContent = b && ({telegraph:b.stateT<.25?'已锁定 · 向外滚':'蓄势 · '+(b.chargeCombo+1)+' 击',charge:'突袭',recover:'破绽 · 反击',roar:'转相',intro:'苏醒'})[b.state] || '留力闪避';
      if (b?.knight) $('cue').textContent = b.cue;
      if (b && !b.dead) tag = '第 ' + b.phase + ' / '+this.phases+' 相';
      else if (this.state === 'victoryWait') tag = '长夜已破';
      else if (this.state === 'over') tag = '试炼结束';
      if (r.enemyCount.textContent !== tag) r.enemyCount.textContent = tag;

      if (b && !b.dead) {
        if (r.bossBar.hidden) r.bossBar.hidden = false;
        const ratio = Math.max(0, b.hp / b.maxHp);
        r.bossFill.style.width = (ratio * 100).toFixed(1) + '%';
        r.bossPhase.textContent = b.knight ? (b.phase===1?'一相 · 缄默':'二相 · 熔钟') : BOSS_PHASES[b.phase-1];
        r.bossHpText.textContent = Math.max(0, Math.ceil(b.hp)) + ' / ' + b.maxHp;
      } else if (!r.bossBar.hidden) r.bossBar.hidden = true;

      this.updateWeaponStrip();
    },

    // ============================================================ 横幅 / 短消息
    showBanner(title, en, sub, type) {
      const r = this.refs; if (!r) return;
      r.wbKicker.textContent = type === 'boss' ? 'THE ECLIPSE EYE' : type === 'victory' ? 'DAYBREAK' : type === 'day' ? 'A NEW DAWN' : 'INKWILD';
      r.wbTitle.textContent = title || '';
      r.wbEn.textContent = en || '';
      r.wbSub.textContent = sub || '';
      r.banner.classList.remove('show', 'boss', 'victory');
      if (type === 'boss') r.banner.classList.add('boss');
      if (type === 'victory') r.banner.classList.add('victory');
      void r.banner.offsetWidth; // 重新触发 CSS 动画
      r.banner.classList.add('show');
    },

    say(text) {
      if (!this.refs || !text) return;
      const t = this.refs.toast;
      t.textContent = String(text);
      t.hidden = false;
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => { t.hidden = true; }, 1900);
    }
  };

  // 页面脚本位于 body 末尾，DOM 已经就绪。
  Battle.init();
})();
