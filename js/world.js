/* 墨野 INKWILD — 程序化世界生成、噪声与存储 */
(function () {
  'use strict';
  const IW = window.IW;
  const W = IW.W, H = IW.H, TS = IW.TS, TILE = IW.TILE, TILES = IW.TILES, F = IW.WORLD_FEATURES;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function hash1(ix, seed) { return hash2(ix, 0x51ed, seed); }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function vnoise1(x, seed) {
    const x0 = Math.floor(x), f = smooth(x - x0);
    return lerp(hash1(x0, seed), hash1(x0 + 1, seed), f);
  }
  function fbm1(x, seed, oct) {
    let a = 0.5, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < (oct || 3); i++) { sum += a * (vnoise1(x * f, seed + i * 373) * 2 - 1); norm += a; a *= 0.5; f *= 2; }
    return sum / norm;
  }
  function vnoise2(x, y, seed) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
    const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  }
  function fbm2(x, y, seed, oct) {
    let a = 0.5, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < (oct || 4); i++) { sum += a * (vnoise2(x * f, y * f, seed + i * 571) * 2 - 1); norm += a; a *= 0.5; f *= 2; }
    return sum / norm;
  }
  function smoothstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function rle(arr) {
    const out = []; let i = 0, n = arr.length;
    while (i < n) {
      const v = arr[i]; let j = i + 1;
      while (j < n && arr[j] === v) j++;
      out.push(v, j - i); i = j;
    }
    return out;
  }
  function unrle(data, Type, len) {
    const arr = new Type(len); let p = 0, k = 0;
    for (let i = 0; i + 1 < data.length; i += 2) {
      const v = data[i], c = data[i + 1];
      for (let j = 0; j < c && p < len; j++) arr[p++] = v;
      k++;
    }
    return arr;
  }
  function fnv(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  class RNG {
    constructor(seed) { this.f = mulberry32(seed >>> 0); }
    next() { return this.f(); }
    range(a, b) { return a + (b - a) * this.f(); }
    int(n) { return Math.floor(this.f() * n); }
    between(a, b) { return a + Math.floor(this.f() * (b - a + 1)); }
    chance(p) { return this.f() < p; }
    pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  }

  class World {
    constructor(seed) {
      this.seed = (seed >>> 0) || 0x1a2b3c4d;
      this.tiles = new Uint8Array(W * H);
      this.walls = new Uint8Array(W * H);
      this.liquids = new Uint8Array(W * H);
      this.explored = new Uint8Array(W * H);
      this.sy = new Int16Array(W);
      this.lakeTop = new Int16Array(W).fill(-1);
      this.genChests = {};
      this.waystonePos = [];
      this.landmarks = [];
      this.generate();
    }
    idx(x, y) { return y * W + x; }
    inb(x, y) { return x >= 0 && x < W && y >= 0 && y < H; }
    get(x, y) { return this.inb(x, y) ? this.tiles[y * W + x] : TILE.STONE; }
    set(x, y, id, opts) {
      if (!this.inb(x, y)) return;
      this.tiles[y * W + x] = id;
      if (opts && opts.wall != null) this.walls[y * W + x] = opts.wall;
      if (opts && opts.liquid != null) this.liquids[y * W + x] = opts.liquid;
    }
    biomeAt(x) {
      for (const b of IW.BIOMES) if (x >= b.from && x < b.to) return b;
      return IW.BIOMES[IW.BIOMES.length - 1];
    }
    biomeIndexAt(x) { return x < 184 ? 0 : (x < 318 ? 1 : 2); }
    topSolidY(x, fromY) {
      if (x < 0 || x >= W) return H;
      for (let y = Math.max(0, fromY || 0); y < H; y++) {
        const id = this.tiles[y * W + x];
        if (TILES[id] && TILES[id].solid) return y;
        if (id === TILE.PLATFORM) return y;
      }
      return H - 1;
    }
    topAnyY(x) {
      if (x < 0 || x >= W) return H;
      for (let y = 0; y < H; y++) if (this.tiles[y * W + x] !== 0) return y;
      return H - 1;
    }
    reveal(cx, cy, r) {
      const r2 = r * r;
      for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++) {
        for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) {
          const dx = x - cx, dy = y - cy;
          if (dx * dx + dy * dy <= r2) this.explored[y * W + x] = 1;
        }
      }
    }

    generate() {
      const seed = this.seed, rand = mulberry32(seed ^ 0x9e3779b9);
      const tiles = this.tiles, walls = this.walls, liquids = this.liquids;
      tiles.fill(0); walls.fill(0); liquids.fill(0); this.explored.fill(0); this.lakeTop.fill(-1);
      this.genChests = {}; this.landmarks = [];
      const h = new Int16Array(W);
      const campX = F.campX;

      // 1) 连续起伏的地表：森林 -> 墨沼 -> 霜脊
      for (let x = 0; x < W; x++) {
        let v = 46 + fbm1(x * 0.013 + 13.7, seed, 4) * 8.5 + fbm1(x * 0.047 + 81.3, seed ^ 0x51ed, 3) * 2.2;
        const swamp = smoothstep(172, 210, x) * (1 - smoothstep(296, 324, x));
        v = lerp(v, 49, swamp * 0.58) - swamp * 4.2;
        const snow = smoothstep(304, 336, x);
        v = lerp(v, 45, snow * 0.2) - snow * (2.2 + smoothstep(350, 398, x) * 9.5 + fbm1(x * 0.032 + 21.5, seed ^ 0xa11ce, 3) * 4.0);
        h[x] = Math.max(23, Math.min(64, Math.round(v)));
      }
      const flatten = (cx, half, edge) => {
        const val = h[cx];
        for (let dx = -half - edge; dx <= half + edge; dx++) {
          const x = cx + dx; if (x < 0 || x >= W) continue;
          if (dx >= -half && dx <= half) h[x] = val;
          else { const t = (Math.abs(dx) - half) / edge; h[x] = Math.round(lerp(val, h[x], t)); }
        }
      };
      flatten(campX, 13, 7);
      flatten(52, 5, 5);
      flatten(392, 5, 6);

      // 2) 墨沼湖泊
      const lakeNoise = new Float32Array(W);
      for (let x = 190; x < 315; x++) {
        lakeNoise[x] = fbm1(x * 0.036 + 9.1, seed ^ 0x1b873593, 3) + 0.32 * fbm1(x * 0.125 + 2.3, seed ^ 0xcc9e2d51, 2) + 0.06;
      }
      let lx = 196;
      while (lx < 306) {
        if (lakeNoise[lx] > 0.235) {
          let rx = lx; while (rx < 306 && lakeNoise[rx] > 0.235) rx++;
          const len = rx - lx;
          if (len >= 7 && lx > 198 && rx < 303) {
            const waterTop = Math.max(h[lx - 1], h[rx]) + 2;
            for (let x = lx; x < rx; x++) {
              const t = (x - lx + 0.5) / len;
              const d = 1 + Math.round(4.2 * Math.pow(Math.sin(Math.PI * t), 0.65) + 0.6 * fbm1(x * 0.5, seed ^ 0x77 + 5, 2));
              const dep = Math.max(1, Math.min(5, d));
              h[x] = waterTop + dep; this.lakeTop[x] = waterTop;
            }
          }
          lx = rx;
        } else lx++;
      }
      for (let x = 0; x < W; x++) this.sy[x] = h[x];

      // 3) 填充地块与背景墙
      for (let x = 0; x < W; x++) {
        const top = h[x], biome = this.biomeAt(x).id, isSnow = biome === 'snow';
        const dirtDepth = 7 + Math.floor((vnoise1(x * 0.11 + 3, seed ^ 0x4242) * 2.6));
        for (let y = 0; y < H; y++) {
          const i = y * W + x;
          if (y >= H - 4) { tiles[i] = TILE.STONE; walls[i] = 2; continue; }
          if (y < top) {
            if (this.lakeTop[x] >= 0 && y >= this.lakeTop[x]) { tiles[i] = 0; liquids[i] = 1; }
            if (y > top - 4 && this.lakeTop[x] >= 0) walls[i] = 1;
            continue;
          }
          let id;
          if (y === top) id = isSnow ? TILE.SNOW : TILE.GRASS;
          else if (isSnow && y < top + 2) id = TILE.SNOW;
          else if (y < top + dirtDepth) id = TILE.DIRT;
          else id = TILE.STONE;
          if (isSnow && y >= top + dirtDepth && y < top + dirtDepth + 3 && hash2(x, y, seed) > 0.72) id = TILE.ICE;
          tiles[i] = id;
          if (y > top) walls[i] = (y - top < 11) ? 1 : 2;
        }
      }

      // 4) 洞穴：双频噪声+深度阈值
      for (let x = 4; x < W - 4; x++) {
        for (let y = h[x] + 8; y < H - 6; y++) {
          const i = y * W + x, id = tiles[i];
          if (id !== TILE.DIRT && id !== TILE.STONE && id !== TILE.ICE) continue;
          const depth = y - h[x];
          const n = fbm2(x * 0.039 + 7.2, y * 0.052 + 1.3, seed, 4) * 0.82 + fbm2(x * 0.089 + 50.1, y * 0.11 + 30.2, seed ^ 0x51ed, 3) * 0.3;
          const thr = 0.25 - 0.16 * Math.min(1, (depth - 8) / 30);
          if (n > thr) { tiles[i] = 0; liquids[i] = 0; }
        }
      }

      // 5) 通往地下的天然竖井（保证步行可进入洞穴）
      const sinkholes = [
        { x: 132, depth: 23, drift: 0.32 }, { x: 174, depth: 20, drift: -0.28 },
        { x: 288, depth: 24, drift: 0.22 }, { x: 334, depth: 21, drift: -0.3 }, { x: 370, depth: 18, drift: 0.25 }
      ];
      for (const sh of sinkholes) {
        if (this.lakeTop[sh.x] >= 0) continue;
        const startY = h[sh.x];
        let cx = sh.x;
        for (let t = 0; t < sh.depth; t++) {
          const y = startY + t;
          if (y >= H - 8) break;
          const target = sh.x + Math.round(t * sh.drift + Math.sin(t * 0.52 + sh.x) * 1.7);
          cx = Math.round(lerp(cx, target, 0.55));
          const wdt = t < 3 ? 2 : (t % 7 < 2 ? 3 : 2);
          for (let dx = -wdt; dx <= wdt; dx++) {
            const xx = cx + dx; if (xx < 3 || xx >= W - 3) continue;
            const ii = y * W + xx;
            if (tiles[ii] !== undefined) { tiles[ii] = 0; liquids[ii] = 0; }
            // 井口附近不放高墙，深处保留洞穴暗
          }
        }
      }

      // 6) 矿脉
      const placeVein = (type, count, minDepth, maxDepth, tries) => {
        let placed = 0;
        for (let k = 0; k < tries && placed < count; k++) {
          const x = 4 + Math.floor(rand() * (W - 8));
          const yd = minDepth + Math.floor(rand() * (maxDepth - minDepth));
          const y = h[x] + yd;
          if (y < 8 || y >= H - 7) continue;
          if (tiles[y * W + x] !== TILE.STONE) continue;
          const size = 2 + Math.floor(rand() * 4);
          const frontier = [[x, y]];
          let made = 0;
          while (frontier.length && made < size) {
            const p = Math.floor(rand() * frontier.length), pos = frontier.splice(p, 1)[0];
            const [px, py] = pos;
            if (px < 3 || px >= W - 3 || py <= h[px] + minDepth - 2 || py >= H - 6) continue;
            if (tiles[py * W + px] !== TILE.STONE) continue;
            tiles[py * W + px] = type; made++; placed++;
            frontier.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
          }
        }
      };
      placeVein(TILE.ORE_IRON, 150, 11, 78, 2600);
      placeVein(TILE.ORE_CRYSTAL, 95, 30, 96, 2400);
      placeVein(TILE.ORE_IRON, 35, 8, 14, 400); // 地表附近的少量露头

      // 7) 树木
      let treeGap = 2;
      for (let x = 7; x < W - 7; x++) {
        if (treeGap > 0) { treeGap--; continue; }
        const b = this.biomeAt(x).id, top = h[x];
        if (this.lakeTop[x] >= 0) continue;
        const ground = tiles[top * W + x];
        if (ground !== TILE.GRASS && ground !== TILE.SNOW) continue;
        if (tiles[(top - 1) * W + x] !== TILE.AIR) continue;
        if (Math.abs(x - campX) < 16 || Math.abs(x - 52) < 8 || Math.abs(x - 392) < 8) continue;
        if (Math.abs(h[x - 1] - top) > 1 || Math.abs(h[x + 1] - top) > 1) continue;
        const hgt = b === 'forest' ? 4 + Math.floor(rand() * 4) : 3 + Math.floor(rand() * 4);
        if (top - hgt < 2) continue;
        for (let k = 1; k <= hgt; k++) tiles[(top - k) * W + x] = TILE.TREE;
        treeGap = b === 'forest' ? 3 + Math.floor(rand() * 7) : 5 + Math.floor(rand() * 8);
      }

      // 8) 地表植被
      for (let x = 3; x < W - 3; x++) {
        if (this.lakeTop[x] >= 0) continue;
        const top = h[x], ground = tiles[top * W + x];
        if (ground !== TILE.GRASS && ground !== TILE.SNOW) continue;
        if (tiles[(top - 1) * W + x] !== TILE.AIR) continue;
        const b = this.biomeAt(x).id, r = rand();
        let id = 0;
        if (b === 'forest') { if (r < 0.04) id = TILE.BUSH; else if (r < 0.085) id = TILE.FLOWER; else if (r < 0.24) id = TILE.TUFT; else if (r < 0.255) id = TILE.MUSHROOM; }
        else if (b === 'swamp') { if (r < 0.09) id = TILE.BUSH; else if (r < 0.13) id = TILE.MUSHROOM; else if (r < 0.3) id = TILE.TUFT; else if (r < 0.32) id = TILE.FLOWER; }
        else { if (r < 0.035) id = TILE.BUSH; else if (r < 0.055) id = TILE.MUSHROOM; }
        if (id) tiles[(top - 1) * W + x] = id;
      }

      // 9) 地下夜菇
      for (let x = 4; x < W - 4; x++) {
        for (let y = h[x] + 10; y < H - 8; y++) {
          const i = y * W + x;
          if (tiles[i] !== 0 || liquids[i] !== 0) continue;
          if (walls[i] === 0) continue;
          const below = tiles[(y + 1) * W + x];
          if (below !== TILE.STONE && below !== TILE.DIRT && below !== TILE.ICE) continue;
          if (rand() < 0.022) tiles[i] = TILE.MUSHROOM;
        }
      }

      // —— 结构生成 ——
      const clearRect = (x0, y0, x1, y1, wallId) => {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          if (!this.inb(x, y)) continue;
          const i = y * W + x; tiles[i] = 0; liquids[i] = 0;
          if (wallId != null) walls[i] = wallId;
        }
      };
      const loot = (arr) => { const s = new Array(20).fill(null); for (let i = 0; i < arr.length && i < 20; i++) s[i] = { id: arr[i][0], count: arr[i][1] }; return s; };
      const addChest = (x, y, contents) => { tiles[y * W + x] = TILE.CHEST; this.genChests[x + ',' + y] = contents; };

      // 9.5) 出生营地
      const campY = h[campX];
      clearRect(campX - 12, campY - 7, campX + 15, campY - 1, 0);
      for (let x = campX - 14; x <= campX + 17; x++) {
        for (let y = campY - 6; y < campY + 9; y++) {
          if (!this.inb(x, y)) continue;
          const i = y * W + x;
          if (y < campY) { tiles[i] = 0; liquids[i] = 0; walls[i] = 0; }
          else if (y === campY) { tiles[i] = TILE.GRASS; liquids[i] = 0; }
          else if (y <= campY + 2) tiles[i] = TILE.DIRT;
        }
      }
      tiles[(campY - 1) * W + campX] = TILE.CAMPFIRE;
      addChest(campX + 4, campY - 1, loot([['torch', 6], ['cooked_mushroom', 2], ['arrow', 20], ['wood', 10]]));
      tiles[(campY - 1) * W + (campX - 5)] = TILE.TORCH;
      tiles[(campY - 1) * W + (campX + 8)] = TILE.TORCH;
      this.landmarks.push({ type: 'camp', x: campX, y: campY, name: '旧营地' });

      // 9.6) 两座地表纪碑
      for (let wi = 0; wi < F.waystones.length; wi++) {
        const ws = F.waystones[wi];
        if (ws.where !== 'surface') { this.waystonePos.push(null); continue; }
        const x = ws.x, top = h[x], snow = this.biomeAt(x).id === 'snow';
        clearRect(x - 5, top - 7, x + 5, top - 1, 0);
        for (let xx = x - 6; xx <= x + 6; xx++) {
          if (xx < 2 || xx >= W - 2) continue;
          const yTop = top; const i = yTop * W + xx;
          tiles[i] = snow ? TILE.SNOW : TILE.GRASS; liquids[i] = 0;
          tiles[(yTop - 1) * W + xx] = 0; tiles[(yTop - 2) * W + xx] = 0;
          walls[(yTop - 1) * W + xx] = 0; walls[(yTop - 2) * W + xx] = 0;
        }
        tiles[(top - 1) * W + x] = TILE.WAYSTONE;
        tiles[(top - 1) * W + (x - 3)] = TILE.TORCH;
        tiles[(top - 1) * W + (x + 3)] = TILE.TORCH;
        const pos = { x, y: top - 1 };
        this.waystonePos.push(pos);
        this.landmarks.push({ type: 'waystone', index: wi, x, y: top - 1, name: ws.name });
      }

      // 9.7) 墨沼地宫（第三座纪碑在地下）
      {
        const ws = F.waystones[1], cx = ws.x;
        short_waystone: {
          const roomY = Math.min(H - 22, Math.max(h[cx] + 19, 72));
          const rx0 = cx - 6, rx1 = cx + 6, ry0 = roomY - 6, ry1 = roomY - 1;
          // 房间外壳
          clearRect(rx0 - 1, ry0 - 1, rx1 + 1, roomY, 3);
          for (let x = rx0 - 1; x <= rx1 + 1; x++) {
            tiles[(ry0 - 1) * W + x] = TILE.BRICK;
            tiles[roomY * W + x] = TILE.BRICK;
            for (let y = ry0; y < roomY; y++) {
              const i = y * W + x;
              if (x === rx0 - 1 || x === rx1 + 1) tiles[i] = TILE.BRICK; else { tiles[i] = 0; walls[i] = 3; }
            }
          }
          // 竖井：选不在湖里的那一侧
          let sx = cx - 11; if (this.lakeTop[sx] >= 0) sx = cx + 10;
          const sxTop = this.topSolidY(sx, 4);
          const topY = Math.min(sxTop, h[sx] - 1);
          for (let sy2 = topY; sy2 <= roomY - 2; sy2++) {
            for (let dx = 0; dx <= 1; dx++) {
              const x = sx + dx, i = sy2 * W + x;
              if (!this.inb(x, sy2)) continue;
              tiles[i] = 0; liquids[i] = 0;
              if (walls[i] === 0) walls[i] = 1;
            }
          }
          // 井壁砖边（装饰且防止塌陷感）
          for (let sy2 = topY + 2; sy2 <= roomY - 2; sy2++) {
            for (const wx of [sx - 1, sx + 2]) {
              const i = sy2 * W + wx;
              if (this.inb(wx, sy2) && tiles[i] === 0) walls[i] = 3;
            }
          }
          // 竖井平台与灯
          let pi = 0;
          for (let py2 = topY + 3; py2 <= roomY - 4; py2 += 3) {
            for (let dx = 0; dx <= 1; dx++) tiles[py2 * W + sx + dx] = TILE.PLATFORM;
            if (pi % 2 === 0) tiles[(py2 - 1) * W + sx + (pi % 4 === 0 ? 0 : 1)] = TILE.TORCH;
            pi++;
          }
          // 走廊：井底 -> 房间左侧入口
          for (let xx = sx + 2; xx <= rx0 - 1; xx++) {
            for (let yy = roomY - 2; yy <= roomY - 1; yy++) { tiles[yy * W + xx] = 0; walls[yy * W + xx] = 3; }
            tiles[(roomY - 3) * W + xx] = TILE.BRICK;
            tiles[roomY * W + xx] = TILE.BRICK;
            walls[(roomY - 3) * W + xx] = 3;
          }
          // 竖井底部与砖地板相连
          tiles[roomY * W + sx] = TILE.BRICK; tiles[roomY * W + sx + 1] = TILE.BRICK;
          // 房间入口（打通左墙下两格）
          tiles[(roomY - 1) * W + (rx0 - 1)] = 0; tiles[(roomY - 2) * W + (rx0 - 1)] = 0;
          walls[(roomY - 1) * W + (rx0 - 1)] = 3; walls[(roomY - 2) * W + (rx0 - 1)] = 3;
          // 室内：纪碑、宝箱、灯光
          tiles[(roomY - 1) * W + cx] = TILE.WAYSTONE;
          tiles[(roomY - 1) * W + (cx - 4)] = TILE.TORCH;
          tiles[(roomY - 1) * W + (cx + 4)] = TILE.TORCH;
          addChest(cx + 2, roomY - 1, loot([['crystal', 3], ['iron_bar', 3], ['tonic', 2], ['torch', 8], ['cooked_mushroom', 2], ['arrow', 25]]));
          this.waystonePos[1] = { x: cx, y: roomY - 1 };
          this.landmarks.push({ type: 'waystone', index: 1, x: cx, y: roomY - 1, name: ws.name });
          this.landmarks.push({ type: 'vault', x: sx, y: topY, name: '地宫竖井' });
        }
      }

      // 9.8) 地下遗迹小屋
      for (let ri = 0; ri < F.ruins.length; ri++) {
        const rf = F.ruins[ri]; const cx = rf.x, roomY = Math.min(H - 15, h[cx] + rf.depth);
        const x0 = cx - 5, x1 = cx + 5, y0 = roomY - 6, y1 = roomY - 1;
        clearRect(x0 - 1, y0 - 1, x1 + 1, roomY, 3);
        for (let x = x0 - 1; x <= x1 + 1; x++) {
          tiles[(y0 - 1) * W + x] = (Math.abs(x - cx) === 2 || x === x1) ? 0 : TILE.BRICK;
          walls[(y0 - 1) * W + x] = 3;
          tiles[roomY * W + x] = TILE.BRICK; walls[roomY * W + x] = 3;
          for (let y = y0; y <= y1; y++) {
            const i = y * W + x;
            walls[i] = 3;
            if (x === x0 - 1 || x === x1 + 1) tiles[i] = (y === roomY - 1 || y === roomY - 2) && x === x0 - 1 ? 0 : TILE.BRICK;
            else tiles[i] = 0;
          }
        }
        // 破损的细节
        tiles[(y0 - 1) * W + (cx - 2)] = 0; tiles[(y0 - 1) * W + (cx - 1)] = 0;
        tiles[(y1) * W + (x0 + 1)] = TILE.BRICK;
        tiles[(roomY - 1) * W + (x0 + 1)] = TILE.BRICK;
        tiles[(roomY - 1) * W + (x0 + 2)] = TILE.BRICK;
        // 苔石地板一角
        tiles[roomY * W + (x0 + 3)] = TILE.DIRT;
        const arr = [['torch', 5 + Math.floor(rand() * 4)], ['arrow', 12 + Math.floor(rand() * 14)], ['berry', 2 + Math.floor(rand() * 3)], ['cooked_mushroom', 1 + Math.floor(rand() * 2)]];
        if (rf.depth >= 17) { arr.push(['tonic', 1 + Math.floor(rand() * 2)], ['iron_bar', 1 + Math.floor(rand() * 3)]); }
        if (rf.depth >= 20) { arr.push(['crystal', 1 + Math.floor(rand() * 3)]); }
        else if (rand() < 0.6) arr.push(['crystal', 1]);
        arr.push([rand() < 0.6 ? 'iron_ore' : 'gel', 2 + Math.floor(rand() * 3)]);
        addChest(cx + 2, roomY - 1, loot(arr));
        tiles[(roomY - 1) * W + (cx - 2)] = TILE.TORCH;
        walls[(roomY - 1) * W + (cx - 2)] = 3;
        this.landmarks.push({ type: 'ruin', index: ri, x: cx, y: roomY - 1, name: '遗迹小屋' });
      }

      // 起点与初始地图照亮
      this.campY = campY;
      this.spawn = { x: (campX + 0.5) * TS, y: campY * TS };
      this.reveal(campX, campY - 2, 13);
      this.reveal(Math.floor(F.waystones[0].x), this.sy[F.waystones[0].x] - 2, 5);
    }

    serializeLayers() {
      return { tiles: rle(this.tiles), walls: rle(this.walls), liquids: rle(this.liquids), explored: rle(this.explored) };
    }
    loadLayers(data) {
      this.tiles = unrle(data.tiles, Uint8Array, W * H);
      this.walls = unrle(data.walls, Uint8Array, W * H);
      this.liquids = unrle(data.liquids, Uint8Array, W * H);
      this.explored = unrle(data.explored, Uint8Array, W * H);
    }
  }

  IW.World = World;
  IW.RNG = RNG;
  IW.rle = rle; IW.unrle = unrle; IW.fnv = fnv;
  IW.noise = { fbm1, fbm2, hash2, smoothstep, lerp };
})();
