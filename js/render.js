/* 墨野 INKWILD — 低分辨率像素渲染器：天空、地形、光照、天气与标题场景 */
(function () {
  'use strict';
  const IW = window.IW, PA = IW.PixelArt, T = IW.TILE, TILES = IW.TILES, ITEMS = IW.ITEMS, TS = IW.TS, W = IW.W, H = IW.H;
  const PAPER = PA.PAPER;
  const WLL = null;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const mix = PA.mixHex;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
      this.lightCanvas = document.createElement('canvas'); this.lctx = this.lightCanvas.getContext('2d');
      this._artSeed = null; this.art = null; this.clouds = null;
      this.resizeHandler = () => { if (this.game) this.resize(this.game); };
      window.addEventListener('resize', this.resizeHandler);
    }
    resize(game) {
      this.game = game;
      const cw = Math.max(320, window.innerWidth || 1280), ch = Math.max(240, window.innerHeight || 720);
      const pxScale = ch >= 1260 ? 4 : (ch >= 1020 ? 3 : 2);
      const lw = Math.ceil(cw / pxScale), lh = Math.ceil(ch / pxScale);
      this.canvas.width = lw; this.canvas.height = lh; this.canvas.style.width = cw + 'px'; this.canvas.style.height = ch + 'px';
      this.ctx.imageSmoothingEnabled = false;
      game.cssW = cw; game.cssH = ch; game.pxScale = pxScale; game.vw = lw; game.vh = lh;
      this.lightCanvas.width = lw; this.lightCanvas.height = lh; this.lctx.imageSmoothingEnabled = false;
      if (game.world && this._artSeed !== game.seed) { this._artSeed = game.seed; this.art = PA.buildWorldArt(game.seed); }
      if (game.player) game.updateCursorWorld();
    }
    ensureArt(seed) { if (this._artSeed !== seed) { this._artSeed = seed; this.art = PA.buildWorldArt(seed); } return this.art; }

    render(game, dt) {
      if (!game.world || !game.player) return;
      const ctx = this.ctx, lw = game.vw, lh = game.vh, art = this.ensureArt(game.seed);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = false;
      const env = game.dayInfo || game.getDayInfo(); const t = game.animTime;
      const viewL = game.cam.x - game.vw, viewT = game.cam.y - game.vh;
      let shX = 0, shY = 0;
      if (game.cameraShake > 0.05) { shX = Math.round((Math.random() * 2 - 1) * Math.min(7, game.cameraShake)); shY = Math.round((Math.random() * 2 - 1) * Math.min(5, game.cameraShake * 0.8)); }
      const camL = Math.round(viewL * 0.5) + shX, camT = Math.round(viewT * 0.5) + shY;
      const view = { camL, camT, lw, lh };
      this.drawSky(ctx, game, env, camL, camT, t);
      const tx0 = Math.max(0, Math.floor(camL / 16) - 1), tx1 = Math.min(W - 1, Math.floor((camL + lw) / 16) + 1);
      const ty0 = Math.max(0, Math.floor(camT / 16) - 1), ty1 = Math.min(H - 1, Math.floor((camT + lh) / 16) + 1);
      view.tx0 = tx0; view.tx1 = tx1; view.ty0 = ty0; view.ty1 = ty1;
      this.drawCanopies(ctx, game, art, view, t);
      this.drawProps(ctx, game, view, t);
      this.drawWalls(ctx, game, art, view);
      this.drawLiquids(ctx, game, view, t);
      const lights = [];
      this.drawTiles(ctx, game, art, view, t, lights);
      if (game.world.decor?.length && window.LevelKit) LevelKit.draw(ctx,game.world,camL,camT);
      this.drawDrops(ctx, game, view, t);
      this.drawEnemies(ctx, game, view, t);
      if (game.boss?.knight) IW.drawKnight(ctx, game.boss, game, camL, camT);
      else if (game.boss) PA.drawBoss(ctx, game.boss, game, camL, camT);
      PA.drawPlayer(ctx, game, camL, camT);
      this.drawProjectiles(ctx, game, view, t);
      this.drawParticles(ctx, game, view, t);
      this.drawLighting(ctx, game, env, lights, view, t);
      this.drawPost(ctx, game, env, view, t);
    }

    // ============================================================ 天空
    drawSky(ctx, game, env, camL, camT, t) {
      const lw = game.vw, lh = game.vh, night = env.nightAmt;
      // 色带天空（像素梯度）
      const bands = 18;
      for (let b = 0; b < bands; b++) {
        const y0 = Math.floor(b * lh / bands), y1 = Math.floor((b + 1) * lh / bands), k = b / (bands - 1);
        const dayCol = mix('#f6f3eb', '#dfdcd2', k * k);
        const nightCol = mix('#0a0a0c', '#1f1f22', k);
        PA.R(ctx, 0, y0, lw, y1 - y0, mix(dayCol, nightCol, night));
      }
      // 星星
      if (night > 0.05) {
        for (let i = 0; i < 90; i++) {
          const x = Math.floor(((PA.hash(i * 3 + 11) * lw * 1.4 - camL * 0.04) % (lw * 1.4) + lw * 1.4) % (lw * 1.4) - lw * 0.2);
          const y = Math.floor(PA.hash(i * 7 + 23) * lh * 0.68);
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.35 + PA.hash(i) * 1.1) + i));
          ctx.globalAlpha = night * tw * 0.9; const sz = PA.hash(i * 5 + 3) > 0.86 ? 2 : 1;
          PA.R(ctx, x, y, sz, sz, i % 4 === 0 ? PA.WHITE : '#b4b1a9');
        }
        ctx.globalAlpha = 1;
      }
      // 日 / 月
      if (!env.isNight) {
        const f = clamp(env.dayFrac, 0, 1), sx = Math.round(lw * (0.12 + 0.76 * f)), sy = Math.round(lh * 0.46 - Math.sin(Math.PI * f) * lh * 0.31);
        const sr = Math.max(9, Math.round(lh * 0.032));
        ctx.globalAlpha = clamp(1 - night * 1.15, 0, 1);
        if (ctx.globalAlpha > 0.02) {
          for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + t * 0.12, r0 = sr + 5 + (i % 2), r1 = sr + 5 + (i % 2 ? 10 : 7); PA.lineP(ctx, sx + Math.cos(a) * r0, sy + Math.sin(a) * r0, sx + Math.cos(a) * r1, sy + Math.sin(a) * r1, PA.G3, 1); }
          PA.circleP(ctx, sx, sy, sr + 2, PA.INK); PA.circleP(ctx, sx, sy, sr, PA.PAPER); PA.circleP(ctx, sx, sy, sr - 2, PA.WHITE);
          PA.R(ctx, sx - Math.round(sr * 0.35), sy - Math.round(sr * 0.35), 3, 2, PA.G1);
        }
        ctx.globalAlpha = 1;
      } else {
        const f = clamp(env.nightFrac, 0, 1), mx = Math.round(lw * (0.78 - 0.56 * f)), my = Math.round(lh * 0.43 - Math.sin(Math.PI * f) * lh * 0.28), mr = Math.max(13, Math.round(lh * 0.052));
        ctx.globalAlpha = clamp(night * 1.15, 0, 1);
        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2 + t * 0.06, rr = mr + 7 + (i % 3) * 3; ctx.globalAlpha = night * (0.25 + 0.3 * Math.sin(t * 0.8 + i)); PA.R(ctx, mx + Math.cos(a) * rr, my + Math.sin(a) * rr, 2, 2, PA.G3); }
        ctx.globalAlpha = 1;
        PA.circleP(ctx, mx, my, mr + 2, '#3a3a3d'); PA.circleP(ctx, mx, my, mr, PA.PAPER); PA.circleP(ctx, mx + 2, my - 1, mr - 3, PA.WHITE);
        PA.circleP(ctx, mx - Math.round(mr * 0.3), my + Math.round(mr * 0.15), Math.max(2, Math.round(mr * 0.22)), PA.G1); PA.circleP(ctx, mx + Math.round(mr * 0.25), my - Math.round(mr * 0.3), Math.max(1, Math.round(mr * 0.13)), PA.G2); PA.circleP(ctx, mx + Math.round(mr * 0.3), my + Math.round(mr * 0.35), Math.max(1, Math.round(mr * 0.1)), PA.G2);
      }
      // 云
      const clouds = this.cloudShapes();
      const cFill = mix('#faf8f2', '#262629', night), cLine = mix('#171716', '#8c8982', night);
      ctx.globalAlpha = 0.92 - night * 0.3;
      for (let i = 0; i < 6; i++) {
        const shape = clouds[i % 3], sc = i % 3 === 0 ? 1 : 1;
        const span = lw + 120, cx = Math.round(((i * 173 + 67 + t * (2.4 + i % 2 * 1.6) - camL * 0.06) % span + span) % span - 55);
        const cy = Math.round(lh * (0.12 + (i % 4) * 0.07) + Math.sin(t * 0.13 + i) * 2);
        for (const r of shape) PA.R(ctx, cx + r[0] - 1, cy + r[1] - 1, r[2] + 2, r[3] + 2, cLine);
        for (const r of shape) PA.R(ctx, cx + r[0], cy + r[1], r[2], r[3], cFill);
        PA.R(ctx, cx + shape[1][0] + 3, cy + shape[1][1] + shape[1][3] - 1, Math.max(4, shape[1][2] - 8), 1, mix('#d7d4cb', '#45454a', night));
      }
      ctx.globalAlpha = 1;
      // 远山三层
      const layers = [
        { base: 0.54, amp: 0.11, pf: 0.11, off: 1.6, freq: 0.9, step: 2, dy: '#e2dfd6', df: '#e2dfd6', dl: '#aaa79e', nl: '#3a3a3d', nf: '#1e1e21' },
        { base: 0.63, amp: 0.12, pf: 0.21, off: 4.4, freq: 1.35, step: 2, df: '#c2beb4', dl: '#827f77', nl: '#5a5853', nf: '#17171a' },
        { base: 0.73, amp: 0.1, pf: 0.36, off: 7.2, freq: 2.0, step: 2, df: '#716f68', dl: '#151514', nl: '#77746e', nf: '#0c0c0e', pines: true }
      ];
      for (let li = 0; li < layers.length; li++) {
        const L = layers[li], fill = mix(L.df, L.nf, night), line = mix(L.dl, L.nl, night);
        const shift = -camT * 0.04 * li + (li === 0 ? 0 : 0);
        let prev = null;
        for (let x = -2; x < lw + 2; x += 2) {
          const sx = (x + camL * L.pf) * 0.016 * L.freq + L.off;
          const ridge = 0.5 + 0.3 * Math.sin(sx) + 0.17 * Math.sin(sx * 2.13 + 0.9) + 0.08 * Math.sin(sx * 4.7 + 2.1);
          const top = Math.round(lh * L.base - ridge * lh * L.amp * 2 + shift);
          PA.R(ctx, x, top, 2, lh - top, fill);
          PA.R(ctx, x, top, 2, 1, line); if (Math.floor(x / 2) % 2 === 0) PA.R(ctx, x, top + 1, 1, 1, line);
          if (L.pines && Math.floor(x / 2) % 3 === 0) {
            const h = PA.hash(Math.floor((x + camL * L.pf) / 6)) > 0.52 ? 4 + Math.floor(PA.hash(Math.floor((x + camL * L.pf) / 6) + 3) * 5) : 0;
            if (h > 0) { PA.R(ctx, x, top - h, 2, h, fill); PA.R(ctx, x - 1, top - h + 2, 4, 2, fill); if (li === 2) PA.R(ctx, x, top - h, 1, 1, line); }
          }
        }
      }
      // 地平线薄雾
      const fogY = Math.floor(lh * 0.72);
      ctx.globalAlpha = 0.34; PA.R(ctx, 0, fogY, lw, 2, mix(PAPER, '#252527', night)); ctx.globalAlpha = 1;
    }
    cloudShapes() {
      return [
        [[8, 0, 16, 2], [4, 2, 28, 2], [0, 4, 42, 3], [12, 7, 24, 2]],
        [[10, 0, 14, 2], [5, 2, 28, 2], [0, 5, 48, 3], [8, 8, 34, 2]],
        [[10, 1, 14, 2], [2, 3, 28, 2], [0, 5, 36, 3], [14, 7, 16, 1]]
      ];
    }

    // ============================================================ 树冠 / 场景装饰
    drawCanopies(ctx, game, art, view, t) {
      const w = game.world, { camL, camT, lw, lh, tx0, tx1 } = view;
      const swayAmt = game.weather === 'rain' ? 1.9 : 1.15;
      for (let tx = tx0; tx <= tx1; tx++) {
        let top = -1;
        for (let ty = 0; ty < H; ty++) if (w.tiles[ty * W + tx] === T.TREE) { top = ty; break; }
        if (top < 0) continue;
        const sy = top * 16 - camT; if (sy < -70 || sy > lh + 30) continue;
        const biome = w.biomeAt(tx).id;
        const variant = Math.floor(PA.hash(tx * 13 + game.seed) * 3) % 3;
        const sway = Math.round(Math.sin(t * 1.25 + tx * 0.63) * swayAmt + Math.sin(t * 2.3 + tx * 1.7) * 0.45);
        const spr = art.canopies[biome][variant];
        ctx.drawImage(spr, Math.round(tx * 16 - camL + 8 - 32 + sway), Math.round(top * 16 - camT - 42));
      }
    }
    drawProps(ctx, game, view, t) {
      const { camL, camT, lw, lh } = view;
      for (const lm of game.world.landmarks) {
        if (lm.type !== 'camp') continue;
        const x = Math.round((lm.x - 3.4) * 16 - camL), base = Math.round(lm.y * 16 - camT);
        if (x < -60 || x > lw + 60 || base < -40 || base > lh + 60) continue;
        // 破旧的路牌 / 旗帜
        PA.R(ctx, x, base - 31, 2, 31, PA.INK); PA.R(ctx, x + 1, base - 30, 1, 28, PA.G4);
        PA.R(ctx, x - 2, base - 33, 6, 2, PA.INK); PA.R(ctx, x - 1, base - 32, 4, 1, PA.PAPER);
        const wave = Math.round(Math.sin(t * 2 + lm.x) * 1.1);
        PA.R(ctx, x + 2, base - 28, 13, 8, PA.INK); PA.R(ctx, x + 3, base - 27, 11, 6, PA.PAPER);
        PA.R(ctx, x + 3 + wave, base - 28, 11, 1, PA.INK); PA.R(ctx, x + 3 + wave, base - 22, 9, 1, PA.INK); PA.R(ctx, x + 13, base - 28 + (wave > 0 ? 0 : 1), 2, 8, PA.INK);
        PA.R(ctx, x + 5 + wave, base - 25, 5, 2, PA.INK); PA.R(ctx, x + 10 + wave, base - 25, 3, 1, PA.INK);
        // 脚边的小石头
        PA.R(ctx, x - 5, base - 2, 5, 2, PA.G3); PA.R(ctx, x - 4, base - 3, 3, 1, PA.G2);
      }
    }

    // ============================================================ 背景墙 / 液体 / 地块
    drawWalls(ctx, game, art, view) {
      const w = game.world, { camL, camT, tx0, tx1, ty0, ty1 } = view, seed = game.seed;
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const i = ty * W + tx, wall = w.walls[i]; if (!wall) continue;
        const spr = art.walls[wall]; if (!spr) continue;
        const v = PA.hash(tx * 17 + ty * 29 + seed) > 0.5 ? 1 : 0;
        ctx.drawImage(spr[v], tx * 16 - camL, ty * 16 - camT);
      }
    }
    drawLiquids(ctx, game, view, t) {
      const w = game.world, { camL, camT, tx0, tx1, ty0, ty1 } = view;
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const i = ty * W + tx; if (w.liquids[i] !== 1 || w.tiles[i] !== 0) continue;
        const px = tx * 16 - camL, py = ty * 16 - camT;
        PA.R(ctx, px, py, 16, 16, PA.INK);
        const above = ty > 0 ? w.liquids[i - W] : 0;
        if (above !== 1) {
          for (let k = 0; k < 16; k += 2) { const yy = py + 1 + Math.round(Math.sin(t * 2.6 + (tx * 16 + k) * 0.23) * 1); PA.R(ctx, px + k, yy, 2, 1, PA.PAPER); if ((k + tx) % 4 === 0) PA.R(ctx, px + k, yy + 2, 2, 1, PA.G3); }
          PA.R(ctx, px + ((tx * 7) % 12), py + 5, 3, 1, PA.G3);
        }
        const h = PA.hash(tx * 31 + ty * 17 + Math.floor(t * 0.8));
        if (h > 0.55) PA.R(ctx, px + 2 + Math.floor(h * 11), py + 8 + Math.floor(PA.hash(tx + ty * 3 + Math.floor(t * 0.6)) * 5), 1, 1, PA.G4);
        if (h > 0.8) PA.R(ctx, px + 9, py + 3 + Math.round(Math.sin(t * 1.9 + tx) * 1), 2, 1, PA.G3);
      }
    }
    static isNaturalSolid(id) { return id === T.DIRT || id === T.GRASS || id === T.STONE || id === T.SNOW || id === T.ICE || id === T.PLANK || id === T.BRICK || id === T.ORE_IRON || id === T.ORE_CRYSTAL; }
    drawTiles(ctx, game, art, view, t, lights) {
      const w = game.world, { camL, camT, tx0, tx1, ty0, ty1 } = view, seed = game.seed, tiles = w.tiles;
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const i = ty * W + tx, id = tiles[i]; if (!id) continue;
        const px = tx * 16 - camL, py = ty * 16 - camT, meta = TILES[id];
        // 光照源
        let lit = true; if (id === T.WAYSTONE) lit = game.isWaystoneLit(tx, ty);
        if (lit && meta.light > 0) {
          const isFurn = meta.furniture || id === T.TORCH;
          lights.push({ x: px + 8, y: py + (isFurn ? 2 : 8), r: meta.light * 16, strength: id === T.TORCH || id === T.CAMPFIRE ? 0.95 : 0.9, flicker: (id === T.TORCH || id === T.CAMPFIRE || id === T.FURNACE) ? 1 : 0, seed: tx * 3.7 + ty * 1.3 });
        }
        if (Renderer.isNaturalSolid(id)) {
          const v = Math.floor(PA.hash(tx * 31 + ty * 17 + seed) * 4) % 4;
          ctx.drawImage(art.tiles[id][v], px, py);
          const up = ty > 0 ? tiles[i - W] : T.STONE, dn = ty < H - 1 ? tiles[i + W] : T.STONE, lf = tx > 0 ? tiles[i - 1] : T.STONE, rt = tx < W - 1 ? tiles[i + 1] : T.STONE;
          if (!TILES[up].solid) { PA.R(ctx, px, py, 16, 1, PA.INK); if (id === T.GRASS) PA.R(ctx, px, py + 1, 16, 1, PA.G1); }
          if (!TILES[dn].solid) PA.R(ctx, px, py + 15, 16, 1, PA.INK);
          if (!TILES[lf].solid) PA.R(ctx, px, py, 1, 16, PA.INK);
          if (!TILES[rt].solid) PA.R(ctx, px + 15, py, 1, 16, PA.INK);
          // 水下的暗色覆盖
          if (w.liquids[i] === 1) { ctx.globalAlpha = 0.25; PA.R(ctx, px, py, 16, 16, PA.INK); ctx.globalAlpha = 1; }
          continue;
        }
        switch (id) {
          case T.TREE: PA.drawTreeTile(ctx, px, py, tx, ty, w.biomeAt(tx).id, t); if (ty < H - 1 && tiles[i + W] !== T.TREE) PA.drawTreeRoot(ctx, px, py); break;
          case T.TORCH: PA.drawTorch(ctx, px, py, tx, ty, t); break;
          case T.CAMPFIRE: PA.drawCampfire(ctx, px + 8, py + 16, t, tx, ty); break;
          case T.WORKBENCH: PA.drawWorkbench(ctx, px + 8, py + 16, t); break;
          case T.FURNACE: PA.drawFurnace(ctx, px + 8, py + 16, t, tx, ty); break;
          case T.ANVIL: PA.drawAnvil(ctx, px + 8, py + 16); break;
          case T.CHEST: PA.drawChest(ctx, px + 8, py + 16, t); break;
          case T.LANTERN: PA.drawLantern(ctx, px + 8, py + 16, t, tx, ty); break;
          case T.ALTAR: PA.drawAltar(ctx, px + 8, py + 16, t, game.flags.bossDefeated, !!game.boss); break;
          case T.WAYSTONE: PA.drawWaystone(ctx, px + 8, py + 16, t, game.isWaystoneLit(tx, ty), game.waystoneIndexAt(tx, ty) + 1); break;
          case T.PLATFORM: PA.drawPlatform(ctx, px, py); break;
          case T.TUFT: PA.drawTuft(ctx, px, py, t, tx); break;
          case T.FLOWER: PA.drawFlower(ctx, px, py, t, tx); break;
          case T.MUSHROOM: PA.drawMushroom(ctx, px, py, tx, ty); break;
          case T.BUSH: PA.drawBush(ctx, px, py, t, tx, ty); break;
        }
      }
    }

    // ============================================================ 掉落物 / 敌人 / 弹幕 / 粒子
    drawDrops(ctx, game, view, t) {
      const { camL, camT, lw, lh } = view;
      for (const d of game.drops) {
        const sx = Math.round(d.x * 0.5 - camL), sy = Math.round(d.y * 0.5 - camT + Math.sin(t * 3.4 + d.bob) * 1.5);
        if (sx < -20 || sx > lw + 20 || sy < -20 || sy > lh + 20) continue;
        ctx.globalAlpha = 0.25; PA.ellipseP(ctx, sx, sy + 8, 6, 2, PA.INK); ctx.globalAlpha = 1;
        IW.drawIcon(ctx, d.id, sx - 7, sy - 8, 14);
        if (d.count > 1) { PA.drawNum(ctx, String(d.count), sx + 8, sy + 8, { scale: 1, fill: PA.PAPER, outline: PA.INK, align: 'left' }); }
      }
    }
    drawEnemies(ctx, game, view, t) { for (const e of game.enemies) { if (e.dead) continue; PA.drawEnemy(ctx, e, game, view.camL, view.camT); } }
    drawProjectiles(ctx, game, view, t) { for (const pr of game.projectiles) PA.drawProjectile(ctx, pr, game, view.camL, view.camT); }
    partColor(kind) { return PA.PAL[kind] || kind || PA.G2; }
    drawParticles(ctx, game, view, t) {
      const { camL, camT } = view;
      for (const q of game.particles) {
        if (q.kind === 'firefly') continue;
        const sx = Math.round(q.x * 0.5 - camL), sy = Math.round(q.y * 0.5 - camT);
        const a = clamp(q.life / q.max, 0, 1); if (a <= 0) continue;
        const col = this.partColor(q.color);
        ctx.globalAlpha = Math.min(1, a * 1.9);
        if (q.kind === 'plus' || q.kind === 'spark') { const s = q.size > 1 ? 2 : 1; PA.R(ctx, sx - s, sy, s * 2 + 1, 1, col); PA.R(ctx, sx, sy - s, 1, s * 2 + 1, col); if (q.color === 'spark') { PA.R(ctx, sx, sy, 1, 1, PA.WHITE); } }
        else if (q.kind === 'smoke') { PA.R(ctx, sx - 1, sy - 1, 3 + q.size, 3 + q.size, PA.G4); PA.R(ctx, sx, sy, 2 + q.size, 2 + q.size, col); }
        else if (q.kind === 'leaf') { PA.R(ctx, sx, sy, 2, 2, col); PA.R(ctx, sx + 1, sy + 1, 1 + (Math.floor(t * 5 + q.x) & 1), 2, PA.PAPER); }
        else { const s = Math.max(1, q.size > 2 ? 2 : 1); PA.R(ctx, sx, sy, s + (q.size > 3 ? 1 : 0), s, col); }
        ctx.globalAlpha = 1;
      }
    }

    // ============================================================ 光照
    drawLighting(ctx, game, env, lights, view, t) {
      const { camL, camT, lw, lh } = view;
      const w = game.world, p = game.player, ctxX = clamp(Math.floor(game.cam.x / TS), 0, W - 1);
      const depth = game.cam.y / TS - w.sy[ctxX];
      const depthF = smooth(2.0, 9.0, depth);
      const dark = Math.max(env.nightAmt * 0.54, depthF * 0.92);
      if (dark < 0.012) return;
      const all = lights.slice();
      // 玩家自带微光
      all.push({ x: Math.round(p.x * 0.5 - camL), y: Math.round((p.y - 6) * 0.5 - camT), r: 86 + Math.sin(t * 2.1) * 2, strength: 0.97, flicker: 0 });
      for (const pr of game.projectiles) {
        if (pr.dead || pr.delay > 0 || !pr.light) continue;
        all.push({ x: pr.x * 0.5 - camL, y: pr.y * 0.5 - camT, r: pr.light * 16 + 4, strength: 0.92, flicker: 0 });
      }
      for (const e of game.enemies) {
        if (e.dead) continue;
        if (e.type === 'eye') all.push({ x: e.x * 0.5 - camL, y: e.y * 0.5 - camT, r: 28, strength: 0.8, flicker: 0 });
        else if (e.type === 'skeleton') all.push({ x: e.x * 0.5 - camL, y: e.y * 0.5 - camT, r: 18, strength: 0.5, flicker: 0 });
      }
      if (game.boss) all.push({ x: game.boss.x * 0.5 - camL, y: game.boss.y * 0.5 - camT, r: 112, strength: 0.96, flicker: 0 });
      const lctx = this.lctx;
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1; lctx.clearRect(0, 0, lw, lh);
      lctx.fillStyle = 'rgba(6,6,8,' + dark.toFixed(3) + ')'; lctx.fillRect(0, 0, lw, lh);
      lctx.globalCompositeOperation = 'destination-out';
      for (const L of all) {
        const r = Math.max(3, L.r * (1 + (L.flicker ? Math.sin(t * 11 + L.seed) * 0.045 + Math.sin(t * 19 + L.seed * 2) * 0.02 : 0)));
        if (L.x + r < 0 || L.x - r > lw || L.y + r < 0 || L.y - r > lh) continue;
        const gr = lctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, r);
        gr.addColorStop(0, 'rgba(0,0,0,' + L.strength + ')'); gr.addColorStop(0.46, 'rgba(0,0,0,' + (L.strength * 0.84).toFixed(3) + ')'); gr.addColorStop(0.78, 'rgba(0,0,0,' + (L.strength * 0.3).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = gr; lctx.fillRect(Math.floor(L.x - r), Math.floor(L.y - r), Math.ceil(r * 2), Math.ceil(r * 2));
      }
      lctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.lightCanvas, 0, 0);
    }

    // ============================================================ 后处理：飘字 / 预警 / 天气 / 光标
    drawPost(ctx, game, env, view, t) {
      const { camL, camT, lw, lh } = view, p = game.player, night = env.nightAmt;
      // 萤火虫（不受黑暗遮罩影响）
      for (const q of game.particles) {
        if (q.kind !== 'firefly') continue;
        const sx = Math.round(q.x * 0.5 - camL), sy = Math.round(q.y * 0.5 - camT); if (sx < -4 || sx > lw + 4 || sy < -4 || sy > lh + 4) continue;
        const a = Math.min(1, q.life / q.max * 2.5) * (0.5 + 0.5 * Math.sin(t * 4 + q.x * 0.1));
        ctx.globalAlpha = clamp(a, 0, 1); PA.R(ctx, sx - 1, sy, 3, 1, PA.PAPER); PA.R(ctx, sx, sy - 1, 1, 3, PA.PAPER); PA.R(ctx, sx, sy, 1, 1, PA.WHITE); ctx.globalAlpha = 1;
      }
      // Boss 冲锋预警虚线
      if (game.boss) {
        const b = game.boss, bx = b.x * 0.5 - camL, by = b.y * 0.5 - camT;
        if (b.state === 'telegraph') {
          let dx = p.x-b.x, dy = p.y-10-b.y;
          if (b.target) { dx = b.target.x-b.x; dy = b.target.y-b.y; }
          const d = Math.hypot(dx,dy) || 1; dx /= d; dy /= d;
          const len = b.target ? d*.5 : Math.min(b.chargeMax*.5,400);
          if (b.target && b.stateT < .25) { ctx.strokeStyle='#ff592c'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(bx+dx*len,by+dy*len); ctx.stroke(); }
          for (let s = 25; s < len; s += 9) {
            const x = Math.round(bx + dx * s), y = Math.round(by + dy * s);
            const blink = Math.floor(t * 10) % 2;
            PA.R(ctx, x - 2, y - 2, 5, 5, PA.PAPER); PA.R(ctx, x - 1, y - 1, blink ? 3 : 2, blink ? 3 : 2, PA.INK);
          }
          // 目标点准星
          const ex = Math.round(bx + dx * len), ey = Math.round(by + dy * len);
          PA.R(ctx, ex - 6, ey, 13, 1, PA.PAPER); PA.R(ctx, ex, ey - 6, 1, 13, PA.PAPER); PA.R(ctx, ex - 4, ey, 9, 1, PA.INK); PA.R(ctx, ex, ey - 4, 1, 9, PA.INK);
        } else if (b.state === 'charge') {
          // 强化的冲击线
          for (let i = 1; i <= 3; i++) { const x = Math.round(bx - b.chargeDirX * i * 11), y = Math.round(by - b.chargeDirY * i * 11); PA.R(ctx, x - 2, y - 2, 5, 5, i === 1 ? PA.PAPER : PA.G3); }
        }
      }
      // 落墨预警
      for (const pr of game.projectiles) {
        if (pr.kind !== 'rain' || pr.delay <= 0) continue;
        const x = Math.round(pr.x * 0.5 - camL), topY = Math.round(pr.y * 0.5 - camT), gy = Math.round(pr.warnY * 0.5 - camT);
        const blink = Math.floor(t * 14) % 2;
        for (let y = Math.max(0, topY); y < gy; y += 7) { PA.R(ctx, x - 1, y, 3, 3, PA.PAPER); PA.R(ctx, x, y, 1, 2, blink ? PA.G4 : PA.INK); }
        ctx.globalAlpha = blink ? 1 : 0.7;
        PA.R(ctx, x - 5, gy, 11, 1, PA.PAPER); PA.R(ctx, x - 4, gy + 1, 3, 1, PA.INK); PA.R(ctx, x + 2, gy + 1, 3, 1, PA.INK); PA.R(ctx, x - 1, gy + 1, 3, 1, PA.INK);
        PA.R(ctx, x - 3, gy - 3, 1, 3, PA.INK); PA.R(ctx, x + 3, gy - 3, 1, 3, PA.INK);
        ctx.globalAlpha = 1;
      }
      // 伤害数字 / 飘字
      for (const f of game.floatTexts) {
        const sx = Math.round(f.x * 0.5 - camL), sy = Math.round(f.y * 0.5 - camT), a = clamp(f.life / f.max * 2.0, 0, 1);
        ctx.globalAlpha = a;
        if (f.kind === 'enemy' || f.kind === 'crit' || f.kind === 'player' || f.kind === 'heal') {
          PA.drawNum(ctx, f.text, sx, sy, { scale: f.kind === 'crit' || f.kind === 'player' ? 2 : 1, fill: f.kind === 'heal' ? PA.PAPER : (f.kind === 'player' ? PA.WHITE : PA.PAPER), outline: PA.INK });
        } else {
          const big = !!f.big, size = big ? 17 : 9;
          ctx.font = '900 ' + size + 'px "Microsoft YaHei", "Noto Sans SC", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = PA.INK; ctx.strokeText(f.text, sx, sy); ctx.fillStyle = big ? PA.WHITE : PA.PAPER; ctx.fillText(f.text, sx, sy);
        }
        ctx.globalAlpha = 1;
      }
      // 天气
      const ctxWorldX = clamp(Math.floor(game.cam.x / TS), 0, W - 1), biome = game.world.biomeAt(ctxWorldX).id;
      const surfDepth = game.cam.y / TS - game.world.sy[ctxWorldX];
      if (surfDepth < 5.5) {
        if (biome === 'snow') {
          for (let i = 0; i < 44; i++) {
            const sp = 14 + PA.hash(i * 3 + 1) * 22;
            const x = ((PA.hash(i * 7 + 3) * lw + Math.sin(t * 0.8 + i) * 13 - t * 7) % lw + lw) % lw, y = ((PA.hash(i * 5 + 9) * lh + t * sp) % (lh + 12)) - 6;
            PA.R(ctx, Math.round(x) - 1, Math.round(y) - 1, 3, 3, night > 0.45 ? PA.G3 : PA.G4); PA.R(ctx, Math.round(x), Math.round(y), 2, 2, PA.PAPER);
          }
        } else if (game.weather === 'rain') {
          const col = mix(PA.G4, PA.G2, night);
          for (let i = 0; i < 58; i++) {
            const sp = 300 + PA.hash(i * 3 + 1) * 260, x = ((PA.hash(i * 7 + 3) * (lw + 20) - t * 34) % (lw + 20) + lw + 20) % (lw + 20) - 10, y = ((PA.hash(i * 5 + 9) * lh + t * sp) % (lh + 20)) - 10;
            PA.lineP(ctx, x, y, x - 1, y + 5 + (i % 3), col, 1);
          }
        }
      }
      // Boss 击杀后的破晓闪白
      if (game.flash > 0.02) { ctx.globalAlpha = clamp(game.flash, 0, 1) * 0.55; PA.R(ctx, 0, 0, lw, lh, PA.PAPER); ctx.globalAlpha = 1; }
      // 自定义像素准星
      if (game.cursor.inside && !(game.ui && game.ui.modal) && !p.dead) {
        const cx = Math.round(game.cursor.sx / game.pxScale), cy = Math.round(game.cursor.sy / game.pxScale);
        const sel = game.hotbar[game.sel], item = sel ? ITEMS[sel.id] : null;
        // 目标格括号
        if (item && (item.type === 'tool' || item.type === 'block' || item.type === 'place')) {
          const tx = game.cursor.tx, ty = game.cursor.ty;
          if (tx >= 0 && tx < W && ty >= 0 && ty < H) {
            const px = tx * 16 - camL, py = ty * 16 - camT;
            const reach = game.reachable(tx, ty);
            const drawBracket = (x, y, sxDir, syDir, color) => { PA.R(ctx, x, y, sxDir * 5, 1, color); PA.R(ctx, x, y, 1, syDir * 5, color); };
            for (const pass of [[PA.PAPER, 2, 1], [reach ? PA.INK : PA.G3, 1, 0]]) {
              const col = pass[0], o = pass[2];
              drawBracket(px + o, py + o, 1, 1, col); drawBracket(px + 15 - o, py + o, -1, 1, col); drawBracket(px + o, py + 15 - o, 1, -1, col); drawBracket(px + 15 - o, py + 15 - o, -1, -1, col);
            }
          }
        }
        // 准星（白边黑芯）
        PA.R(ctx, cx - 6, cy, 4, 1, PA.PAPER); PA.R(ctx, cx + 3, cy, 4, 1, PA.PAPER); PA.R(ctx, cx, cy - 6, 1, 4, PA.PAPER); PA.R(ctx, cx, cy + 3, 1, 4, PA.PAPER);
        PA.R(ctx, cx - 5, cy, 3, 1, PA.INK); PA.R(ctx, cx + 3, cy, 3, 1, PA.INK); PA.R(ctx, cx, cy - 5, 1, 3, PA.INK); PA.R(ctx, cx, cy + 3, 1, 3, PA.INK); PA.R(ctx, cx, cy, 1, 1, PA.INK);
        if (game.mining && game.mining.progress != null) { /* 进度条已在目标格上方显示 */ }
      }
      // 采集 / 挥砍进度条
      if (game.mining && game.mining.progress != null) {
        const tx = game.mining.tx, ty = game.mining.ty, px = tx * 16 - camL, py = ty * 16 - camT;
        const ratio = clamp(game.mining.progress / game.mining.need, 0, 1), w = 18, x0 = px - 1, y0 = py - 7;
        PA.R(ctx, x0 - 1, y0 - 1, w + 2, 5, PA.INK); PA.R(ctx, x0, y0, w, 3, PA.G4); PA.R(ctx, x0, y0, Math.max(1, Math.round(w * ratio)), 3, PA.PAPER);
      }
    }
  }

  // ============================================================ 标题画面像素场景
  class TitleArt {
    constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.w = 0; this.h = 0; this.resize(); }
    resize() {
      const r = this.canvas.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return;
      const sc = Math.max(2, Math.round(r.height / 400)), w = Math.ceil(r.width / sc), h = Math.ceil(r.height / sc);
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; this.ctx.imageSmoothingEnabled = false;
    }
    draw(t) { this.resize(); if (this.w < 10) return; this.ctx.imageSmoothingEnabled = false; PA.drawTitleScene(this.ctx, this.w, this.h, t); }
  }

  IW.Renderer = Renderer; IW.TitleArt = TitleArt;
})();
