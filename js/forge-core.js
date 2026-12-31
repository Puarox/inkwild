/* 墨野 INKWILD — 地图工坊：可复用拼块、模块化三境生成器、地图数据格式 */
(function () {
  'use strict';
  const IW = window.IW;
  const T = IW.TILE, W = IW.W, H = IW.H, SIZE = W * H;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  const FORMAT = 'inkwild-forge-map';
  const STORE_KEY = 'inkwild_forge_map_v1';
  const DEFAULT_SEED_TEXT = '20261225';
  const BIOME_LABELS = [
    { id: 0, key: 'forest', name: '白桦林', en: 'BIRCHWOOD', from: 0, to: 184 },
    { id: 1, key: 'swamp', name: '墨沼', en: 'INKMARSH', from: 184, to: 318 },
    { id: 2, key: 'snow', name: '霜脊', en: 'FROSTSPINE', from: 318, to: W }
  ];
  function biomeAtX(x) { return x < 184 ? 0 : (x < 318 ? 1 : 2); }
  function clampX(x) { return clamp(Math.floor(x), 0, W - 1); }

  function mulberry32(a) {
    a >>>= 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ (seed | 0);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function avgRange(arr, a, b) {
    let sum = 0, n = 0;
    for (let x = Math.max(0, a); x <= Math.min(arr.length - 1, b); x++) { sum += arr[x]; n++; }
    return n ? sum / n : 0;
  }

  // ===================================================================== 地图模型
  function createBlank(seed, seedText) {
    return {
      format: FORMAT, version: 1, name: '未命名舆图',
      seed: ((Number(seed) >>> 0) || 0x1a2b3c4d), seedText: String(seedText == null ? seed : seedText),
      width: W, height: H, spawn: { x: 30, y: 44 },
      tiles: new Uint8Array(SIZE), walls: new Uint8Array(SIZE), liquids: new Uint8Array(SIZE),
      surface: new Int16Array(W),
      features: [], decor: []
    };
  }
  function cloneMap(map) {
    return {
      format: FORMAT, version: 1, name: map.name, seed: map.seed, seedText: map.seedText,
      width: W, height: H, spawn: { x: map.spawn.x, y: map.spawn.y },
      tiles: new Uint8Array(map.tiles), walls: new Uint8Array(map.walls), liquids: new Uint8Array(map.liquids),
      surface: new Int16Array(map.surface && map.surface.length === W ? map.surface : computeSy(map)),
      decor: structuredClone(map.decor || []),
      features: (map.features || []).map(f => Object.assign({}, f))
    };
  }
  function normalizeSeed(text) {
    const raw = String(text == null ? '' : text).trim() || DEFAULT_SEED_TEXT;
    if (/^-?\d+$/.test(raw)) {
      const n = Number(raw);
      if (Number.isSafeInteger(n)) return { seed: (n >>> 0) || 0x1a2b3c4d, seedText: raw };
    }
    return { seed: (IW.fnv(raw) >>> 0) || 0x1a2b3c4d, seedText: raw };
  }
  function computeSy(map) {
    const out = new Int16Array(W);
    for (let x = 0; x < W; x++) {
      let top = H - 1;
      for (let y = 0; y < H; y++) {
        const id = map.tiles[y * W + x];
        if ((IW.TILES[id] && IW.TILES[id].solid) || id === T.PLATFORM) { top = y; break; }
      }
      out[x] = top;
    }
    return out;
  }
  function stats(map) {
    const byBiome = [0, 0, 0];
    for (let x = 0; x < W; x++) byBiome[biomeAtX(x)]++;
    let liquids = 0, trees = 0, ores = 0;
    for (let i = 0; i < SIZE; i++) {
      if (map.liquids[i] === 1) liquids++;
      const id = map.tiles[i];
      if (id === T.TREE) trees++;
      if (id === T.ORE_IRON || id === T.ORE_CRYSTAL) ores++;
    }
    return { byBiome, liquids, trees, ores, features: (map.features || []).length };
  }

  // ===================================================================== 序列化
  function encodeRLE(arr) { return IW.rle(arr); }
  function decodeRLE(raw, len, max, label) {
    if (!Array.isArray(raw)) throw new Error(label + ' 不是数组');
    if (raw.length === len) {
      const direct = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        const v = raw[i];
        if (!Number.isInteger(v) || v < 0 || v > max) throw new Error(label + ' 含非法值');
        direct[i] = v;
      }
      return direct;
    }
    if (raw.length % 2) throw new Error(label + ' 的 RLE 长度不正确');
    const out = new Uint8Array(len);
    let p = 0;
    for (let i = 0; i < raw.length; i += 2) {
      const v = raw[i], count = raw[i + 1];
      if (!Number.isInteger(v) || !Number.isInteger(count) || v < 0 || v > max || count < 1) throw new Error(label + ' 的 RLE 数据不合法');
      if (p + count > len) throw new Error(label + ' 的 RLE 超出地图大小');
      out.fill(v, p, p + count); p += count;
    }
    if (p !== len) throw new Error(label + ' 的地图长度不足 ' + len);
    return out;
  }
  function exportObject(map) {
    return {
      format: FORMAT, version: 1, name: map.name, seed: map.seed, seedText: map.seedText,
      width: W, height: H, spawn: { x: map.spawn.x, y: map.spawn.y },
      tiles: encodeRLE(map.tiles), walls: encodeRLE(map.walls), liquids: encodeRLE(map.liquids),
      surface: Array.from(computeSy(map)),
      ...(map.decor?.length ? {decor:structuredClone(map.decor)} : {}),
      features: (map.features || []).map(f => ({ id: f.id, name: f.name, x: f.x, y: f.y }))
    };
  }
  function importObject(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('不是有效的地图对象');
    if (obj.format !== FORMAT) throw new Error('不是墨野地图工坊的地图文件');
    if (obj.width !== W || obj.height !== H) throw new Error('地图尺寸必须为 ' + W + ' × ' + H);
    const maxTile = IW.TILES.length - 1;
    const map = createBlank(Number(obj.seed) || parseSeedText(obj.seedText).seed, obj.seedText);
    map.name = String(obj.name || '导入的舆图').slice(0, 60);
    map.tiles = decodeRLE(obj.tiles, SIZE, maxTile, '地形');
    map.walls = decodeRLE(obj.walls, SIZE, 3, '背景墙');
    map.liquids = decodeRLE(obj.liquids, SIZE, 1, '墨液');
    const sp = obj.spawn || {};
    if(obj.version!==1 || !Number.isInteger(sp.x)||!Number.isInteger(sp.y)||sp.x<0||sp.x>=W||sp.y<0||sp.y>=H) throw Error('无效地图版本或出生坐标');
    map.spawn = { x: sp.x, y: sp.y };
    if (obj.decor!==undefined) {
      if(!Array.isArray(obj.decor)||obj.decor.length>128) throw Error('无效布景列表');
      map.decor=obj.decor.map(({x,y,scale,sprite})=>{
        if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=W||y<0||y>=H||![1,2,3,4].includes(scale)) throw Error('布景坐标或缩放无效');
        return {x,y,scale,sprite:structuredClone(PixelKit.validate(sprite))};
      });
    }
    if (Array.isArray(obj.surface) && obj.surface.length === W) {
      for (let x = 0; x < W; x++) map.surface[x] = clamp(Math.round(Number(obj.surface[x]) || 44), 0, H);
    } else map.surface = computeSy(map);
    map.features = Array.isArray(obj.features) ? obj.features.slice(0, 400).map(f => ({
      id: String(f.id || ''), name: String(f.name || '').slice(0, 30),
      x: Number(f.x) || 0, y: Number(f.y) || 0
    })) : [];
    return map;
  }
  function parseSeedText(text) { return normalizeSeed(text); }
  function storageSave(map) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(exportObject(map))); return true; }
    catch (err) { return false; }
  }
  function storageLoad() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      return importObject(JSON.parse(raw));
    } catch (err) { return null; }
  }
  function storageClear() { try { localStorage.removeItem(STORE_KEY); } catch (err) { /* ignore */ } }

  // ===================================================================== 拼块的基础笔触
  function putTile(m, x, y, id) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = y * W + x; m.tiles[i] = id; if (id !== 0) m.liquids[i] = 0;
  }
  function putLiquid(m, x, y) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = y * W + x; m.tiles[i] = 0; m.liquids[i] = 1;
  }
  function clearColumns(m, x0, x1, y0, y1) {
    for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++)
      for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
        const i = y * W + x; m.tiles[i] = 0; m.liquids[i] = 0; if (y < 0) m.walls[i] = 0;
      }
  }
  function clearCanopySpace(m, left, right, gy) {
    // 地面物件落印前，把这一带伸进拼块上方的旧树干 / 旧摆件清掉，避免半截悬空的树。
    clearColumns(m, left, right, gy - 14, gy - 1);
  }
  function surfaceTile(b) { return b === 0 ? T.GRASS : (b === 2 ? T.SNOW : T.DIRT); }

  // ===================================================================== 组件库
  // ax / ay 是从拼块左上角到「落印锚点」的偏移；地面类拼块以脚下那格土地为锚点。
  const COMPONENTS = [];
  const COMPONENT_BY_ID = {};
  function defineComponent(def) {
    def.w = def.w || 1; def.h = def.h || 1; def.ax = def.ax == null ? Math.floor(def.w / 2) : def.ax; def.ay = def.ay == null ? def.h : def.ay;
    COMPONENTS.push(def); COMPONENT_BY_ID[def.id] = def; return def;
  }
  function placeAt(m, id, anchorX, anchorY) {
    const def = COMPONENT_BY_ID[id];
    if (!def) return false;
    def.paint(m, anchorX - def.ax, anchorY - def.ay, mulberry32((m.seed ^ (anchorX * 73856093) ^ (anchorY * 19349663)) >>> 0));
    return true;
  }

  // —— 01 白桦林荫
  defineComponent({
    id: 'birch_grove', name: '白桦林荫', en: 'BIRCH GROVE', glyph: '林', tag: '白桦林', tone: 'forest',
    desc: '三株高矮不同的白桦，脚下带花与野菇。',
    w: 11, h: 9, paint(m, left, top) {
      const gy = top + 9, cx = left + 5;
      clearCanopySpace(m, left, left + 10, gy);
      const trunks = [[-4, 6], [-1, 8], [3, 5]];
      for (const [dx, h] of trunks) for (let k = 0; k < h; k++) putTile(m, cx + dx, gy - h + k, T.TREE);
      const decor = [[-5, T.FLOWER], [-3, T.TUFT], [-2, T.FLOWER], [0, T.MUSHROOM], [1, T.TUFT], [4, T.BUSH], [5, T.TUFT]];
      for (const [dx, id] of decor) putTile(m, cx + dx, gy - 1, id);
    }
  });

  // —— 02 墨沼池
  const POOL_PROFILE = [0, 0, 0, 1, 2, 3, 4, 4, 5, 6, 5, 4, 4, 3, 2, 1, 0, 0, 0];
  defineComponent({
    id: 'ink_pool', name: '墨沼池', en: 'INK MARSH POOL', glyph: '池', tag: '墨沼', tone: 'swamp',
    desc: '向下挖出一汪墨池，缓坡泥岸适合再配一座栈桥。', w: 19, h: 8, ax: 9, ay: 1,
    paint(m, left, top) {
      const waterTop = top + 1, bottom = top + 7;
      for (let dx = 0; dx < 19; dx++) {
        const x = left + dx, x0 = clamp(x, 0, W - 1), d = POOL_PROFILE[dx], b = biomeAtX(x0);
        clearColumns(m, x0, x0, top - 12, bottom);
        if (d === 0) {
          const bankTop = top;
          for (let y = bankTop; y <= bottom; y++) {
            const i = y * W + x0;
            m.tiles[i] = y === bankTop ? surfaceTile(b) : (y <= bankTop + 2 ? (b === 2 ? T.SNOW : T.DIRT) : T.STONE);
            m.liquids[i] = 0; m.walls[i] = y === bankTop ? 0 : 1;
          }
        } else {
          for (let k = 0; k < d; k++) putLiquid(m, x0, waterTop + k);
          const floor = waterTop + d;
          for (let y = floor; y <= bottom; y++) {
            const i = y * W + x0;
            m.tiles[i] = y <= floor + 1 ? T.DIRT : T.STONE;
            m.liquids[i] = 0; m.walls[i] = 1;
          }
        }
      }
      const bank = [[0, T.TUFT], [2, T.MUSHROOM], [16, T.MUSHROOM], [18, T.TUFT]];
      for (const [dx, id] of bank) {
        const x = left + dx;
        if (x >= 0 && x < W && top - 1 >= 0) putTile(m, x, top - 1, id);
      }
    }
  });

  // —— 03 墨沼栈桥
  defineComponent({
    id: 'ink_bridge', name: '墨沼栈桥', en: 'LANTERN BOARDWALK', glyph: '桥', tag: '墨沼', tone: 'swamp',
    desc: '横跨墨池的十九格木栈桥，桥心挂一盏月晶灯。', w: 19, h: 6, ax: 9, ay: 3,
    paint(m, left, top) {
      const deck = top + 3, cx = left + 9;
      for (let dx = 0; dx < 19; dx++) putTile(m, left + dx, deck, T.PLANK);
      for (const dx of [-6, -3, 3, 6]) for (let k = 1; k <= 2; k++) putTile(m, left + 9 + dx, deck + k, T.PLANK);
      for (const dx of [-8, 8]) putTile(m, left + 9 + dx, deck - 1, T.TORCH);
      putTile(m, cx, deck - 1, T.LANTERN);
    }
  });

  // —— 04 残垣拱门
  defineComponent({
    id: 'ruin_arch', name: '残垣拱门', en: 'BROKEN ARCH', glyph: '垣', tag: '遗迹', tone: 'stone',
    desc: '断了一角的旧石拱与两盏守门火把，中间仍可通行。', w: 13, h: 9, ax: 6, ay: 9,
    paint(m, left, top) {
      const gy = top + 9, cx = left + 6;
      clearCanopySpace(m, left, left + 12, gy);
      const cells = new Map();
      const add = (dx, y, id) => { cells.set(dx + ',' + y, [dx, y, id]); };
      for (let dx = -4; dx <= 3; dx++) add(dx, gy - 8, T.BRICK);
      for (let dx = -5; dx <= 4; dx++) add(dx, gy - 7, T.BRICK);
      for (let y = gy - 6; y <= gy - 1; y++) for (const dx of [-5, -4, 4, 5]) add(dx, y, T.BRICK);
      // 西侧拱肩压低，东侧塌了一角
      delete cells.get('-4,' + (gy - 8)); delete cells.get('-3,' + (gy - 8));
      delete cells.get('2,' + (gy - 8)); delete cells.get('3,' + (gy - 7)); delete cells.get('4,' + (gy - 7));
      delete cells.get('5,' + (gy - 6)); delete cells.get('4,' + (gy - 5)); delete cells.get('5,' + (gy - 4));
      cells.set('-5,' + (gy - 11), ['-5', gy - 11, 0]); // 保持 key 结构简单：下面统一移除空项
      for (const arr of cells.values()) if (arr[2]) putTile(m, cx + arr[0], arr[1], arr[2]);
      // 苔痕和野草让废墟回到自然里
      putTile(m, cx - 5, gy - 1, T.DIRT); putTile(m, cx - 4, gy - 2, T.DIRT); putTile(m, cx + 4, gy - 4, T.DIRT);
      putTile(m, cx - 3, gy - 1, T.TORCH); putTile(m, cx + 3, gy - 1, T.TORCH);
      putTile(m, cx - 4, gy - 9, T.TUFT); putTile(m, cx + 1, gy - 9, T.TUFT);
      putTile(m, cx - 6, gy - 1, T.TUFT); putTile(m, cx + 6, gy - 1, T.FLOWER);
    }
  });

  // —— 05 旅人营地
  defineComponent({
    id: 'old_camp', name: '旅人营地', en: 'WAYFARER CAMP', glyph: '营', tag: '聚落', tone: 'forest',
    desc: '一簇营火、一只木箱和两盏火把。世界的落脚点。', w: 11, h: 2, ax: 5, ay: 2,
    paint(m, left, top) {
      const gy = top + 2, cx = left + 5;
      clearCanopySpace(m, left, left + 10, gy);
      putTile(m, cx - 4, gy - 1, T.TORCH); putTile(m, cx + 4, gy - 1, T.TORCH);
      putTile(m, cx, gy - 1, T.CAMPFIRE);
      putTile(m, cx + 2, gy - 1, T.CHEST);
      putTile(m, cx - 3, gy - 1, T.BUSH); putTile(m, cx + 1, gy - 1, T.FLOWER); putTile(m, cx - 1, gy - 1, T.TUFT);
    }
  });

  // —— 06 霜脊松林
  defineComponent({
    id: 'frost_pines', name: '霜脊松林', en: 'FROST PINES', glyph: '松', tag: '霜脊', tone: 'snow',
    desc: '三株覆雪高松，一高一矮，在雪坡上撑起墨色树冠。', w: 13, h: 11, ax: 6, ay: 11,
    paint(m, left, top) {
      const gy = top + 11, cx = left + 6;
      clearCanopySpace(m, left, left + 12, gy);
      for (const [dx, h] of [[-4, 7], [-1, 10], [4, 6]]) for (let k = 0; k < h; k++) putTile(m, cx + dx, gy - h + k, T.TREE);
      for (const [dx, id] of [[-6, T.TUFT], [-3, T.MUSHROOM], [1, T.TUFT], [2, T.BUSH], [6, T.TUFT]]) putTile(m, cx + dx, gy - 1, id);
    }
  });

  // —— 07 月晶矿簇
  defineComponent({
    id: 'crystal_outcrop', name: '月晶矿簇', en: 'MOONCRYSTAL OUTCROP', glyph: '晶', tag: '矿簇', tone: 'snow',
    desc: '从雪地里长出的月晶露头，可踏着石阶采到晶尖。', w: 9, h: 5, ax: 4, ay: 5,
    paint(m, left, top) {
      const gy = top + 5, cx = left + 4;
      clearCanopySpace(m, left, left + 8, gy);
      const rows = [[-3, 3], [-2, 2], [-1, 1], [0, 0]];
      for (let r = 0; r < rows.length; r++) {
        const y = gy - 1 - r, [a, b] = rows[r];
        for (let dx = a; dx <= b; dx++) putTile(m, cx + dx, y, T.STONE);
      }
      for (const [dx, r] of [[-2, 1], [2, 1], [-1, 2], [1, 2], [0, 3], [0, 4]]) putTile(m, cx + dx, gy - 1 - r, T.ORE_CRYSTAL);
      putTile(m, cx - 4, gy - 1, T.TUFT); putTile(m, cx + 4, gy - 1, T.FLOWER);
    }
  });

  // —— 08 唤夜石台
  defineComponent({
    id: 'moon_altar', name: '唤夜石台', en: 'MOON ALTAR', glyph: '坛', tag: '圣所', tone: 'snow',
    desc: '两级石阶托起一座祭坛，两侧火把照着风雪。', w: 11, h: 5, ax: 5, ay: 5,
    paint(m, left, top) {
      const gy = top + 5, cx = left + 5;
      clearCanopySpace(m, left, left + 10, gy);
      for (let dx = -4; dx <= 4; dx++) putTile(m, cx + dx, gy - 1, T.BRICK);
      for (let dx = -2; dx <= 2; dx++) putTile(m, cx + dx, gy - 2, T.BRICK);
      putTile(m, cx, gy - 3, T.ALTAR);
      putTile(m, cx - 4, gy - 2, T.TORCH); putTile(m, cx + 4, gy - 2, T.TORCH);
      putTile(m, cx - 3, gy - 1, T.FLOWER); putTile(m, cx + 3, gy - 1, T.TUFT);
    }
  });

  // —— 09 古道石灯
  defineComponent({
    id: 'stone_lantern', name: '古道石灯', en: 'WAYSTONE LANTERN', glyph: '灯', tag: '小件', tone: 'stone',
    desc: '三块石阶托起两根砖柱和一枚月晶灯，适合放在岔路口。', w: 5, h: 5, ax: 2, ay: 5,
    paint(m, left, top) {
      const gy = top + 5, cx = left + 2;
      clearCanopySpace(m, left, left + 4, gy);
      for (const dx of [-1, 0, 1]) putTile(m, cx + dx, gy - 1, T.STONE);
      for (const k of [2, 3]) putTile(m, cx, gy - k, T.BRICK);
      putTile(m, cx, gy - 4, T.LANTERN);
      putTile(m, cx - 2, gy - 1, T.TUFT); putTile(m, cx + 2, gy - 1, T.FLOWER);
    }
  });

  // —— 10 地下矿脉（可同时用于手绘岩层）
  defineComponent({
    id: 'ore_seam', name: '墨铁矿脉', en: 'IRON SEAM', glyph: '脉', tag: '岩层', tone: 'stone',
    desc: '嵌在岩石里的墨铁矿纹。它只替换附近的岩石，不会凭空造矿。', w: 9, h: 5, ax: 4, ay: 2,
    paint(m, left, top, rng) {
      let cx = left + 4, cy = top + 2;
      for (let k = 0; k < 18; k++) {
        const dx = Math.floor(rng() * 9), dy = Math.floor(rng() * 5);
        const x = cx + dx - 4 + Math.round(Math.sin(k * 0.7) * 1.6), y = cy + dy - 2;
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const i = y * W + x;
        if (m.tiles[i] === T.STONE) m.tiles[i] = T.ORE_IRON;
      }
    }
  });

  // ===================================================================== 三境生成器
  function flattenArea(hs, cx, radius, level, blend) {
    blend = blend == null ? 5 : blend;
    const outer = radius + blend;
    for (let x = Math.max(0, cx - outer); x <= Math.min(W - 1, cx + outer); x++) {
      const d = Math.max(0, Math.abs(x - cx) - radius);
      if (d === 0) hs[x] = level;
      else if (d < blend) hs[x] = Math.round(lerp(level, hs[x], smooth(d / blend)));
    }
  }
  function roundLevel(hs, cx, span) { return Math.round(avgRange(hs, cx - span, cx + span)); }
  function limitSteps(hs) {
    // 让地表相邻高差不超过一格：不按空格也能一路走到霜脊。
    for (let pass = 0; pass < 3; pass++) {
      for (let x = 1; x < W; x++) if (hs[x] > hs[x - 1] + 1) hs[x] = hs[x - 1] + 1;
      for (let x = W - 2; x >= 0; x--) if (hs[x] > hs[x + 1] + 1) hs[x] = hs[x + 1] + 1;
    }
  }

  function baseHeights(seed) {
    const N = IW.noise, hs = new Int16Array(W);
    const fh = x => 44 + N.fbm1(x * 0.034, seed ^ 0x1a7b, 4) * 3.2 + N.fbm1(x * 0.115, seed ^ 0x51c3, 2) * 1.1;
    const sh = x => 51 + N.fbm1(x * 0.052, seed ^ 0x9e11, 3) * 1.7;
    const nh = x => 47 - N.smoothstep(322, 354, x) * 10 + N.smoothstep(382, 422, x) * 5 +
      N.fbm1(x * 0.068, seed ^ 0x2f8d, 3) * 2.3 + N.fbm1(x * 0.18, seed ^ 0x6713, 2) * 1.05;
    for (let x = 0; x < W; x++) {
      let h;
      if (x < 176) h = fh(x);
      else if (x < 192) h = lerp(fh(x), sh(x), smooth((x - 176) / 15));
      else if (x < 310) h = sh(x);
      else if (x < 326) h = lerp(sh(x), nh(x), smooth((x - 310) / 15));
      else h = nh(x);
      hs[x] = Math.round(clamp(h, 28, 60));
    }
    return hs;
  }

  function fillTerrain(map, hs, seed) {
    const tiles = map.tiles, walls = map.walls, liquids = map.liquids;
    for (let x = 0; x < W; x++) {
      hs[x] = clamp(hs[x], 8, H - 16);
      const h = hs[x], b = biomeAtX(x);
      for (let y = 0; y < H; y++) {
        const i = y * W + x;
        tiles[i] = 0; walls[i] = 0; liquids[i] = 0;
        if (y < h) continue;
        const d = y - h;
        let id;
        if (b === 0) id = d === 0 ? T.GRASS : (d <= 3 ? T.DIRT : T.STONE);
        else if (b === 1) id = d <= 5 ? T.DIRT : T.STONE;
        else if (d === 0 || d === 1) id = T.SNOW;
        else if (d <= 3) id = T.DIRT;
        else id = T.STONE;
        if (b === 2 && d >= 2 && d <= 14 && d !== 3 && hash2(x, y, seed ^ 0x1ce5) < 0.085) id = T.ICE;
        tiles[i] = id;
        if (d >= 1) walls[i] = d <= 5 ? 1 : 2;
      }
    }
  }

  function carveCaves(map, hs, seed) {
    const tiles = map.tiles, W_ = W, H_ = H;
    for (let x = 0; x < W_; x++) {
      const h = hs[x];
      for (let y = Math.min(H_ - 7, h + 12); y < H_ - 5; y++) {
        const i = y * W_ + x;
        if (tiles[i] === 0) continue;
        const n = IW.noise.fbm2(x * 0.052, y * 0.073, seed ^ 0xca3e, 4);
        const detail = IW.noise.fbm2(x * 0.12 + 1.7, y * 0.15 + 8.2, seed ^ 0x7a11, 3);
        if (n > 0.31 + detail * 0.05 || (n > 0.06 && Math.abs(detail) < 0.025)) {
          tiles[i] = 0;
          map.liquids[i] = 0;
        }
      }
    }
    for (let y = H_ - 5; y < H_; y++) for (let x = 0; x < W_; x++) {
      const i = y * W_ + x;
      if (tiles[i] === 0) { tiles[i] = T.STONE; map.liquids[i] = 0; }
    }
    // 沿洞壁点几盏夜菇
    for (let x = 1; x < W_ - 1; x++) {
      for (let y = Math.min(H_ - 7, hs[x] + 16); y < H_ - 7; y++) {
        const i = y * W_ + x;
        if (tiles[i] !== 0 || map.liquids[i] || tiles[i + W_] === 0) continue;
        const below = IW.TILES[tiles[i + W_]];
        if (below && below.solid && tiles[i - W_] === 0 && hash2(x, y, seed ^ 0x0306) < 0.055) tiles[i] = T.MUSHROOM;
      }
    }
  }

  function addOreVeins(map, hs, rng) {
    function vein(id, count, minD, maxD, minSize, maxSize) {
      let placed = 0, attempts = 0;
      while (placed < count && attempts < count * 12) {
        attempts++;
        let x = 2 + Math.floor(rng() * (W - 4));
        let lo = hs[x] + minD, hi = Math.min(H - 8, hs[x] + maxD);
        if (hi <= lo) continue;
        let y = lo + Math.floor(rng() * (hi - lo));
        if (map.tiles[y * W + x] !== T.STONE) continue;
        const len = minSize + Math.floor(rng() * (maxSize - minSize + 1));
        for (let k = 0; k < len; k++) {
          const i = y * W + x;
          if (map.tiles[i] === T.STONE) map.tiles[i] = id;
          const d = Math.floor(rng() * 4);
          const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
          if (nx > 1 && nx < W - 2 && ny > hs[nx] + 4 && ny < H - 5 && map.tiles[ny * W + nx] === T.STONE) { x = nx; y = ny; }
        }
        placed++;
      }
    }
    vein(T.ORE_IRON, 135, 9, 95, 4, 9);
    vein(T.ORE_CRYSTAL, 86, 24, 110, 3, 7);
  }

  function scatterNature(map, hs, reserved, seed) {
    const tiles = map.tiles, walls = map.walls;
    const grow = (x, h, height, id) => {
      for (let k = 0; k < height; k++) {
        const y = h - 1 - k;
        if (y <= 1) break;
        tiles[y * W + x] = id; map.liquids[y * W + x] = 0;
      }
    };
    for (let x = 3; x < W - 3; x++) {
      if (reserved[x]) continue;
      const h = hs[x], b = biomeAtX(x);
      if (h < 10 || h > H - 15) continue;
      const i = (h - 1) * W + x;
      if (tiles[h * W + x] === 0 || !IW.TILES[tiles[h * W + x]].solid || tiles[i] !== 0) continue;
      const tr = hash2(x, 91, seed ^ 0x71ee);
      const treeP = b === 0 ? 0.048 : b === 1 ? 0.035 : 0.032;
      if (tr < treeP) {
        const base = b === 1 ? 5 : 4, extra = b === 2 ? 4 : (b === 1 ? 4 : 3);
        grow(x, h, base + Math.floor(hash2(x, 79, seed ^ 0x22) * (extra + 1)), T.TREE);
        continue;
      }
      const r = hash2(x, 37, seed ^ 0xdec0);
      let id = 0;
      if (b === 0) id = r < 0.115 ? T.TUFT : r < 0.185 ? T.FLOWER : r < 0.204 ? T.BUSH : r < 0.214 ? T.MUSHROOM : 0;
      else if (b === 1) id = r < 0.08 ? T.TUFT : r < 0.145 ? T.MUSHROOM : r < 0.181 ? T.BUSH : r < 0.20 ? T.FLOWER : 0;
      else id = r < 0.052 ? T.TUFT : r < 0.068 ? T.FLOWER : r < 0.087 ? T.BUSH : 0;
      if (id) {
        tiles[i] = id; walls[i] = 0;
        if (id === T.TREE) map.liquids[i] = 0;
      }
    }
  }

  const MAP_NAMES = ['白桦听潮', '三境归途', '霜脊残照', '古道回声', '月落三境', '林泉旧梦', '长夜驿路', '雾中行纪'];

  function generate(seedInput) {
    const ns = normalizeSeed(seedInput);
    const seed = ns.seed;
    const map = createBlank(seed, ns.seedText);
    map.name = MAP_NAMES[(seed >>> 0) % MAP_NAMES.length];
    const hs = baseHeights(seed);
    const layoutRng = mulberry32((seed ^ 0xa53c9e1) >>> 0);
    const jit = amp => Math.round((layoutRng() * 2 - 1) * amp);
    const L = {
      campX: 32,
      birches: [62 + jit(4), 137 + jit(4), 165 + jit(2)],
      ruinForest: 101 + jit(3),
      pools: [211 + jit(4), 274 + jit(4)],
      ruinSwamp: 301 + jit(1),
      pines: [337 + jit(2), 417 + jit(2)],
      altar: 369 + jit(2),
      outcrop: 394 + jit(2),
      lanterns: [81 + jit(2), 153 + jit(2)]
    };
    const reserved = new Uint8Array(W);
    const reserve = (cx, r) => { for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) reserved[x] = 1; };

    // 先削平每处地标的基座；坡面用五到十个格子的平滑带接回原地貌。
    flattenArea(hs, L.campX, 15, 44, 6); reserve(L.campX, 18);
    L.birches.forEach(cx => { flattenArea(hs, cx, 5, roundLevel(hs, cx, 4), 5); reserve(cx, 8); });
    flattenArea(hs, L.ruinForest, 6, roundLevel(hs, L.ruinForest, 5), 5); reserve(L.ruinForest, 9);
    const poolLevels = [];
    L.pools.forEach(cx => {
      const lvl = clamp(Math.round(avgRange(hs, cx - 8, cx + 8)), 47, 55);
      poolLevels.push(lvl); flattenArea(hs, cx, 10, lvl, 5); reserve(cx, 13);
    });
    flattenArea(hs, L.ruinSwamp, 6, roundLevel(hs, L.ruinSwamp, 5), 5); reserve(L.ruinSwamp, 9);
    L.pines.forEach(cx => { flattenArea(hs, cx, 6, roundLevel(hs, cx, 5), 5); reserve(cx, 9); });
    flattenArea(hs, L.altar, 5, roundLevel(hs, L.altar, 4), 6); reserve(L.altar, 9);
    flattenArea(hs, L.outcrop, 4, roundLevel(hs, L.outcrop, 3), 5); reserve(L.outcrop, 7);
    L.lanterns.forEach(cx => { flattenArea(hs, cx, 2, roundLevel(hs, cx, 3), 4); reserve(cx, 4); });
    limitSteps(hs);

    fillTerrain(map, hs, seed);
    carveCaves(map, hs, seed);
    addOreVeins(map, hs, mulberry32((seed ^ 0x0e5a11) >>> 0));

    const stamp = (id, anchorX, anchorY) => {
      placeAt(map, id, anchorX, anchorY);
      const def = COMPONENT_BY_ID[id];
      map.features.push({ id, name: def.name, x: anchorX, y: anchorY });
    };
    stamp('old_camp', L.campX, hs[L.campX]);
    for (const cx of L.birches) stamp('birch_grove', cx, hs[cx]);
    stamp('ruin_arch', L.ruinForest, hs[L.ruinForest]);
    for (let i = 0; i < L.pools.length; i++) {
      const cx = L.pools[i], lvl = poolLevels[i];
      stamp('ink_pool', cx, lvl + 1); // 池的锚点是水面那一行
      stamp('ink_bridge', cx, lvl);   // 桥的锚点是桥面那一行，与两岸齐平
    }
    stamp('ruin_arch', L.ruinSwamp, hs[L.ruinSwamp]);
    for (const cx of L.pines) stamp('frost_pines', cx, hs[cx]);
    stamp('moon_altar', L.altar, hs[L.altar]);
    stamp('crystal_outcrop', L.outcrop, hs[L.outcrop]);
    for (const cx of L.lanterns) stamp('stone_lantern', cx, hs[cx]);

    // 在矿脉层中再用组件打两处墨铁矿，演示「同一组件，生成器与画笔共用」。
    const veinRng = mulberry32((seed ^ 0x0d1ce) >>> 0);
    for (let k = 0; k < 4; k++) {
      const x = 36 + Math.floor(veinRng() * (W - 72));
      const y = Math.min(H - 16, hs[x] + 27 + Math.floor(veinRng() * 36));
      placeAt(map, 'ore_seam', x, y);
    }

    scatterNature(map, hs, reserved, seed);
    map.spawn = { x: 30, y: hs[30] };
    map.surface = Int16Array.from(hs);
    map._meta = { layout: L, poolLevels, heightAt: Array.from(hs) };
    return map;
  }

  // 对外暴露的工坊数据接口（纯函数，方便回归）
  IW.Forge = {
    FORMAT, STORE_KEY, DEFAULT_SEED_TEXT, BIOME_LABELS, COMPONENTS, COMPONENT_BY_ID,
    biomeAtX, normalizeSeed, createBlank, cloneMap, computeSy, stats, exportObject, importObject,
    storageSave, storageLoad, storageClear, generate, placeAt, COMPONENT_NAMES: COMPONENTS.map(c => c.id)
  };
})();
