/* 墨野 INKWILD — 怪物志：五种新怪物，生成、展示并在同一张像素擂台上实打实地试炼。 */
(() => {
  'use strict';
  const IW = window.IW, P = window.PixelKit, TS = IW.TS, $ = id => document.getElementById(id);

  const MONSTERS = window.INK_MONSTERS;
  const DEFS = IW.GAME_CONST.ENEMY_DEFS;
  for (const m of MONSTERS) {
    DEFS[m.kind] = { name:m.name, w:m.w, h:m.h, r:m.r, hp:m.hp, dmg:m.dmg, speed:m.speed, ai:m.ai, burns:false, xp:1, spriteKind:m.kind, label:m.label };
  }

  const WEAPONS = [
    {slot:0,id:'wood_sword',key:'1',name:'木剑',kind:'近战 · 宽弧挥斩'},
    {slot:1,id:'wood_bow',key:'2',name:'短弓',kind:'远程 · 消耗墨箭'},
    {slot:2,id:'moon_staff',key:'3',name:'月晶杖',kind:'法术 · 穿透法球'},
    {slot:3,id:'crystal_blade',key:'4',name:'月刃',kind:'重斩 · 33 精力'}
  ];
  const MOVES = [
    {cost:16, wind:.13, cooldown:.28, dmg:44, range:90},
    {cost:19, wind:.19, cooldown:.32, dmg:19},
    {cost:26, wind:.28, cooldown:.38, dmg:31},
    {cost:33, wind:.34, cooldown:.42, dmg:74, range:115, wave:false}
  ];

  class TrialDuel extends IW.Duel {
    target() {
      const p = this.player; let best = null, bestD = Infinity;
      for (const e of this.enemies) {
        if (!e || e.dead || e.spawnT > 0) continue;
        const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y) * .25;
        if (d < bestD) { bestD = d; best = e; }
      }
      return best;
    }
    queue(slot, lock) {
      if (!this.target() || this.player.dead) return;
      this.selectSlot(slot);
      this.player.buffer = {slot, lock, ttl:.14};
    }
    quickHeal() {
      const p = this.player;
      if (!this.target() || p.dead || p.pending || p.drink || p.attackCd || p.dashTime || p.hurtTime || !p.flasks || p.hp === p.maxHp) return;
      p.drink = .72; p.buffer = null;
    }
    updateActions(dt) {
      const p = this.player; if (p.dead) return;
      if (p.drink) {
        p.drink = Math.max(0, p.drink - dt);
        if (!p.drink) { p.flasks--; this.healPlayer(48); p.attackCd = .18; }
      }
      const a = p.pending;
      if (a && (a.time -= dt) <= 0) {
        p.pending = null;
        this.executeAttack(a.item, {...a.aim, ox:p.x, oy:p.y - 4});
      }
      const q = p.buffer;
      if (!q) return;
      if ((q.ttl -= dt) <= 0) { p.buffer = null; return; }
      if (p.pending || p.attackCd || p.hurtTime || p.drink || p.dashTime) return;
      p.buffer = null;
      const target = this.target(); if (!target) return;
      const m = MOVES[q.slot], src = IW.ITEMS[this.hotbar[q.slot].id];
      if (p.stamina < m.cost) return this.ui.toast('精力不足');
      if (src.weapon.mode === 'bow' && !this.countItem('arrow')) return this.ui.toast('箭已用尽');
      const aim = this.getAim();
      if (q.lock) {
        aim.angle = Math.atan2(target.y - aim.oy, target.x - aim.ox);
        aim.dx = Math.cos(aim.angle); aim.dy = Math.sin(aim.angle);
      }
      p.facing = aim.dx >= 0 ? 1 : -1;
      p.stamina -= m.cost; p.staminaRegenDelay = m.wind + .42;
      p.pending = {time:m.wind, aim, item:{...src, weapon:{...src.weapon, ...m}}};
      p.attackCd = m.wind + m.cooldown;
    }
  }

  const spriteCache = new Map();
  function sprite(kind, flash) {
    const key = kind + (flash ? ':flash' : ':normal');
    if (spriteCache.has(key)) return spriteCache.get(key);
    const meta = MONSTERS.find(m => m.kind === kind);
    const doc = P.generate({kind, seed:meta.seed, width:32, height:32});
    const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32;
    const c = canvas.getContext('2d');
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const ch = doc.rows[y][x]; if (ch === '.') continue;
      c.fillStyle = flash ? '#fff4d9' : doc.palette[ch];
      c.fillRect(x, y, 1, 1);
    }
    spriteCache.set(key, canvas);
    return canvas;
  }
  function paintSprite(canvas, doc, bg) {
    canvas.width = 32; canvas.height = 32;
    const c = canvas.getContext('2d');
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, 32, 32); }
    for (let y = 0; y < doc.rows.length; y++) for (let x = 0; x < doc.rows[y].length; x++) {
      const ch = doc.rows[y][x]; if (ch === '.') continue;
      c.fillStyle = doc.palette[ch]; c.fillRect(x, y, 1, 1);
    }
  }

  // The renderer calls PixelArt.drawEnemy for every enemy. Existing monsters keep their art;
  // the five bestiary creatures use the same ink-sprite/1 pixels as the pixel workshop.
  const oldDrawEnemy = IW.PixelArt.drawEnemy;
  IW.PixelArt.drawEnemy = function (ctx, e, game, camL, camT) {
    const kind = e.def && e.def.spriteKind;
    if (!kind) { oldDrawEnemy(ctx, e, game, camL, camT); return; }
    const sx = Math.round(e.x * .5 - camL), foot = Math.round((e.y + e.h / 2) * .5 - camT);
    const face = e.def.ai === 'walker' && e.dir ? e.dir : (Math.sign(game.player.x - e.x) || 1);
    const img = sprite(kind, e.hurtFlash > 0);
    const fly = e.def.ai === 'fly' || e.def.ai === 'ranged';
    let alpha = 1;
    if (e.spawnT > 0) alpha = Math.max(.12, Math.min(1, (0.55 - e.spawnT) / .38 + .35));
    // grounded shadow, kept wide for the hound and narrow for hanging wisps
    ctx.save();
    ctx.globalAlpha = alpha * .34; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(sx, foot - 1, kind === 'thornhound' ? 15 : kind === 'bellgolem' ? 15 : 10, fly ? 2 : 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = alpha;
    const bob = fly ? Math.round(Math.sin(e.anim * 5 + e.phase) * 1.8) : 0;
    let sy = 1, sxx = 1;
    if (kind === 'gloamling' && !e.onGround && e.spawnT <= 0) {
      const stretch = Math.min(.16, Math.abs(e.vy) / 4300); sy = 1 + stretch; sxx = 1 - stretch * .58;
    } else if (kind === 'bellgolem') {
      const step = Math.abs(e.vx) > 8 ? Math.round(Math.sin(e.anim * 5)) : 0; if (step) sy = 1.015;
    }
    ctx.translate(sx, foot - 16 + bob);
    ctx.scale(face * sxx, sy);
    ctx.drawImage(img, -16, 1);
    ctx.restore();
    // a little lantern-glow glyph beside the emberwisp, purely cosmetic
    if (kind === 'emberwisp' && alpha > .8) {
      ctx.save(); ctx.globalAlpha = .6 + .25 * Math.sin(e.anim * 9 + e.phase); ctx.fillStyle = '#ffd16d';
      ctx.fillRect(sx + Math.round(Math.cos(e.anim * 2.4) * 15) - 1, foot - 30 + Math.round(Math.sin(e.anim * 3.1) * 3), 2, 2); ctx.restore();
    }
  };

  const trial = {
    state: 'boot', overlayOpen: true, elapsed: 0, timer: 0, toastTimer: 0,
    selected: 'gloamling', gauntlet: false, rounds: [], round: 0,
    last: {kind:'gloamling', gauntlet:false}, defs: MONSTERS,

    init() {
      this.canvas = $('game'); this.renderer = new IW.Renderer(this.canvas);
      this.ui = {
        modal:null, toast: text => trial.say(text), banner: (title,en,sub,type) => trial.showBanner(title,en,sub,type),
        refreshHotbar: () => trial.updateWeaponStrip(), refreshInventory() {}, refreshChest() {}, updateFast() {},
        handleModalKey() { return false; }, openInventory() {}, openChest() {}, openMap() {}, openPause() {}, confirm() {},
        flashSaved() {}, showLore() {}, showDeath() {}, showEnding() {}
      };
      this.game = new TrialDuel(this.canvas, this.renderer, this.ui, this);
      this.renderer.game = this.game;
      this.map = IW.Forge.exportObject(LevelKit.arena(LevelKit.generate({style:'arena', seed:'bestiary-field'})));
      this.buildWeaponStrip();
      $('overlay').addEventListener('click', e => {
        const btn = e.target.closest('[data-action]'); if (!btn) return;
        const action = btn.dataset.action;
        if (action === 'start-selected') this.begin(this.selected, false);
        else if (action === 'start-all') this.begin(null, true);
        else if (action === 'retry') this.begin(this.last.kind, this.last.gauntlet);
        else if (action === 'back') this.prepare();
      });
      $('weapon-strip').addEventListener('click', e => {
        const btn = e.target.closest('.weapon'); if (!btn || this.state !== 'running') return;
        this.game.selectSlot(Number(btn.dataset.slot));
      });
      window.addEventListener('keydown', e => {
        if (!this.overlayOpen || (e.code !== 'Enter' && e.code !== 'KeyR')) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        if (this.state === 'ready' || this.state === 'over') this.begin(this.last.kind, this.last.gauntlet);
      });
      window.INK_BESTIARY = this;
      this.prepare();
    },

    buildWeaponStrip() {
      const strip = $('weapon-strip'); strip.replaceChildren();
      for (const w of WEAPONS) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'weapon'; b.dataset.slot = String(w.slot);
        b.setAttribute('aria-label', w.key + ' ' + w.name + ' ' + w.kind);
        const key = document.createElement('span'); key.className = 'w-key'; key.textContent = w.key;
        const img = document.createElement('img'); img.alt = ''; img.draggable = false; img.src = IW.iconURL(w.id, 64);
        const copy = document.createElement('span'); copy.className = 'w-name'; copy.textContent = w.name;
        const small = document.createElement('span'); small.className = 'w-kind'; small.textContent = w.kind; copy.appendChild(small);
        b.append(key, img, copy); strip.appendChild(b);
      }
    },

    configure(g) {
      g.time = 294; g.weather = 'clear'; g.autoSaveTimer = 1e9; g.dayInfo = g.getDayInfo();
      g.save = () => false; g.syncQuests = () => {}; g.tryInteract = () => {};
      g.updateSpawning = dt => this.tick(dt);
      const m = this.map, w = g.world, {x, y} = m.spawn;
      w.tiles.set(m.tiles); w.walls.set(m.walls); w.liquids.set(m.liquids); w.sy.set(IW.Forge.computeSy(m));
      w.decor = structuredClone(m.decor || []); w.landmarks = []; w.campY = y; w.spawn = {x:(x + .5) * TS, y:y * TS};
      this.arena = {centerX:w.spawn.x, groundY:y * TS, left:(x - 16) * TS, right:(x + 17) * TS};
      w.reveal(x, y, 56);
      const hb = new Array(10).fill(null);
      for (const ww of WEAPONS) hb[ww.slot] = {id:ww.id, count:1};
      g.hotbar = hb; g.bag = IW.emptyBag(); g.bag[0] = {id:'arrow', count:12}; g.sel = 0;
      g.enemies = []; g.projectiles = []; g.drops = []; g.particles = []; g.floatTexts = [];
      g.mining = null; g.boss = null; g.flags.bossDefeated = false; g.flags.bossSpawned = false;
      g.stats.kills = 0; g.questsDone = []; g.stats.playTime = 0;
      const p = g.player;
      p.maxHp = 180; p.hp = 180; p.breath = 10; p.dead = false; p.flasks = 3; p.recovery = 0;
      p.x = w.spawn.x; p.y = w.spawn.y - p.h / 2 - 2; p.vx = 0; p.vy = 0; p.facing = 1;
      p.invuln = .6; p.stamina = p.maxStamina; p.staminaRegenDelay = 0;
      p.pending = null; p.buffer = null; p.drink = 0; p.attackAnim = null;
      g.cam.x = p.x; g.cam.y = p.y - 20; g.snapCamera();
      this.round = 0; this.rounds = []; this.elapsed = 0; this.timer = 0;
      g._lastMood = 'boss';
    },

    prepare() {
      const g = this.game;
      clearTimeout(this.toastTimer); $('toast').hidden = true; $('wave-banner').classList.remove('show', 'boss', 'victory');
      g.newGame(20261231, 'bestiary-field');
      this.configure(g);
      this.state = 'ready'; this.overlayOpen = true; this.elapsed = 0; this.timer = 0;
      g.paused = true; g.acc = 0; g.lastTs = performance.now();
      $('hud').hidden = true; $('overlay').hidden = false;
      this.showStart(); this.updateHud();
      if (!g.active) g.start();
    },

    showStart() {
      const c = $('overlay-content'); c.className = 'panel start-panel bestiary';
      c.innerHTML =
        '<div class="kicker">INKWILD / BESTIARY · FIELD TRIAL</div>' +
        '<h1>怪物志</h1>' +
        '<div class="result-en">FIVE SHADOWS OF THE INKWILD</div>' +
        '<p class="lead">墨野的夜里，又多了五种脚步声。选一只，或者把整本怪物志打一遍。</p>' +
        '<div id="monster-cards" class="monster-cards" role="group" aria-label="选择怪物"></div>' +
        '<div class="start-actions">' +
          '<button class="primary" type="button" data-action="start-selected">试炼所选怪物 <span>→</span></button>' +
          '<button class="primary" type="button" data-action="start-all">全志连战 <span>↻</span></button>' +
          '<a class="forge-entry" href="pixels.html">像素工坊 <span>↗</span></a>' +
          '<a class="forge-entry" href="index.html">暮钟试炼 <span>↗</span></a>' +
        '</div>' +
        '<p class="note">A/D 移动 · 空格跳跃 · Shift 翻滚 · J 轻斩 / K 重斩自动瞄准最近的怪物 · Q 余烬瓶 ×3</p>';
      const cards = $('monster-cards');
      for (const m of MONSTERS) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'monster-card'; b.dataset.monster = m.kind;
        b.setAttribute('aria-pressed', m.kind === this.selected); b.setAttribute('aria-label', m.name + '，' + m.label);
        const cv = document.createElement('canvas'); cv.width = 32; cv.height = 32; cv.setAttribute('aria-hidden', 'true');
        paintSprite(cv, P.generate({kind:m.kind, seed:m.seed}));
        const name = document.createElement('span'); name.className = 'mc-name'; name.textContent = m.name;
        const en = document.createElement('span'); en.className = 'mc-en'; en.textContent = m.en + ' · ' + m.label;
        const blurb = document.createElement('span'); blurb.className = 'mc-blurb'; blurb.textContent = m.blurb;
        const stat = document.createElement('span'); stat.className = 'mc-stat'; stat.innerHTML = 'HP <b>' + m.hp + '</b> · ×' + m.count + ' · 伤害 ' + m.dmg;
        b.append(cv, name, en, blurb, stat);
        b.addEventListener('click', () => this.selectMonster(m.kind));
        cards.appendChild(b);
      }
    },

    selectMonster(kind) {
      if (!MONSTERS.some(m => m.kind === kind)) return;
      this.selected = kind; this.last = {kind, gauntlet:false};
      for (const b of $('monster-cards').children) b.setAttribute('aria-pressed', b.dataset.monster === kind);
      IW.audio.sfx('select');
    },

    begin(kind, gauntlet) {
      if (this.state !== 'ready' && this.state !== 'over') return;
      if (this.state === 'over') this.prepare();
      const g = this.game;
      this.gauntlet = !!gauntlet; this.rounds = gauntlet ? MONSTERS.map(m => m.kind) : [kind || this.selected];
      this.last = {kind:this.selected, gauntlet:this.gauntlet}; this.round = 0; this.elapsed = 0;
      IW.audio.ensure(); IW.audio.setEnabled(true); IW.audio.sfx('click'); IW.audio.setMood('boss');
      this.overlayOpen = false; $('overlay').hidden = true; $('hud').hidden = false;
      this.state = 'running'; g.paused = false; g.acc = 0; g.lastTs = performance.now();
      g.keys.clear(); g.releaseInputs(); g.player.invuln = .8;
      this.spawnRound(); this.updateHud();
    },

    spawnRound() {
      const g = this.game, kind = this.rounds[this.round], m = MONSTERS.find(v => v.kind === kind);
      g.enemies = []; g.projectiles = [];
      for (let i = 0; i < m.count; i++) {
        const sign = i % 2 === 0 ? 1 : -1, dist = 250 + Math.floor(i / 2) * 105;
        const x = Math.max(this.arena.left + 36, Math.min(this.arena.right - 36, this.arena.centerX + sign * dist));
        const e = g.spawnEnemy(kind, x, this.arena.groundY - m.h / 2 - 2);
        if (e) { e.spawnT = .55; e.dir = sign > 0 ? -1 : 1; e.vx = 0; }
      }
      g.player.invuln = Math.max(g.player.invuln || 0, .55);
      this.timer = 0;
      this.showBanner(m.name, m.en, m.label + ' · 第 ' + (this.round + 1) + ' / ' + this.rounds.length + ' 阵', 'boss');
    },

    tick(dt) {
      const g = this.game; g.time = 294;
      if (this.state === 'running') {
        this.elapsed += dt;
        if (g.player.dead) { this.state = 'dying'; this.timer = 1.05; IW.audio.setMood('night'); return; }
        if (!g.enemies.some(e => !e.dead)) { this.state = 'victoryWait'; this.timer = 1.05; return; }
      } else if (this.state === 'dying') {
        this.timer -= dt;
        if (this.timer <= 0) { this.finish('defeat'); return; }
      } else if (this.state === 'victoryWait') {
        this.timer -= dt;
        if (this.timer <= 0) {
          if (this.round + 1 < this.rounds.length) { this.round++; this.spawnRound(); this.state = 'running'; }
          else { this.finish('victory'); return; }
        }
      }
      this.updateHud();
    },

    finish(kind) {
      if (this.state === 'over') return;
      this.state = 'over'; const g = this.game;
      g.paused = true; g.releaseInputs(); g.keys.clear();
      this.showResult(kind); this.updateHud();
    },

    showResult(kind) {
      const g = this.game, p = g.player, victory = kind === 'victory', m = MONSTERS.find(v => v.kind === this.rounds[this.round]);
      const c = $('overlay-content'); c.className = 'panel result' + (victory ? '' : ' defeat');
      const secs = Math.max(0, Math.floor(this.elapsed));
      const time = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
      if (victory) {
        const title = this.gauntlet ? '群影退散' : m.name + ' · 已讨伐';
        c.innerHTML =
          '<div class="kicker">BESTIARY · ALL ENTRIES TESTED</div>' +
          '<h1>' + title + '</h1>' +
          '<div class="result-en">THE WILDS REMEMBER</div>' +
          '<p class="lead">五道影子都已在擂台留下爪印。<br>它们的心跳、距离与破绽，现在有了名字。</p>' +
          '<div class="result-stats">' +
            '<div><b>' + time + '</b><span>用时</span></div>' +
            '<div><b>' + Math.max(1, Math.ceil(p.hp)) + ' / ' + Math.round(p.maxHp) + '</b><span>剩余生命</span></div>' +
            '<div><b>' + this.rounds.length + ' 阵</b><span>通过试炼</span></div>' +
          '</div>' +
          '<div class="start-actions" style="justify-content:center">' +
            '<button class="primary" type="button" data-action="retry">再打一次 <span>↻</span></button>' +
            '<button class="forge-entry" type="button" data-action="back">回到怪物志</button>' +
          '</div>' +
          '<p class="note">按 Enter / R 再来一次 · 可在像素工坊继续编辑这些怪物</p>';
      } else {
        c.innerHTML =
          '<div class="kicker">BESTIARY · DEFEAT</div>' +
          '<h1>身殒</h1>' +
          '<div class="result-en">THE WILD CLAIMS ANOTHER</div>' +
          '<p class="lead">你倒在第 ' + (this.round + 1) + ' / ' + this.rounds.length + ' 阵「' + m.name + '」面前。<br>看清它的节奏，再试一次。</p>' +
          '<div class="result-stats">' +
            '<div><b>' + time + '</b><span>坚持时间</span></div>' +
            '<div><b>' + Math.round(this.round) + ' / ' + this.rounds.length + '</b><span>到达阵数（已完成）</span></div>' +
            '<div><b>' + Math.max(0, g.enemies.filter(e => !e.dead).length) + '</b><span>场上残余</span></div>' +
          '</div>' +
          '<div class="start-actions" style="justify-content:center">' +
            '<button class="primary" type="button" data-action="retry">再试一次 <span>↻</span></button>' +
            '<button class="forge-entry" type="button" data-action="back">回到怪物志</button>' +
          '</div>' +
          '<p class="note">按 Enter / R 再来一次 · 青蕨戒在暮钟试炼中，这里默认带 3 瓶余烬</p>';
      }
      this.overlayOpen = true; $('overlay').hidden = false;
      const retry = c.querySelector('[data-action="retry"]'); if (retry) retry.focus({preventScroll:true});
    },

    updateWeaponStrip() {
      const strip = $('weapon-strip'); if (!strip || !this.game) return;
      const sel = this.game.sel;
      for (const b of strip.children) b.classList.toggle('selected', Number(b.dataset.slot) === sel);
    },

    updateHud() {
      const g = this.game; if (!g || !g.player) return;
      const p = g.player;
      const ratio = p.maxHp > 0 ? Math.max(0, Math.min(1, p.hp / p.maxHp)) : 0;
      const w = (ratio * 100).toFixed(1) + '%'; if ($('hp-fill').style.width !== w) $('hp-fill').style.width = w;
      $('hp-text').textContent = Math.ceil(Math.max(0, p.hp)) + ' / ' + Math.round(p.maxHp);
      $('stamina-fill').style.width = ((p.stamina / p.maxStamina) * 100).toFixed(1) + '%';
      $('stamina-text').textContent = Math.ceil(p.stamina) + ' / ' + Math.round(p.maxStamina);
      $('supplies').textContent = (p.drink ? '饮用中…' : 'Q 余烬瓶 × ' + (p.flasks || 0)) + '　墨箭 × ' + g.countItem('arrow');
      document.querySelector('.health-panel').classList.toggle('low', ratio > 0 && ratio <= .3);
      if (this.state !== 'ready' && this.rounds.length) {
        const m = MONSTERS.find(v => v.kind === this.rounds[this.round]);
        const live = g.enemies.filter(e => !e.dead).length;
        $('wave-label').textContent = '怪物志 · ' + (this.gauntlet ? '全志连战 ' : '') + m.name;
        $('enemy-count').textContent = '第 ' + (this.round + 1) + ' / ' + this.rounds.length + ' 阵 · 余 ' + live;
      } else { $('wave-label').textContent = '怪物试炼'; $('enemy-count').textContent = '五影待战'; }
      this.updateWeaponStrip();
    },

    showBanner(title, en, sub, type) {
      const r = {banner:$('wave-banner'), kicker:$('wb-kicker'), title:$('wb-title'), en:$('wb-en'), sub:$('wb-sub')};
      r.kicker.textContent = 'BESTIARY · FIELD TRIAL'; r.title.textContent = title || ''; r.en.textContent = en || ''; r.sub.textContent = sub || '';
      r.banner.classList.remove('show', 'boss', 'victory'); if (type === 'boss') r.banner.classList.add('boss');
      void r.banner.offsetWidth; r.banner.classList.add('show');
    },

    say(text) {
      if (!text) return; const t = $('toast'); t.textContent = String(text); t.hidden = false;
      clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => { t.hidden = true; }, 1900);
    }
  };

  trial.init();
})();
