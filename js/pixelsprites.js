/* 墨野 INKWILD — 黑白像素美术：16×16 地块、像素精灵与标题场景 */
(function () {
  'use strict';
  const IW = window.IW, T = IW.TILE;
  const INK = '#121212', PAPER = '#f5f2ea', WHITE = '#fcfbf6';
  const G1 = '#d9d5cb', G2 = '#b7b3a8', G3 = '#89867d', G4 = '#5b5953', G5 = '#343330', VOID = '#0d0d0f';
  const PAL = { ink: INK, paper: PAPER, white: WHITE, dirt: G2, stone: G3, snow: PAPER, wood: G4, wood2: G3, dust: G2, smoke: G3, leaf: G4, bone: PAPER, spark: PAPER, tile: G2 };

  const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  function lineP(ctx, x0, y0, x1, y1, c, thick) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, guard = 0; thick = thick || 1; const off = Math.floor((thick - 1) / 2);
    while (guard++ < 500) {
      R(ctx, x0 - off, y0 - off, thick, thick, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function circleP(ctx, cx, cy, r, c) {
    cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
    for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy))); R(ctx, cx - hw, cy + dy, hw * 2 + 1, 1, c); }
  }
  function ellipseP(ctx, cx, cy, rx, ry, c) {
    cx = Math.round(cx); cy = Math.round(cy); rx = Math.max(0, rx); ry = Math.max(0, ry);
    for (let dy = -ry; dy <= ry; dy++) { const t = 1 - (dy * dy) / ((ry + 0.001) * (ry + 0.001)); const hw = Math.floor(rx * Math.sqrt(Math.max(0, t))); R(ctx, cx - hw, cy + dy, hw * 2 + 1, 1, c); }
  }
  function ringP(ctx, cx, cy, r, thick, c) {
    cx = Math.round(cx); cy = Math.round(cy); const outer = r * r, inner = Math.max(0, r - thick) * (r - thick);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const d = dx * dx + dy * dy; if (d <= outer && d > inner) R(ctx, cx + dx, cy + dy, 1, 1, c); }
  }
  function diamondP(ctx, cx, cy, rx, ry, c) {
    cx = Math.round(cx); cy = Math.round(cy);
    for (let dy = -ry; dy <= ry; dy++) { const hw = Math.floor(rx * (1 - Math.abs(dy) / (ry + 0.001))); R(ctx, cx - hw, cy + dy, hw * 2 + 1, 1, c); }
  }
  function mixHex(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ar = pa >> 16, ag = (pa >> 8) & 255, ab = pa & 255, br = pb >> 16, bg = (pb >> 8) & 255, bb = pb & 255;
    t = Math.max(0, Math.min(1, t));
    const ch = v => ('0' + Math.round(v).toString(16)).slice(-2);
    return '#' + ch(ar + (br - ar) * t) + ch(ag + (bg - ag) * t) + ch(ab + (bb - ab) * t);
  }
  function hash(n) { let x = Math.imul(n ^ (n >>> 15), 2246822519); x = Math.imul(x ^ (x >>> 13), 3266489917); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
  function trand(seed) { let s = (seed >>> 0) || 1; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  function makeCanvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; return cv; }

  // ============================================================ 像素数字
  const GLYPHS = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'], '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'], '8': ['111', '101', '111', '101', '111'],
    '9': ['111', '101', '111', '001', '111'], '+': ['000', '010', '111', '010', '000'], '-': ['000', '000', '111', '000', '000'],
    '!': ['010', '010', '010', '000', '010'], 'x': ['000', '101', '010', '101', '000'], '/': ['001', '001', '010', '100', '100']
  };
  function numWidth(text, scale) { return (text.length * 4 - 1) * scale; }
  function drawNum(ctx, text, x, y, opt) {
    opt = opt || {}; const scale = opt.scale || 1, fill = opt.fill || PAPER, outline = opt.outline === undefined ? INK : opt.outline;
    const w = numWidth(text, scale), h = 5 * scale;
    let ox = opt.align === 'left' ? Math.round(x) : (opt.align === 'right' ? Math.round(x - w) : Math.round(x - w / 2));
    let oy = Math.round(y - h / 2);
    const paint = (color, off) => {
      let cx = ox + off;
      for (const ch of text) {
        const g = GLYPHS[ch]; if (g) for (let r = 0; r < 5; r++) for (let col = 0; col < 3; col++) if (g[r][col] === '1') R(ctx, cx + col * scale, oy + r * scale + off, scale, scale, color);
        cx += 4 * scale;
      }
    };
    if (outline) { paint(outline, -1); paint(outline, 1); paint(outline, -1); paint(outline, 1); }
    paint(outline, 0); // 用轮廓色铺底，再偏移做出描边
    ox -= 1; oy -= 1; paint(outline, 0); ox += 1; oy += 1;
    paint(fill, 0);
    return w;
  }

  // ============================================================ 地块纹理
  function texDirt(c, r) {
    R(c, 0, 0, 16, 16, '#c9c5bb');
    for (let i = 0; i < 8; i++) R(c, Math.floor(r() * 16), Math.floor(r() * 16), 1, 1, i % 2 ? '#a8a59b' : '#dfdcd3');
    for (let i = 0; i < 2; i++) { const x = 1 + Math.floor(r() * 10), y = 2 + Math.floor(r() * 11); R(c, x, y, 3, 1, '#96938a'); R(c, x + 2, y + 1, 2, 1, '#96938a'); }
    if (r() < 0.5) R(c, 3 + Math.floor(r() * 8), 13, 4, 1, '#7d7a72');
  }
  function texStone(c, r) {
    R(c, 0, 0, 16, 16, '#a8a59c');
    for (let i = 0; i < 4; i++) { const x = Math.floor(r() * 13), y = Math.floor(r() * 14); R(c, x, y, 2, 1, '#8d8a82'); R(c, x + 1, y + 1, 2, 1, '#c5c2b8'); }
    let x = 1 + Math.floor(r() * 6), y = 2 + Math.floor(r() * 7);
    R(c, x, y, 2, 1, '#55534e'); R(c, x + 2, y + 1, 2, 1, '#55534e'); R(c, x + 4, y + 1, 1, 2, '#55534e'); R(c, x + 5, y + 3, 2, 1, '#55534e');
    for (let i = 0; i < 3; i++) R(c, Math.floor(r() * 16), Math.floor(r() * 16), 1, 1, '#69675f');
  }
  function texSnow(c, r) {
    R(c, 0, 0, 16, 16, '#f8f6f1');
    for (let x = 0; x < 16; x++) { if ((x + 1) % 2 === 0 && r() < 0.75) R(c, x, 13, 1, 1, '#dedbd3'); if (r() < 0.55) R(c, x, 14, 1, 1, '#d3cfc6'); if (r() < 0.4) R(c, x + (x % 2), 15, 1, 1, '#c4c1b8'); }
    for (let i = 0; i < 4; i++) R(c, Math.floor(r() * 14), 1 + Math.floor(r() * 9), 2, 1, '#ffffff');
    R(c, 3 + Math.floor(r() * 8), 6 + Math.floor(r() * 4), 1, 1, '#9d9a91');
    if (r() < 0.6) { const x = 2 + Math.floor(r() * 10), y = 4 + Math.floor(r() * 6); R(c, x, y, 1, 1, G3); R(c, x - 1, y, 1, 1, G3); R(c, x + 1, y, 1, 1, G3); R(c, x, y - 1, 1, 1, G3); R(c, x, y + 1, 1, 1, G3); }
  }
  function texIce(c, r) {
    R(c, 0, 0, 16, 16, '#cfd3d2');
    for (let k = 1; k < 12; k += 4) for (let i = 0; i < 9; i++) R(c, (k + i) % 16, 14 - i, 1, 1, '#f3f4f0');
    for (let i = 0; i < 3; i++) { const x = 2 + Math.floor(r() * 9), y = 2 + Math.floor(r() * 8); R(c, x, y, 3, 1, '#777773'); R(c, x + 3, y + 1, 2, 1, '#777773'); }
    R(c, 11, 3, 1, 1, '#ffffff'); R(c, 3, 11, 1, 1, '#ffffff');
  }
  function texGrass(c, r) {
    texDirt(c, r);
    for (let x = 0; x < 16; x++) {
      R(c, x, 0, 1, 2, '#5f5d57');
      R(c, x, 2, 1, 1, r() < 0.55 ? '#3e3d39' : '#7a776f');
      if (r() < 0.55) { const h = 1 + Math.floor(r() * 3); R(c, x, 3, 1, h, x % 3 === 0 ? '#33322f' : '#6e6b63'); }
    }
    for (let i = 0; i < 4; i++) R(c, Math.floor(r() * 14), 9 + Math.floor(r() * 5), 2, 1, '#dedbd3');
  }
  function texPlank(c, r) {
    R(c, 0, 0, 16, 16, G1);
    R(c, 0, 0, 16, 1, INK); R(c, 0, 15, 16, 1, INK); R(c, 0, 0, 1, 16, INK); R(c, 15, 0, 1, 16, INK);
    R(c, 7, 1, 2, 14, G3); R(c, 8, 1, 1, 14, '#a8a59b');
    R(c, 2 + Math.floor(r() * 3), 4 + Math.floor(r() * 4), 3, 1, G4); R(c, 11, 7 + Math.floor(r() * 4), 3, 1, G4);
    R(c, 3, 2, 1, 1, INK); R(c, 12, 13, 1, 1, INK); R(c, 3, 13, 1, 1, INK); R(c, 12, 2, 1, 1, INK);
    R(c, 1, 1, 6, 1, '#e8e5dc');
  }
  function texBrick(c, r) {
    R(c, 0, 0, 16, 16, G1);
    R(c, 0, 0, 16, 1, INK); R(c, 0, 15, 16, 1, INK); R(c, 0, 0, 1, 16, INK); R(c, 15, 0, 1, 16, INK);
    R(c, 1, 7, 14, 1, G4); R(c, 7, 1, 1, 6, G4); R(c, 4, 8, 1, 7, G4); R(c, 11, 8, 1, 7, G4);
    R(c, 2, 2, 4, 1, '#e8e5dc'); R(c, 9, 3, 4, 1, '#e8e5dc'); R(c, 6, 10, 4, 1, '#e8e5dc'); R(c, 12, 11, 2, 1, '#e8e5dc');
    if (r() < 0.6) R(c, 2 + Math.floor(r() * 3), 4, 2, 1, G3);
  }
  function texIronOre(c, r) {
    texStone(c, r);
    const chunks = [[2, 3, 4, 3], [9, 2, 4, 4], [6, 9, 5, 4], [11, 11, 3, 3]];
    for (const [x, y, w, h] of chunks) { R(c, x, y, w, h, G4); R(c, x, y + h - 1, w, 1, G5); R(c, x + 1, y + 1, 1, 1, WHITE); R(c, x + w - 1, y + 1, 1, 1, G3); }
    R(c, 3, 4, 1, 1, PAPER);
  }
  function texCrystalOre(c, r) {
    texStone(c, r);
    const crystal = (cx, cy, rx, ry) => { diamondP(c, cx, cy, rx + 1, ry + 1, INK); diamondP(c, cx, cy, rx, ry, PAPER); R(c, cx - Math.max(1, rx - 2), cy - Math.floor(ry / 2), 1, Math.max(2, ry), G2); R(c, cx, cy - ry + 1, 1, 2, WHITE); };
    crystal(5, 6, 2, 4); crystal(11, 9, 2, 5); crystal(7, 12, 1, 2); crystal(12, 3, 1, 2);
    R(c, 2, 12, 1, 1, PAPER); R(c, 14, 7, 1, 1, PAPER);
  }
  function texWallDirt(c, r) {
    R(c, 0, 0, 16, 16, '#4d4b46');
    for (let i = 0; i < 9; i++) { const x = Math.floor(r() * 14), y = Math.floor(r() * 16); R(c, x, y, 2 + Math.floor(r() * 2), 1, i % 2 ? '#403e3a' : '#5b5953'); }
    for (let i = 0; i < 5; i++) R(c, Math.floor(r() * 16), Math.floor(r() * 16), 1, 1, '#66635c');
  }
  function texWallStone(c, r) {
    R(c, 0, 0, 16, 16, '#464541');
    R(c, 0, 0, 16, 1, '#363532'); R(c, 0, 8, 16, 1, '#363532'); R(c, 8, 1, 1, 7, '#363532'); R(c, 3, 9, 1, 7, '#363532'); R(c, 12, 9, 1, 7, '#363532');
    for (let i = 0; i < 4; i++) R(c, 1 + Math.floor(r() * 5) + (i % 2 ? 8 : 0), 2 + Math.floor(r() * 4) + (Math.floor(i / 2) * 8), 2, 1, '#52504b');
    R(c, 10, 11, 1, 1, '#5d5a54'); R(c, 2, 3, 1, 1, '#5d5a54');
  }
  function texWallBrick(c, r) {
    R(c, 0, 0, 16, 16, '#53514c');
    R(c, 0, 0, 16, 1, '#373633'); R(c, 0, 8, 16, 1, '#373633'); R(c, 8, 1, 1, 7, '#373633'); R(c, 4, 9, 1, 7, '#373633'); R(c, 12, 9, 1, 7, '#373633');
    R(c, 2, 2, 4, 1, '#64615b'); R(c, 10, 10, 2, 1, '#64615b');
    if (r() < 0.5) R(c, 11, 4, 2, 1, '#3d3b38');
  }

  function buildWorldArt(seed) {
    const tiles = {}, walls = {}, canopies = {};
    const natural = [T.DIRT, T.GRASS, T.STONE, T.SNOW, T.ICE, T.PLANK, T.BRICK, T.ORE_IRON, T.ORE_CRYSTAL];
    const texFns = {
      [T.DIRT]: texDirt, [T.GRASS]: texGrass, [T.STONE]: texStone, [T.SNOW]: texSnow, [T.ICE]: texIce,
      [T.PLANK]: texPlank, [T.BRICK]: texBrick, [T.ORE_IRON]: texIronOre, [T.ORE_CRYSTAL]: texCrystalOre
    };
    for (const id of natural) {
      tiles[id] = [];
      for (let v = 0; v < 4; v++) {
        const cv = makeCanvas(16, 16), c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
        texFns[id](c, trand(seed ^ (id * 7919) ^ (v * 104729)));
        tiles[id].push(cv);
      }
    }
    walls[1] = [0, 1].map(v => { const cv = makeCanvas(16, 16), c = cv.getContext('2d'); texWallDirt(c, trand(seed ^ 313 ^ v * 77)); return cv; });
    walls[2] = [0, 1].map(v => { const cv = makeCanvas(16, 16), c = cv.getContext('2d'); texWallStone(c, trand(seed ^ 919 ^ v * 91)); return cv; });
    walls[3] = [0, 1].map(v => { const cv = makeCanvas(16, 16), c = cv.getContext('2d'); texWallBrick(c, trand(seed ^ 1213 ^ v * 53)); return cv; });
    for (const kind of ['forest', 'snow', 'swamp']) canopies[kind] = [0, 1, 2].map(v => makeCanopy(kind, v, seed));
    return { tiles, walls, canopies };
  }

  function makeCanopy(kind, variant, seed) {
    const cw = 64, ch = 52, cv = makeCanvas(cw, ch), c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    const r = trand((seed ^ 0xabcde) + variant * 977 + kind.charCodeAt(0) * 37);
    let specs;
    if (kind === 'forest') specs = [[-12, 1, 10], [11, 0, 10], [0, -10, 12], [-5, 8, 10], [7, 9, 9], [-20, 6, 6], [20, 7, 6]];
    else if (kind === 'snow') specs = [[-11, 2, 8], [11, 1, 8], [0, -8, 10], [-4, 9, 8], [7, 9, 7], [-19, 6, 4], [20, 5, 5]];
    else specs = [[-11, -1, 11], [10, -2, 11], [0, -9, 13], [-9, 9, 9], [8, 10, 10], [0, 11, 8], [-19, 6, 6], [20, 7, 6]];
    const ox = 32, oy = 25;
    const jit = specs.map(s => [s[0] + Math.round((r() - .5) * 3), s[1] + Math.round((r() - .5) * 3), s[2] + Math.round((r() - .5) * 2)]);
    const mask = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      for (const s of jit) { const dx = x - ox - s[0], dy = y - oy - s[1]; if (dx * dx + dy * dy <= s[2] * s[2]) { mask[y * cw + x] = 1; break; } }
    }
    const inside = (x, y) => x >= 0 && y >= 0 && x < cw && y < ch && mask[y * cw + x] === 1;
    // 枝干
    lineP(c, 32, 38, 31, 51, INK, 2); lineP(c, 32, 44, 24, 39, INK, 1); lineP(c, 31, 44, 39, 38, INK, 1);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      if (!mask[y * cw + x]) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (kind === 'swamp') {
        let col = INK;
        const dtop = y - oy;
        if (!inside(x, y - 1) && inside(x, y - 2) && (x % 3 !== 0)) col = G4;
        else if (!inside(x, y - 1) && inside(x, y - 3)) col = G3;
        else if (!edge && dtop > 4 && ((x + y + variant) % 7 === 0)) col = G4;
        else if (!edge && dtop > 10 && ((x * 3 + y + variant) % 11 === 0)) col = G3;
        R(c, x, y, 1, 1, col);
      } else if (edge) R(c, x, y, 1, 1, INK);
      else {
        let col = kind === 'snow' ? WHITE : PAPER;
        const dtop = y - oy;
        if (kind === 'snow') {
          if (dtop > 8 && ((x + y) % 3 === 0)) col = G1;
          if (dtop > 13 && ((x + y) % 2 === 0)) col = G2;
        } else {
          if (dtop > 9 && ((x + y + variant) % 3 === 0)) col = G1;
          if (dtop > 14 && ((x + y + variant) % 2 === 0)) col = G2;
          if (dtop < -6 && ((x + variant) % 5 === 0)) col = WHITE;
        }
        R(c, x, y, 1, 1, col);
      }
    }
    if (kind !== 'swamp') {
      // 叶簇纹理与小缺口
      for (let i = 0; i < (kind === 'snow' ? 6 : 12); i++) {
        const x = 10 + Math.floor(r() * 44), y = 12 + Math.floor(r() * 26);
        if (inside(x, y) && inside(x + 1, y) && inside(x + 1, y + 1) && inside(x + 2, y + 1)) { R(c, x, y, 2, 1, INK); R(c, x + 1, y + 1, 2, 1, INK); }
      }
      for (let i = 0; i < 4; i++) {
        const x = 13 + Math.floor(r() * 36), y = 15 + Math.floor(r() * 18);
        if (inside(x, y) && inside(x + 1, y) && inside(x, y + 1) && inside(x + 1, y + 1)) { R(c, x, y, 2, 1, G3); R(c, x + 1, y + 1, 1, 1, G3); }
      }
    }
    if (kind === 'snow') {
      // 枯枝从顶部与边缘探出
      for (let i = 0; i < 5; i++) {
        const x = 14 + Math.floor(r() * 36); let y = -1; for (let k = 0; k < ch; k++) if (mask[k * cw + x]) { y = k; break; }
        if (y > 1) { const len = 3 + Math.floor(r() * 4); lineP(c, x, y, x + (i % 2 ? 2 : -2), y - len, INK, 1); }
      }
      R(c, 20, 47, 1, 3, INK); R(c, 44, 46, 1, 4, INK);
    }
    if (kind === 'swamp') {
      for (let x = 7; x < 58; x += 3 + Math.floor(r() * 3)) {
        let by = -1; for (let y = ch - 1; y >= 0; y--) if (mask[y * cw + x]) { by = y; break; }
        if (by < 0) continue;
        const len = 4 + Math.floor(r() * 15);
        for (let k = 1; k <= len && by + k < ch; k++) { R(c, x, by + k, 1, 1, (k % 5 === 0) ? G3 : INK); if (k % 6 === 3) R(c, x + (k % 2 ? 1 : -1), by + k, 1, 1, G4); }
      }
      for (let i = 0; i < 22; i++) { const x = 9 + Math.floor(r() * 46), y = 9 + Math.floor(r() * 26); if (inside(x, y) && inside(x + 1, y)) R(c, x, y, 1, 1, i % 4 === 0 ? G2 : G4); }
      // 垂挂的白色小果实
      for (let i = 0; i < 5; i++) { const x = 12 + Math.floor(r() * 40), y = 12 + Math.floor(r() * 16); if (inside(x, y) && inside(x, y + 1)) { R(c, x, y, 1, 2, PAPER); R(c, x + 1, y + 1, 1, 1, G2); } }
    }
    return cv;
  }

  // ============================================================ 火焰与场景物件
  function flameP(ctx, cx, baseY, height, t, seed, palette) {
    const wMax = 4; palette = palette || { outer: INK, inner: PAPER, core: G4 };
    for (let row = 0; row < height; row++) {
      const tt = row / height; // 0 bottom
      const wob = Math.round(Math.sin(t * 9 + row * 0.8 + seed) * (0.4 + 1.4 * tt) + Math.sin(t * 4.3 + seed * 2) * (0.4 + tt));
      const w = Math.max(1, Math.round((1 - tt * 0.82) * wMax * (0.9 + 0.25 * Math.sin(t * 7 + seed + row))));
      R(ctx, cx - Math.ceil(w / 2) + wob, baseY - row, w, 1, palette.outer);
    }
    for (let row = 0; row < Math.floor(height * 0.65); row++) {
      const tt = row / (height * 0.65), wob = Math.round(Math.sin(t * 9 + row * 1.05 + seed) * (0.3 + tt) + Math.sin(t * 4.3 + seed * 2));
      const w = Math.max(1, Math.round((1 - tt * 0.8) * 2));
      R(ctx, cx - Math.floor(w / 2) + wob, baseY - 1 - row, w, 1, palette.inner);
    }
    if (height > 10) { R(ctx, cx + Math.round(Math.sin(t * 6 + seed) * 1.5), baseY - 3, 1, 2, palette.core); }
  }
  const Embers = (ctx, cx, baseY, t, seed, h) => {
    for (let i = 0; i < 2; i++) {
      const p = (t * (0.55 + i * 0.17) + i * 0.47 + seed) % 1, x = cx + Math.round(Math.sin((t + i * 2.1 + seed) * 5.2) * (2 + p * 5)), y = baseY - Math.round(p * h);
      if (p < 0.82) R(ctx, x, y, 1, 1, p < 0.3 ? WHITE : (p < 0.6 ? PAPER : G3));
    }
  };

  function drawTorch(ctx, px, py, tx, ty, t) {
    const cx = px + 8, b = py + 16, s = hash(tx * 17 + ty * 31 + 7);
    R(ctx, cx - 1, b - 10, 2, 10, INK); R(ctx, cx - 1, b - 9, 1, 4, G3);
    R(ctx, cx - 2, b - 12, 4, 3, G4); R(ctx, cx - 3, b - 11, 1, 1, INK); R(ctx, cx + 2, b - 11, 1, 1, INK);
    flameP(ctx, cx, b - 12, 8, t * 1.25 + s * 6, s * 9, { outer: INK, inner: PAPER, core: G4 });
    Embers(ctx, cx, b - 20, t, s, 9);
  }
  function drawCampfire(ctx, cx, b, t, tx, ty) {
    const seed = hash(tx * 13 + ty * 7 + 3);
    R(ctx, cx - 9, b - 2, 18, 2, G4); R(ctx, cx - 8, b - 3, 5, 2, INK); R(ctx, cx + 3, b - 3, 5, 2, INK);
    R(ctx, cx - 12, b - 3, 3, 3, G3); R(ctx, cx + 9, b - 3, 3, 3, G3); R(ctx, cx - 10, b - 1, 3, 1, G2); R(ctx, cx + 7, b - 1, 3, 1, G2);
    R(ctx, cx - 8, b - 6, 16, 3, INK); R(ctx, cx - 6, b - 8, 12, 2, G4); R(ctx, cx - 3, b - 6, 6, 1, INK);
    flameP(ctx, cx, b - 7, 17, t * 1.3 + seed * 5, seed * 11, { outer: INK, inner: PAPER, core: G4 });
    flameP(ctx, cx - 5, b - 7, 9, t * 1.5 + seed * 7, seed * 5 + 2, { outer: INK, inner: PAPER, core: G4 });
    flameP(ctx, cx + 6, b - 7, 10, t * 1.45 + seed * 8, seed * 3 + 4, { outer: INK, inner: PAPER, core: G4 });
    Embers(ctx, cx, b - 24, t, seed, 15);
  }
  function drawWorkbench(ctx, cx, b, t) {
    R(ctx, cx - 12, b - 15, 24, 3, INK); R(ctx, cx - 11, b - 14, 22, 1, PAPER);
    R(ctx, cx - 10, b - 12, 2, 12, INK); R(ctx, cx + 8, b - 12, 2, 12, INK);
    R(ctx, cx - 6, b - 9, 12, 5, INK); R(ctx, cx - 5, b - 8, 10, 3, G1); R(ctx, cx - 1, b - 7, 2, 1, INK);
    R(ctx, cx - 9, b - 5, 18, 2, G4); R(ctx, cx - 9, b - 5, 18, 1, INK);
    // 台面上的锯子与锤子
    R(ctx, cx - 8, b - 19, 8, 2, PAPER); R(ctx, cx - 8, b - 21, 1, 2, INK); R(ctx, cx - 8, b - 19, 1, 1, INK); R(ctx, cx - 1, b - 19, 1, 1, INK);
    for (let i = 0; i < 5; i++) R(ctx, cx - 7 + i * 2, b - 18, 1, 1, INK);
    R(ctx, cx + 5, b - 22, 1, 7, INK); R(ctx, cx + 3, b - 23, 5, 2, G4); R(ctx, cx + 3, b - 23, 5, 1, INK);
    // 桌腿之间交叉支撑
    lineP(ctx, cx - 8, b - 9, cx + 8, b - 3, G3, 1);
  }
  function drawFurnace(ctx, cx, b, t, tx, ty) {
    const seed = hash(tx * 29 + ty * 5 + 1);
    R(ctx, cx - 11, b - 18, 22, 18, INK); R(ctx, cx - 9, b - 22, 18, 4, INK); R(ctx, cx - 7, b - 24, 14, 2, G4); R(ctx, cx - 7, b - 24, 14, 1, INK);
    R(ctx, cx - 8, b - 22, 16, 1, G3); R(ctx, cx - 10, b - 13, 20, 1, G4); R(ctx, cx - 10, b - 6, 20, 1, G4);
    R(ctx, cx - 7, b - 18, 3, 2, G4); R(ctx, cx + 5, b - 18, 3, 2, G4);
    R(ctx, cx - 6, b - 15, 12, 14, PAPER); R(ctx, cx - 5, b - 17, 10, 2, PAPER); R(ctx, cx - 4, b - 18, 8, 1, PAPER);
    R(ctx, cx - 6, b - 5, 12, 4, INK);
    flameP(ctx, cx, b - 4, 10, t * 1.25 + seed * 4, seed * 8, { outer: INK, inner: PAPER, core: G4 });
    R(ctx, cx - 10, b - 21, 1, 12, G2); R(ctx, cx + 9, b - 21, 1, 12, G2);
    // 烟囱火花
    for (let i = 0; i < 2; i++) { const p = (t * 0.25 + i * 0.45 + seed) % 1; R(ctx, cx - 9 + Math.round(Math.sin(t * 2 + i * 3) * 3), b - 26 - Math.round(p * 12), 1, 1, p < 0.6 ? G2 : G3); }
    R(ctx, cx - 5, b - 1, 10, 1, G4);
  }
  function drawAnvil(ctx, cx, b) {
    R(ctx, cx - 6, b - 5, 12, 5, G4); R(ctx, cx - 7, b - 5, 14, 1, INK); R(ctx, cx - 5, b - 2, 10, 1, G3); R(ctx, cx - 6, b - 1, 12, 1, INK);
    R(ctx, cx - 10, b - 15, 20, 4, INK); R(ctx, cx - 13, b - 14, 4, 2, INK); R(ctx, cx - 12, b - 16, 2, 1, INK);
    R(ctx, cx - 6, b - 11, 12, 3, INK); R(ctx, cx - 8, b - 8, 16, 3, INK);
    R(ctx, cx - 9, b - 15, 15, 1, G3); R(ctx, cx - 4, b - 10, 7, 1, G4); R(ctx, cx - 6, b - 9, 12, 1, G2);
    // 锤子靠在旁边 + 星火
    R(ctx, cx + 8, b - 14, 1, 9, INK); R(ctx, cx + 6, b - 16, 5, 3, G3); R(ctx, cx + 6, b - 16, 5, 1, INK);
    const p = (Math.sin(ctx._t || 0) + 1) * 0.5; R(ctx, cx - 11, b - 20, 1, 3, PAPER); R(ctx, cx - 12, b - 19, 3, 1, PAPER);
  }
  function drawChest(ctx, cx, b, t) {
    R(ctx, cx - 9, b - 11, 18, 11, INK); R(ctx, cx - 9, b - 14, 18, 3, INK); R(ctx, cx - 8, b - 16, 16, 2, INK);
    R(ctx, cx - 8, b - 13, 16, 1, G4); R(ctx, cx - 8, b - 9, 16, 1, PAPER); R(ctx, cx - 9, b - 8, 2, 8, G4); R(ctx, cx + 7, b - 8, 2, 8, G4);
    R(ctx, cx - 7, b - 15, 5, 1, G3); R(ctx, cx - 1, b - 11, 3, 4, PAPER); R(ctx, cx, b - 10, 1, 2, INK);
    R(ctx, cx - 9, b - 1, 18, 1, G3); R(ctx, cx - 7, b - 6, 4, 1, G4); R(ctx, cx + 3, b - 6, 4, 1, G4);
  }
  function drawLantern(ctx, cx, b, t, tx, ty) {
    const seed = hash(tx * 11 + ty * 17 + 4), bob = Math.round(Math.sin(t * 1.6 + seed * 5) * 0.6);
    R(ctx, cx - 5, b - 3, 10, 3, INK); R(ctx, cx - 3, b - 5, 6, 2, G4); R(ctx, cx - 1, b - 15, 2, 10, INK);
    const ey = b - 21 + bob;
    R(ctx, cx - 2, ey - 8, 4, 2, INK); R(ctx, cx - 1, ey - 9, 2, 1, G3);
    diamondP(ctx, cx, ey, 6, 7, INK); diamondP(ctx, cx, ey, 4, 5, PAPER); diamondP(ctx, cx, ey, 2, 3, INK); R(ctx, cx - 1, ey - 1, 1, 2, WHITE);
    R(ctx, cx - 3, ey - 6, 1, 1, G3); R(ctx, cx + 2, ey + 5, 1, 1, G3);
    const tw = (Math.sin(t * 3.2 + seed * 7) + 1) * 0.5; if (tw > 0.35) { R(ctx, cx - 10, ey - 1, 2, 1, G2); R(ctx, cx + 9, ey, 2, 1, G2); if (tw > 0.65) { R(ctx, cx, ey - 13, 1, 2, PAPER); R(ctx, cx + 1, ey + 11, 1, 1, G2); } }
    R(ctx, cx - 2, b - 14, 4, 1, G4);
  }
  function drawAltar(ctx, cx, b, t, defeated, active) {
    const seed = 3.17;
    R(ctx, cx - 12, b - 3, 24, 3, INK); R(ctx, cx - 9, b - 6, 18, 3, G4); R(ctx, cx - 9, b - 6, 18, 1, INK); R(ctx, cx - 6, b - 11, 12, 5, INK);
    R(ctx, cx - 4, b - 10, 2, 4, G4); R(ctx, cx + 2, b - 10, 2, 4, G4);
    for (let i = 0; i < 4; i++) R(ctx, cx - 5 + i * 3, b - 2, 2, 1, G3);
    // 两侧尖角
    R(ctx, cx - 11, b - 16, 2, 8, INK); R(ctx, cx - 12, b - 19, 2, 4, INK); R(ctx, cx + 9, b - 16, 2, 8, INK); R(ctx, cx + 10, b - 19, 2, 4, INK);
    R(ctx, cx - 11, b - 16, 1, 4, G4); R(ctx, cx + 10, b - 16, 1, 4, G4);
    const ecy = b - 24 + Math.round(Math.sin(t * 1.8) * 1.2);
    if (defeated) {
      ringP(ctx, cx, ecy, 11, 2, G4); R(ctx, cx - 8, ecy, 16, 2, G4); R(ctx, cx - 6, ecy, 12, 1, G3);
      for (let i = 0; i < 3; i++) R(ctx, cx - 7 + i * 6, ecy + 4, 2, 1, INK);
    } else {
      // 旋转的外环刻痕
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + t * 0.35, r = 15 + Math.round(Math.sin(t * 2 + i) * 1.1); R(ctx, cx + Math.round(Math.cos(a) * r), ecy + Math.round(Math.sin(a) * r), i % 2 ? 2 : 1, 1, i % 3 === 0 ? PAPER : G3); }
      ellipseP(ctx, cx, ecy, 12, 10, INK); ellipseP(ctx, cx, ecy, 10, 8, G2); ellipseP(ctx, cx, ecy, 9, 7, PAPER);
      const lookX = Math.round(Math.sin(t * 0.7) * 2), lookY = Math.round(Math.cos(t * 0.9) * 1.2);
      circleP(ctx, cx + lookX, ecy + lookY, 4, INK); R(ctx, cx + lookX - 2, ecy + lookY - 2, 2, 2, PAPER); R(ctx, cx + lookX + 1, ecy + lookY + 1, 1, 1, G3);
      // 上方黑焰
      for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * 0.3 + Math.sin(t * 2 + i) * 0.1; R(ctx, cx + Math.round(Math.cos(a) * (13 + i % 2 * 3)), ecy + Math.round(Math.sin(a) * (12 + i % 2 * 3)), 2, 2, i % 2 ? G4 : INK); }
    }
  }
  function drawWaystone(ctx, cx, b, t, lit, seed) {
    const bob = lit ? Math.round(Math.sin(t * 1.8 + seed) * 1) : 0;
    // 基座
    R(ctx, cx - 12, b - 4, 24, 4, INK); R(ctx, cx - 10, b - 3, 20, 1, G4); R(ctx, cx - 9, b - 7, 18, 3, INK); R(ctx, cx - 8, b - 7, 16, 1, G4);
    // 碑身
    R(ctx, cx - 7, b - 35, 14, 28, INK); R(ctx, cx - 8, b - 32, 16, 25, INK); R(ctx, cx - 5, b - 39, 10, 5, INK); R(ctx, cx - 4, b - 42, 8, 3, INK);
    R(ctx, cx - 6, b - 34, 12, 25, lit ? PAPER : G4); R(ctx, cx - 4, b - 38, 8, 4, lit ? PAPER : G4); R(ctx, cx - 3, b - 40, 6, 2, lit ? WHITE : G3);
    R(ctx, cx - 8, b - 32, 1, 25, lit ? INK : G5); R(ctx, cx + 7, b - 32, 1, 25, lit ? INK : G5);
    R(ctx, cx - 7, b - 8, 14, 1, lit ? INK : G5);
    // 裂纹
    R(ctx, cx + 3, b - 35, 1, 4, lit ? INK : G5); R(ctx, cx + 4, b - 31, 2, 1, lit ? INK : G5); R(ctx, cx + 5, b - 35, 1, 2, lit ? INK : G5);
    // 符文
    const rc = lit ? INK : G2;
    for (let i = 0; i < 4; i++) {
      const y = b - 31 + i * 6;
      if (i % 2 === 0) { R(ctx, cx - 1, y, 3, 1, rc); R(ctx, cx, y - 1, 1, 4, rc); }
      else { R(ctx, cx - 2, y, 2, 2, rc); R(ctx, cx + 1, y + 1, 2, 2, rc); if (i === 1) R(ctx, cx, y - 1, 2, 1, rc); }
    }
    if (lit) {
      // 顶端火焰与漂浮光点
      const fy = b - 46 + bob;
      diamondP(ctx, cx, fy, 5, 7, INK); diamondP(ctx, cx, fy, 3, 5, PAPER); R(ctx, cx - 1, fy - 2, 2, 4, G3);
      for (let i = 0; i < 5; i++) { const p = ((t * 0.35 + i * 0.23 + seed * 0.1) % 1); const px = cx + Math.round(Math.sin(t * 1.6 + i * 2.3) * (9 + i * 2)); const py = b - 14 - Math.round(p * 36); R(ctx, px, py, i % 2 + 1, 1, p < 0.5 ? PAPER : G2); }
      R(ctx, cx - 10, b - 49, 1, 3, PAPER); R(ctx, cx - 11, b - 48, 3, 1, PAPER);
      R(ctx, cx + 8, b - 40, 1, 2, G2);
    } else {
      // 沉睡的轮廓与锁链
      for (let i = 0; i < 3; i++) R(ctx, cx - 9 + i * 6, b - 31, 3, 1, G5);
      R(ctx, cx - 2, b - 44, 4, 1, G3); R(ctx, cx - 4, b - 45, 1, 2, G3); R(ctx, cx + 4, b - 45, 1, 2, G3);
    }
  }
  function drawPlatform(ctx, px, py) {
    R(ctx, px, py + 2, 16, 4, INK); R(ctx, px + 1, py + 2, 14, 1, G3); R(ctx, px, py + 5, 16, 1, G4);
    R(ctx, px + 2, py + 6, 2, 2, INK); R(ctx, px + 3, py + 8, 1, 2, INK); R(ctx, px + 12, py + 6, 2, 2, INK); R(ctx, px + 12, py + 8, 1, 2, INK);
    R(ctx, px + 7, py + 3, 2, 1, PAPER);
  }
  function drawTuft(ctx, px, py, t, tx) {
    const cx = px + 8, b = py + 16, sway = Math.round(Math.sin(t * 1.8 + tx * 0.7) * 1.2);
    R(ctx, cx - 5, b - 4, 1, 4, G4); R(ctx, cx - 4, b - 6, 1, 6, INK); R(ctx, cx - 2, b - 3, 1, 3, G3); R(ctx, cx - 1, b - 8, 1, 8, INK); R(ctx, cx + 1 + sway, b - 7, 1, 7, G4); R(ctx, cx + 3 + sway, b - 9, 1, 9, INK); R(ctx, cx + 5, b - 5, 1, 5, G3); R(ctx, cx + 2 + sway, b - 10, 1, 2, INK); R(ctx, cx - 2, b - 7, 1, 2, G4);
  }
  function drawFlower(ctx, px, py, t, tx) {
    const cx = px + 8, b = py + 16, sway = Math.round(Math.sin(t * 1.6 + tx * 1.1) * 0.9);
    R(ctx, cx, b - 7, 1, 7, INK); R(ctx, cx - 2, b - 4, 2, 2, G4); R(ctx, cx + 1, b - 5, 2, 2, G4);
    const fx = cx + sway, fy = b - 9;
    R(ctx, fx - 1, fy - 2, 3, 5, INK); R(ctx, fx - 2, fy - 1, 5, 3, INK); R(ctx, fx - 1, fy - 1, 3, 3, PAPER); R(ctx, fx, fy, 1, 1, INK);
    R(ctx, fx - 3, fy - 1, 1, 1, G2); R(ctx, fx + 3, fy, 1, 1, G2);
  }
  function drawMushroom(ctx, px, py, tx, ty) {
    const cx = px + 8, b = py + 16, v = hash(tx * 3 + ty * 7);
    R(ctx, cx - 1, b - 4, 2, 4, PAPER); R(ctx, cx - 2, b - 3, 1, 3, G2); R(ctx, cx + 1, b - 2, 1, 2, INK);
    R(ctx, cx - 3, b - 6, 6, 2, INK); R(ctx, cx - 2, b - 7, 4, 1, INK); R(ctx, cx - 4, b - 5, 8, 1, INK);
    if (v > 0.3) R(ctx, cx - 2, b - 6, 1, 1, PAPER); if (v > 0.65) R(ctx, cx + 1, b - 5, 1, 1, G2);
  }
  function drawBush(ctx, px, py, t, tx, ty) {
    const cx = px + 8, b = py + 16, v = hash(tx * 5 + ty * 9 + 2);
    R(ctx, cx - 5, b - 4, 10, 4, INK); circleP(ctx, cx - 4, b - 6, 4, INK); circleP(ctx, cx + 3, b - 7, 5, INK); circleP(ctx, cx, b - 8, 5, INK); circleP(ctx, cx + 6, b - 4, 3, INK);
    // 高光叶片
    R(ctx, cx - 6, b - 8, 2, 1, G3); R(ctx, cx - 1, b - 12, 3, 1, G4); R(ctx, cx + 4, b - 11, 2, 1, G3); R(ctx, cx + 1, b - 5, 3, 1, G4);
    // 白莓
    const ber = [[-4, -8], [2, -10], [5, -6], [-1, -5], [3, -3]];
    for (let i = 0; i < ber.length; i++) { if (v < 0.2 && i === 4) continue; const bx = cx + ber[i][0], by = b + ber[i][1]; R(ctx, bx, by, 2, 2, PAPER); R(ctx, bx + 1, by + 1, 1, 1, G2); R(ctx, bx - 1, by + 1, 1, 1, INK); }
  }
  function drawTreeTile(ctx, px, py, tx, ty, biome, t) {
    if (biome === 'swamp') {
      R(ctx, px + 5, py, 6, 16, INK); R(ctx, px + 6, py, 1, 16, G4);
      const h = hash(tx * 13 + ty * 37);
      if (h > 0.45) { R(ctx, px + 8 + (h > 0.7 ? 1 : 0), py + 3 + Math.floor(h * 7) % 8, 2, 2, G3); }
      if (h < 0.2) { R(ctx, px + 5, py + 6, 1, 4, G3); }
    } else {
      R(ctx, px + 6, py, 4, 16, biome === 'snow' ? G4 : PAPER);
      R(ctx, px + 5, py, 1, 16, INK); R(ctx, px + 10, py, 1, 16, INK);
      if (biome === 'snow') { R(ctx, px + 7, py + 2, 2, 3, G2); } else { R(ctx, px + 8, py, 1, 16, '#e8e5dd'); }
      const h = hash(tx * 11 + ty * 53);
      if (h > 0.35) { R(ctx, px + 7, py + 2 + Math.floor(h * 11) % 10, 2, 2, INK); if (h > 0.65) R(ctx, px + 6 + (h > 0.82 ? 3 : 0), py + 9, 2, 1, INK); }
      if (h < 0.15) R(ctx, px + 8, py + 7, 1, 4, G3);
    }
  }
  function drawTreeRoot(ctx, px, py) {
    R(ctx, px + 4, py + 15, 2, 1, INK); R(ctx, px + 10, py + 15, 2, 1, INK);
  }

  // ============================================================ 角色与生物
  function playerBody(ctx, p, t, ghost) {
    const ink = ghost ? PAPER : INK, face = ghost ? INK : PAPER, mid = ghost ? G2 : G4, hi = ghost ? G3 : G1;
    const walk = p.moving ? Math.sin(p.walkPhase) : 0, bob = p.moving ? (Math.sin(p.walkPhase * 2) > 0.25 ? -1 : 0) : (Math.sin(t * 2.1) > 0.6 ? 1 : 0);
    const airborne = !p.onGround;
    const legA = airborne ? 1 : Math.round(walk * 2.2), legB = airborne ? -1 : -Math.round(walk * 2.2);
    if (ghost) {
      R(ctx, -4, -20, 8, 12, PAPER); R(ctx, -3, -25, 6, 6, PAPER); R(ctx, -7, -25, 14, 2, PAPER); R(ctx, -2, -29, 4, 4, PAPER);
      return;
    }
    // 腿
    R(ctx, -3 + legA, -8, 3, 7, ink); R(ctx, -4 + legA, -2, 4, 2, ink);
    R(ctx, 1 + legB, -8, 3, 7, ink); R(ctx, 1 + legB, -2, 4, 2, ink);
    R(ctx, -3 + legA, -8, 1, 4, mid); R(ctx, 2 + legB, -8, 1, 4, mid);
    // 身后的披风尾
    R(ctx, -6, -14, 3, 6, ink); R(ctx, -8 + Math.round(Math.sin(t * 5 + p.walkPhase) * 1), -12, 2, 4, ink);
    // 围巾飘带（身后，白色）
    const fl = Math.round(Math.sin(t * 6 + p.walkPhase * 0.6) * 1.2);
    R(ctx, -8, -17 + fl, 4, 2, face); R(ctx, -11, -16 - fl, 3, 2, face); R(ctx, -12, -14 - fl, 2, 1, G1); R(ctx, -9, -15 + fl, 3, 1, G3);
    if (p.dashTime > 0) { R(ctx, -13, -17 + fl, 4, 1, face); R(ctx, -16, -16 - fl, 3, 1, G1); R(ctx, -14, -14, 4, 1, PAPER); }
    // 行囊
    R(ctx, -6, -15, 3, 5, G4); R(ctx, -6, -15, 3, 1, ink); R(ctx, -5, -13, 1, 2, face);
    // 披风主体
    for (let i = 0; i < 10; i++) { const w = 8 + Math.floor(i * 0.45); R(ctx, -(w >> 1), -17 + i, w, 1, ink); }
    R(ctx, 2, -16, 1, 7, mid); R(ctx, -2, -15, 1, 5, mid);
    // 肩与腰带
    R(ctx, -5, -17, 10, 2, ink); R(ctx, -4, -10, 8, 1, G3); R(ctx, 1, -10, 2, 2, face);
    R(ctx, -4, -7, 8, 1, ink); R(ctx, -3, -7, 1, 1, G2); R(ctx, 0, -7, 1, 1, G2); R(ctx, 3, -7, 1, 1, G2);
    // 围巾领口
    R(ctx, -4, -18, 8, 2, face); R(ctx, -3, -18, 1, 1, G2); R(ctx, 2, -17, 1, 1, G2);
    // 头
    R(ctx, -4, -25, 8, 7, face); R(ctx, -4, -25, 8, 1, ink); R(ctx, -4, -24, 1, 6, ink); R(ctx, 3, -24, 1, 6, ink); R(ctx, -3, -19, 6, 1, ink);
    R(ctx, -3, -24, 2, 5, ink); R(ctx, -1, -24, 1, 2, ink); // 刘海
    R(ctx, 1, -23, 1, 2, ink); R(ctx, 2, -20, 1, 1, G3); // 眼睛与小嘴
    if (p.hurtTime > 0) R(ctx, 0, -22, 2, 2, G4);
    // 斗笠
    R(ctx, -2, -31, 4, 1, ink); R(ctx, -3, -30, 6, 1, ink); R(ctx, -4, -29, 8, 1, ink); R(ctx, -5, -28, 10, 1, ink);
    R(ctx, -4, -28, 8, 1, face); R(ctx, -1, -29, 2, 1, face);
    R(ctx, -7, -27, 14, 1, ink); R(ctx, -9, -26, 18, 1, ink); R(ctx, -8, -25, 16, 1, ink);
    R(ctx, -8, -25, 3, 1, G4); R(ctx, 5, -25, 3, 1, G4); R(ctx, -1, -31, 2, 1, G3);
  }
  function drawPlayer(ctx, game, camL, camT) {
    const p = game.player, t = game.animTime;
    const sx = Math.round(p.x * 0.5 - camL), sy = Math.round((p.y + p.h / 2) * 0.5 - camT);
    // 残影
    for (const a of p.afterimages) {
      const ax = Math.round(a.x * 0.5 - camL), ay = Math.round((a.y + p.h / 2) * 0.5 - camT);
      ctx.save(); ctx.globalAlpha = Math.max(0, a.life / a.max) * 0.5; ctx.translate(ax, ay); ctx.scale(a.facing, 1); playerBody(ctx, p, t, true); ctx.restore();
    }
    // 水花/水下半透明
    if (p.dead) {
      ctx.save(); ctx.globalAlpha = Math.max(0, game.deathTimer / 1.0); ctx.translate(sx, sy); ctx.scale(-1, 1); ctx.rotate(0); R(ctx, -9, -8, 18, 6, INK); R(ctx, -6, -14, 12, 6, INK); ctx.restore(); ctx.globalAlpha = 1; return;
    }
    if (p.invuln > 0 && p.hurtTime > 0 && Math.floor(t * 22) % 2 === 0) { /* 受击闪烁：仍然绘制，但加亮 */ }
    ctx.save(); ctx.translate(sx, sy); ctx.scale(p.facing, 1);
    // 地面阴影
    ctx.globalAlpha = 0.25; ellipseP(ctx, 0, 1, 8, 2, INK); ctx.globalAlpha = 1;
    if (p.recovery && p.dashTime) {
      ctx.translate(0,-8); ctx.rotate(2*Math.PI*(1-p.dashTime/.32)*p.dashDir*p.facing); ctx.scale(.85,.64); ctx.translate(0,11);
    }
    playerBody(ctx, p, t, false);
    if (p.drink) { R(ctx,5,-17,5,7,'#ffa936'); R(ctx,6,-19,3,3,'#ffe4a0'); }
    if (p.pending) {
      ctx.translate(3,-11); ctx.rotate(-1.5); R(ctx,0,-2,24,4,INK); R(ctx,3,-1,20,2,'#ffca82');
    }
    ctx.restore();
    // 武器与动作（世界逻辑坐标）
    const an = p.attackAnim;
    if (an) {
      const prog = Math.min(1, an.t / an.dur);
      const ox = Math.round(p.x * 0.5 - camL), oy = Math.round((p.y - 4) * 0.5 - camT);
      if (an.mode === 'sword') {
        const reach = Math.round(((an.range || 56) + 8) * 0.5);
        drawPixelSlash(ctx, ox, oy, an.angle, reach, prog, p.facing);
      } else if (an.mode === 'bow') {
        drawPixelBowShot(ctx, ox, oy, an.angle, prog);
      } else if (an.mode === 'staff') {
        drawPixelStaff(ctx, ox, oy, an.angle, prog);
      } else if (an.mode === 'tool') {
        drawPixelTool(ctx, ox, oy, an.angle, prog, an.itemId);
      }
    }
    if (p.invuln > 0 && p.hurtTime > 0.1 && Math.floor(t * 30) % 2 === 0) { ctx.globalAlpha = 0.2; R(ctx, sx - 8, sy - 26, 16, 26, PAPER); ctx.globalAlpha = 1; }
  }
  function drawPixelSlash(ctx, ox, oy, angle, reach, prog, facing) {
    const lead = angle + (prog * 2 - 1) * 1.25;
    const span = 1.15, r0 = reach * 0.45, r1 = reach;
    const x0 = Math.round(ox - r1 - 2), x1 = Math.round(ox + r1 + 2), y0 = Math.round(oy - r1 - 2), y1 = Math.round(oy + r1 + 2);
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const dx = px - ox, dy = py - oy, r = Math.hypot(dx, dy); if (r < r0 - 1 || r > r1 + 1) continue;
      const a = Math.atan2(dy, dx); let da = a - lead; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      if (da > 0.04 || da < -span) continue;
      const edge = (r < r0 + 0.8 || r > r1 - 0.8 || da > -0.08 || da < -span + 0.08);
      const taper = Math.min(1, (-da + 0.15) / 0.55);
      if (r < r0 + 1.7 * taper) continue;
      if (edge || (prog > 0.6 && ((px + py) % 3 === 0))) R(ctx, px, py, 1, 1, INK);
      else if ((px + py) % 5 !== 0) R(ctx, px, py, 1, 1, PAPER);
    }
    // 剑光连接线
    const hx = ox + Math.cos(angle) * (r0 - 3), hy = oy + Math.sin(angle) * (r0 - 3);
    lineP(ctx, hx, hy, ox + Math.cos(lead - 0.5) * r1 * 0.86, oy + Math.sin(lead - 0.5) * r1 * 0.86, INK, 2);
    lineP(ctx, hx, hy, ox + Math.cos(lead - 0.6) * r1 * 0.82, oy + Math.sin(lead - 0.6) * r1 * 0.82, PAPER, 1);
  }
  function drawPixelBowShot(ctx, ox, oy, angle, prog) {
    const ca = Math.cos(angle), sa = Math.sin(angle), nx = -sa, ny = ca; const d = 11 - prog * 3;
    for (let i = -6; i <= 6; i++) { const bend = 4 - Math.abs(i) * 0.45; R(ctx, ox + ca * (d - bend * 0.4) + nx * i, oy + sa * (d - bend * 0.4) + ny * i, 1, 1, INK); }
    lineP(ctx, ox + ca * (d - 3) + nx * 6, oy + sa * (d - 3) + ny * 6, ox + ca * (d - 3) - nx * 6, oy + sa * (d - 3) - ny * 6, G3, 1);
    R(ctx, ox + ca * (d + 2), oy + sa * (d + 2), 2, 2, PAPER); R(ctx, ox + ca * d + 1, oy + sa * d + 1, 1, 1, INK);
  }
  function drawPixelStaff(ctx, ox, oy, angle, prog) {
    const ca = Math.cos(angle), sa = Math.sin(angle), nx = -sa, ny = ca, d = 12;
    lineP(ctx, ox + ca * 3 + nx * 3, oy + sa * 3 + ny * 3, ox + ca * d + nx * 2, oy + sa * d + ny * 2, INK, 2);
    const tx = ox + ca * (d + 3), ty = oy + sa * (d + 3);
    diamondP(ctx, Math.round(tx), Math.round(ty), 4, 4, INK); diamondP(ctx, Math.round(tx), Math.round(ty), 2, 2, PAPER);
    if (prog < 0.7) { R(ctx, Math.round(tx) - 6, Math.round(ty), 2, 1, PAPER); R(ctx, Math.round(tx) + 5, Math.round(ty) - 1, 2, 1, PAPER); R(ctx, Math.round(tx), Math.round(ty) - 6, 1, 2, PAPER); }
  }
  function drawPixelTool(ctx, ox, oy, angle, prog, itemId) {
    const swing = angle + Math.sin(prog * Math.PI) * 0.9 - 0.5;
    const ca = Math.cos(swing), sa = Math.sin(swing), nx = -sa, ny = ca, len = 13;
    const tipX = ox + ca * len, tipY = oy + sa * len;
    lineP(ctx, ox + ca * 3, oy + sa * 3, tipX, tipY, INK, 2); lineP(ctx, ox + ca * 4, oy + sa * 4, tipX, tipY, G3, 1);
    if (itemId === 'wood_axe') { lineP(ctx, tipX - nx * 5, tipY - ny * 5, tipX + nx * 5, tipY + ny * 5, INK, 3); lineP(ctx, tipX - nx * 4, tipY - ny * 4, tipX + nx * 3, tipY + ny * 3, PAPER, 1); }
    else {
      const curve = 3; lineP(ctx, tipX - nx * 6 - ca * 2, tipY - ny * 6 - sa * 2, tipX + ca * 2, tipY + sa * 2, INK, 3); lineP(ctx, tipX - nx * 6, tipY - ny * 6, tipX + ca * 2, tipY + sa * 2, INK, 2);
      lineP(ctx, tipX + nx * 6 + ca * 1, tipY + ny * 6 + sa * 1, tipX + ca * 3, tipY + sa * 3, INK, 3);
      R(ctx, tipX - 1, tipY - 1, 2, 2, PAPER);
    }
    // 命中火花
    if (prog > 0.25 && prog < 0.75) { const bx = tipX + ca * 4, by = tipY + sa * 4; R(ctx, bx - 3, by, 2, 1, PAPER); R(ctx, bx + 2, by - 1, 2, 1, PAPER); R(ctx, bx, by - 3, 1, 2, PAPER); R(ctx, bx, by + 2, 1, 2, PAPER); }
  }

  // 敌人
  function drawEnemy(ctx, e, game, camL, camT) {
    const sx = Math.round(e.x * 0.5 - camL), sy = Math.round(e.y * 0.5 - camT), t = game.animTime;
    const col = e.hurtFlash > 0 ? PAPER : INK, eye = e.hurtFlash > 0 ? INK : PAPER;
    if (e.spawnT > 0) {
      const k = 1 - e.spawnT / 0.75, w = Math.max(2, Math.round(9 * k)), h = Math.max(1, Math.round(5 * k));
      ellipseP(ctx, sx, sy + 5, w, h, INK); for (let i = 0; i < 4; i++) R(ctx, sx - w + Math.floor(hash(e.uid * 13 + i) * w * 2), sy + 1 - Math.floor(k * 5) - i * 2, 2, 2, i % 2 ? G3 : INK);
      return;
    }
    const face = Math.sign(game.player.x - e.x) || 1;
    if (e.type === 'slime') {
      const stretch = e.onGround ? 0 : clamp(-e.vy / 900, 0, 0.3);
      const rx = Math.round(9 - stretch * 4), ry = Math.round(6 + stretch * 5);
      const by = sy + Math.round(3 * (1 - stretch));
      ellipseP(ctx, sx, by + 1, rx, ry, col); ellipseP(ctx, sx - 1, by - 2, Math.max(2, rx - 3), Math.max(1, ry - 2), col);
      R(ctx, sx - rx + 1, by + ry - 1, rx * 2 - 2, 2, col);
      R(ctx, sx - Math.round(rx / 2) - 1 + face, by - 2, 2, 2, eye); R(ctx, sx + Math.round(rx / 2) - 1 + face, by - 2, 2, 2, eye);
      R(ctx, sx - 3 + face, by + 2, 5, 1, eye); R(ctx, sx - 4, by - Math.round(ry / 2), 2, 1, eye);
    } else if (e.type === 'bat' || e.type === 'eyeling') {
      if (e.type === 'eyeling') { drawEyeSprite(ctx, sx, sy, face, eye, col, t, e.uid, true); return; }
      const flap = Math.sin(e.anim * 16) > 0 ? 1 : -1;
      ellipseP(ctx, sx, sy, 4, 5, col); R(ctx, sx - 4, sy - 6, 2, 2, col); R(ctx, sx + 2, sy - 6, 2, 2, col);
      if (flap > 0) { polyRow(ctx, sx - 5, sy - 1, [6, 4, 2], col, -1); polyRow(ctx, sx + 5, sy - 1, [6, 4, 2], col, 1); R(ctx, sx - 9, sy - 3, 3, 1, col); R(ctx, sx + 7, sy - 3, 3, 1, col); }
      else { polyRow(ctx, sx - 5, sy + 1, [6, 4, 2], col, -1); polyRow(ctx, sx + 5, sy + 1, [6, 4, 2], col, 1); R(ctx, sx - 9, sy + 1, 3, 1, col); R(ctx, sx + 7, sy + 1, 3, 1, col); }
      R(ctx, sx - 2, sy - 2, 1, 1, eye); R(ctx, sx + 1, sy - 2, 1, 1, eye);
    } else if (e.type === 'ghoul') {
      const feet = sy + 12, bob = Math.round(Math.sin(t * 2.3 + e.uid) * 1);
      // 斗篷
      for (let i = 0; i < 22; i++) {
        const y = feet - 22 + i + bob, w = 6 + Math.round(Math.sin(Math.min(1, i / 22) * Math.PI * 0.65) * 7);
        R(ctx, sx - (w >> 1) + Math.round(Math.sin(t * 3.4 + i * 0.5) * (i / 22) * 2), y, w, 1, col);
      }
      const hem = [2, 4, 2, 1, 3, 1, 3, 2, 4, 2];
      for (let i = 0; i < 10; i++) R(ctx, sx - 8 + i * 2, feet - 2 + bob + (i % 2), 1, hem[i], col);
      // 兜帽
      ellipseP(ctx, sx, sy - 9 + bob, 6, 7, col); R(ctx, sx - 6, sy - 5 + bob, 12, 3, col);
      // 面具
      R(ctx, sx - 3, sy - 11 + bob, 6, 5, eye); R(ctx, sx - 2, sy - 12 + bob, 4, 1, eye); R(ctx, sx - 2, sy - 7 + bob, 4, 1, eye);
      R(ctx, sx - 2 + face, sy - 9 + bob, 1, 2, col); R(ctx, sx + 1 + face, sy - 9 + bob, 1, 2, col); R(ctx, sx - 1 + face, sy - 6 + bob, 2, 1, G4);
      // 伸出的手
      const reach = 10;
      const ax = sx + face * 4, ay = sy - 1 + bob, bx = sx + face * (8 + reach), by = sy + 3 + Math.round(Math.sin(t * 3 + e.uid) * 1.5);
      lineP(ctx, ax, ay, bx, by, col, 3); R(ctx, bx, by - 1, 2, 2, eye); R(ctx, bx + face, by + 1, 1, 1, eye);
    } else if (e.type === 'skeleton') {
      const feet = sy + 12, bob = Math.round(Math.abs(Math.sin(e.anim * 4)) * -1), walk = Math.sin(e.anim * 5 + e.uid) * 2;
      // 腿骨
      drawBone(ctx, sx - 2, feet - 8 + bob, sx - 3 + Math.round(walk), feet, col, eye, 2);
      drawBone(ctx, sx + 2, feet - 8 + bob, sx + 3 - Math.round(walk), feet, col, eye, 2);
      // 脊柱
      R(ctx, sx - 1, sy - 6 + bob, 2, 11, eye); R(ctx, sx - 2, sy - 6 + bob, 1, 11, col); R(ctx, sx + 1, sy - 6 + bob, 1, 11, col);
      // 肋骨
      for (let i = 0; i < 4; i++) { const y = sy - 5 + bob + i * 2; R(ctx, sx - 4, y, 8, 1, eye); R(ctx, sx - 5, y, 1, 1, col); R(ctx, sx + 4, y, 1, 1, col); R(ctx, sx - 2, y, 1, 1, col); R(ctx, sx + 1, y, 1, 1, col); }
      // 骨盆
      R(ctx, sx - 4, sy + 5 + bob, 8, 2, eye); R(ctx, sx - 5, sy + 5 + bob, 1, 3, col); R(ctx, sx + 4, sy + 5 + bob, 1, 3, col); R(ctx, sx - 1, sy + 6 + bob, 2, 1, col);
      // 手臂
      const armSwing = Math.round(Math.sin(e.anim * 5 + e.uid + 1) * 3);
      drawBone(ctx, sx + face * 4, sy - 5 + bob, sx + face * 8, sy + 2 + bob + armSwing, col, eye, 2);
      drawBone(ctx, sx - face * 4, sy - 5 + bob, sx - face * 7, sy + 2 + bob - armSwing, col, eye, 2);
      // 头骨
      const hy = sy - 13 + bob;
      ellipseP(ctx, sx, hy, 5, 5, col); R(ctx, sx - 4, hy - 4, 8, 7, col); ellipseP(ctx, sx, hy - 1, 4, 4, eye);
      R(ctx, sx - 3, hy - 1, 2, 2, col); R(ctx, sx + 1, hy - 1, 2, 2, col); R(ctx, sx - 1, hy + 1, 1, 1, col);
      R(ctx, sx - 3, hy + 3, 6, 2, eye); R(ctx, sx - 2, hy + 2, 1, 2, col); R(ctx, sx, hy + 2, 1, 2, col); R(ctx, sx + 2, hy + 2, 1, 2, col); R(ctx, sx - 4, hy + 4, 1, 1, col); R(ctx, sx + 3, hy + 4, 1, 1, col);
      if (e.hurtFlash > 0) { R(ctx, sx - 2, hy, 2, 2, INK); R(ctx, sx + 2, hy, 2, 2, INK); }
    } else if (e.type === 'eye') {
      drawEyeSprite(ctx, sx, sy, face, eye, col, t, e.uid, false, e.flash > 0);
    }
  }
  function drawBone(ctx, x0, y0, x1, y1, outline, fill, thick) {
    lineP(ctx, x0, y0, x1, y1, outline, (thick || 2) + 2); lineP(ctx, x0, y0, x1, y1, fill, thick || 2);
    R(ctx, x0 - 1, y0 - 1, 3, 3, fill); R(ctx, x1 - 1, y1 - 1, 3, 3, fill);
  }
  function polyRow(ctx, x, y, widths, col, dir) { for (let i = 0; i < widths.length; i++) R(ctx, x + dir * i, y + i, widths[i], 1, col); }
  function drawEyeSprite(ctx, sx, sy, face, eye, col, t, uid, small, flash) {
    // 触须
    const n = small ? 2 : 3;
    for (let i = 0; i < n; i++) { const x = sx - 4 + i * (small ? 4 : 3), len = small ? 4 : 6; const w = Math.round(Math.sin(t * 4 + i * 1.7 + uid) * 2); lineP(ctx, x, sy + 5, x + w, sy + 5 + len, col, 1); }
    if (small) {
      circleP(ctx, sx, sy, 6, col); circleP(ctx, sx, sy, 5, eye); ellipseP(ctx, sx + face * 2, sy, 2, 3, col); R(ctx, sx + face * 2, sy - 1, 1, 2, eye);
      R(ctx, sx - 3, sy - 3, 2, 1, PAPER);
    } else {
      circleP(ctx, sx, sy, 8, col); circleP(ctx, sx, sy, 6, eye);
      R(ctx, sx - 5, sy - 7, 5, 1, col); R(ctx, sx + 2, sy - 7, 3, 1, col); // 眼睑
      const ix = sx + face * 2 + Math.round(Math.sin(t * 1.7 + uid) * 0.8), iy = sy + Math.round(Math.cos(t * 1.3 + uid) * 0.8);
      circleP(ctx, ix, iy, 3, col); R(ctx, ix - 2, iy - 2, 2, 2, eye); R(ctx, ix + 1, iy + 1, 1, 1, G3);
      if (flash) { R(ctx, sx - 9, sy, 2, 1, PAPER); R(ctx, sx + 8, sy, 2, 1, PAPER); R(ctx, sx, sy - 10, 1, 2, PAPER); R(ctx, sx, sy + 9, 1, 2, PAPER); }
    }
  }
  function drawBoss(ctx, b, game, camL, camT) {
    const sx = Math.round(b.x * 0.5 - camL), sy = Math.round(b.y * 0.5 - camT), t = game.animTime;
    const flash = b.hurtFlash > 0, phase = b.phase || 1;
    const p = game.player, aim = Math.atan2((p.y - 12) - b.y, p.x - b.x);
    // 冲锋残影
    for (const tr of b.trail) { const tx = Math.round(tr.x * 0.5 - camL), ty = Math.round(tr.y * 0.5 - camT); ctx.globalAlpha = Math.max(0, tr.life / tr.max) * 0.5; circleP(ctx, tx, ty, 22, INK); circleP(ctx, tx, ty, 8, G4); ctx.globalAlpha = 1; }
    // 触须
    const tn = phase >= 3 ? 9 : (phase === 2 ? 8 : 6);
    for (let i = 0; i < tn; i++) {
      const base = (i / tn) * Math.PI * 2 + t * 0.2, bx = sx + Math.cos(base) * 18, by = sy + Math.sin(base) * 18;
      const len = (phase >= 2 ? 30 : 25) + Math.sin(t * 2.1 + i) * 5;
      let px0 = bx, py0 = by;
      for (let k = 1; k <= 6; k++) {
        const a = base + Math.sin(t * 1.8 + i * 2.2 + k * 0.7) * 0.55 * (phase >= 2 ? 1.25 : 1);
        const nx = bx + Math.cos(a) * (k / 6) * len, ny = by + Math.sin(a) * (k / 6) * len + Math.sin(t * 3 + i + k) * 2;
        lineP(ctx, px0, py0, nx, ny, flash ? PAPER : INK, k < 3 ? 3 : (k < 5 ? 2 : 1)); px0 = nx; py0 = ny;
      }
      R(ctx, Math.round(px0) - 1, Math.round(py0) - 1, 2, 2, flash ? INK : PAPER);
    }
    // 外圈刻痕 / 光环
    const ringR = phase >= 3 ? 34 : 29, ringInk = flash ? PAPER : INK;
    for (let i = 0; i < (phase >= 3 ? 28 : 20); i++) {
      const a = i / (phase >= 3 ? 28 : 20) * Math.PI * 2 + t * (phase >= 3 ? 1.3 : 0.55);
      const rr = ringR + (i % 2 ? 3 : 0) + Math.round(Math.sin(t * 3 + i) * 1.2);
      R(ctx, sx + Math.round(Math.cos(a) * rr) - 1, sy + Math.round(Math.sin(a) * rr) - 1, i % 3 === 0 ? 3 : 2, 2, i % 4 === 0 ? PAPER : INK);
    }
    ringP(ctx, sx, sy, 26, 2, flash ? PAPER : G4);
    if (phase >= 2) ringP(ctx, sx, sy, 29, 1, flash ? INK : PAPER);
    // 巨眼本体
    const eyeCol = flash ? PAPER : INK, whiteCol = flash ? INK : PAPER;
    circleP(ctx, sx, sy, 24, eyeCol); circleP(ctx, sx, sy, 21, whiteCol);
    // 边缘锯齿 / 睫刺
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 - 0.4 + Math.sin(t * 0.6) * 0.1;
      const x0 = sx + Math.cos(a) * 23, y0 = sy + Math.sin(a) * 23, x1 = sx + Math.cos(a + 0.13) * 28, y1 = sy + Math.sin(a + 0.13) * 28;
      lineP(ctx, x0, y0, x1, y1, eyeCol, 2);
    }
    // 血丝
    lineP(ctx, sx - 19, sy - 8, sx - 12, sy - 10, G2, 1); lineP(ctx, sx - 18, sy - 4, sx - 14, sy - 3, G3, 1); lineP(ctx, sx + 16, sy + 9, sx + 11, sy + 7, G2, 1); lineP(ctx, sx + 14, sy - 11, sx + 9, sy - 9, G3, 1); lineP(ctx, sx - 7, sy + 18, sx - 4, sy + 13, G2, 1);
    if (phase >= 2) { lineP(ctx, sx - 13, sy + 3, sx - 9, sy + 6, INK, 1); lineP(ctx, sx - 9, sy + 6, sx - 12, sy + 9, INK, 1); lineP(ctx, sx + 12, sy - 2, sx + 8, sy + 1, INK, 1); lineP(ctx, sx + 8, sy + 1, sx + 11, sy + 5, INK, 1); }
    // 虹膜
    const dx = p.x - b.x, dy = (p.y - 12) - b.y, dd = Math.hypot(dx, dy) || 1;
    const lookX = Math.round(dx / dd * 6), lookY = Math.round(dy / dd * 6);
    const ix = sx + lookX, iy = sy + lookY, ir = phase >= 3 ? 11 : 10;
    circleP(ctx, ix, iy, ir, eyeCol); ringP(ctx, ix, iy, ir - 1, 2, flash ? INK : G3); circleP(ctx, ix, iy, ir - 3, eyeCol);
    // 竖瞳
    ellipseP(ctx, ix, iy, phase >= 3 ? 2 : 2, Math.round(ir * 0.62), whiteCol);
    R(ctx, ix - 3, iy - 4, 3, 3, flash ? INK : WHITE); R(ctx, ix + 2, iy + 3, 1, 1, G3);
    if (b.state === 'telegraph' || b.state === 'charge') {
      // 高亮瞳孔 + 警戒
      R(ctx, ix - 1, iy - 1, 2, 2, INK);
      R(ctx, sx - 30, sy - 36, 3, 3, PAPER); R(ctx, sx + 27, sy - 34, 3, 3, PAPER); R(ctx, sx - 28, sy + 34, 2, 2, PAPER); R(ctx, sx + 27, sy + 32, 2, 2, PAPER);
    }
    if (phase >= 3) {
      for (let i = 0; i < 5; i++) { const a = t * 1.6 + i * 1.25; R(ctx, sx + Math.round(Math.cos(a) * 31), sy + Math.round(Math.sin(a) * 31), 2, 2, PAPER); }
    }
    if (b.state === 'roar') { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + t * 2; lineP(ctx, sx + Math.cos(a) * 32, sy + Math.sin(a) * 32, sx + Math.cos(a) * 40, sy + Math.sin(a) * 40, PAPER, 2); } }
  }

  // ============================================================ 弹射物
  function drawProjectile(ctx, pr, game, camL, camT) {
    if (pr.delay > 0) return;
    const sx = Math.round(pr.x * 0.5 - camL), sy = Math.round(pr.y * 0.5 - camT), t = game.animTime;
    if (pr.kind === 'arrow') {
      const a = Math.atan2(pr.vy, pr.vx), ca = Math.cos(a), sa = Math.sin(a);
      lineP(ctx, sx - ca * 7, sy - sa * 7, sx + ca * 4, sy + sa * 4, INK, 2); lineP(ctx, sx - ca * 5, sy - sa * 5, sx + ca * 3, sy + sa * 3, PAPER, 1);
      R(ctx, sx + ca * 5 - 1, sy + sa * 5 - 1, 2, 2, INK); R(ctx, sx + ca * 4, sy + sa * 4, 1, 1, PAPER);
      const nx = -sa, ny = ca; R(ctx, sx - ca * 8 + nx * 1, sy - sa * 8 + ny * 1, 1, 1, INK); R(ctx, sx - ca * 8 - nx, sy - sa * 8 - ny, 1, 1, INK);
    } else if (pr.kind === 'orb') {
      if (pr.owner === 'player') {
        const pulse = Math.floor(t * 8) % 2;
        circleP(ctx, sx, sy, 5, INK); circleP(ctx, sx, sy, 4, PAPER); circleP(ctx, sx, sy, 2, INK); R(ctx, sx - 1, sy - 1, 1, 1, WHITE);
        R(ctx, sx - 7 - pulse, sy, 2, 1, PAPER); R(ctx, sx + 6 + pulse, sy - 1, 2, 1, PAPER); R(ctx, sx, sy - 7 - pulse, 1, 2, PAPER); R(ctx, sx - 1, sy + 6 + pulse, 1, 2, PAPER);
      } else {
        const r = Math.max(3, Math.round(pr.r * 0.5));
        circleP(ctx, sx, sy, r + 1, INK); circleP(ctx, sx, sy, r, G4); circleP(ctx, sx, sy, Math.max(1, r - 2), INK);
        R(ctx, sx - 1, sy - 1, 2, 2, PAPER); R(ctx, sx - r - 3, sy + Math.floor(Math.sin(t * 15 + sx) * 1.2), 2, 1, INK);
      }
    } else if (pr.kind === 'wave') {
      // 月牙剑气：逐像素扇环
      const a = Math.atan2(pr.vy, pr.vx), Rr = 12;
      for (let py = -Rr; py <= Rr; py++) for (let px = -Rr; px <= Rr; px++) {
        const ang = Math.atan2(py, px) - a; let da = ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        const rr = Math.hypot(px, py); if (Math.abs(da) > 0.85) continue; const thick = Math.cos(da * 1.45) * 5 + 2.2; const rel = rr - (7 + thick * 0.4);
        if (rr > Rr * 0.45 && Math.abs(rr - 9) < thick) { if (Math.abs(rr - 9) > thick - 1.1 || Math.abs(da) > 0.72 || (px + py) % 3 === 0) R(ctx, sx + px, sy + py, 1, 1, INK); else R(ctx, sx + px, sy + py, 1, 1, PAPER); }
      }
    } else if (pr.kind === 'rain') {
      R(ctx, sx - 1, sy - 7, 3, 11, INK); R(ctx, sx - 2, sy + 2, 5, 3, INK); R(ctx, sx, sy - 5, 1, 6, PAPER); R(ctx, sx - 1, sy + 3, 1, 1, G3);
    }
  }

  // ============================================================ 标题艺术（反色夜景）
  function drawTitleScene(ctx, w, h, t) {
    ctx.imageSmoothingEnabled = false;
    R(ctx, 0, 0, w, h, '#0d0d0f');
    // 星点
    for (let i = 0; i < 80; i++) {
      const x = Math.floor(hash(i * 3 + 11) * w), y = Math.floor(hash(i * 7 + 23) * h * 0.62), tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.4 + hash(i) * 1.1) + i));
      ctx.globalAlpha = tw * 0.8; R(ctx, x, y, hash(i * 5 + 3) > 0.86 ? 2 : 1, hash(i * 5 + 3) > 0.86 ? 2 : 1, i % 4 === 0 ? G1 : '#9f9c94');
    }
    ctx.globalAlpha = 1;
    // 蚀月
    const mx = Math.round(w * 0.56), my = Math.round(h * 0.3), mr = Math.max(28, Math.round(h * 0.16));
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + t * 0.03, rr = mr + 9 + (i % 3) * 4; ctx.globalAlpha = 0.25 + 0.3 * Math.sin(t * 0.8 + i); R(ctx, mx + Math.cos(a) * rr, my + Math.sin(a) * rr, 1 + i % 2, 1 + i % 2, G1); }
    ctx.globalAlpha = 1;
    circleP(ctx, mx, my, mr + 3, '#29292b'); circleP(ctx, mx, my, mr, WHITE); circleP(ctx, mx + Math.round(mr * 0.32), my - Math.round(mr * 0.02), Math.round(mr * 0.94), '#0d0d0f');
    // 月表纹理
    for (let i = 0; i < 18; i++) { const a = Math.PI * 0.55 + hash(i * 5 + 2) * Math.PI * 1.1, rr = hash(i * 11 + 4) * mr * 0.85; const x = Math.round(mx + Math.cos(a) * rr), y = Math.round(my + Math.sin(a) * rr); if (x < mx - mr * 0.2) R(ctx, x, y, 2 + Math.floor(hash(i) * 3), 1 + Math.floor(hash(i + 8) * 2), G1); }
    // 像素云穿过月亮
    for (let i = 0; i < 3; i++) { const cy = Math.round(my - mr * 0.25 + i * 11), cx = Math.round(((t * (3 + i)) + i * 79 + w * 0.15) % (w + 80)) - 40; ctx.globalAlpha = 0.32; R(ctx, cx, cy, 24 + i * 7, 2, G3); R(ctx, cx + 9, cy - 1, 18 + i * 4, 1, G3); R(ctx, cx - 4, cy + 2, 9, 1, G4); ctx.globalAlpha = 1; }
    // 远山三层
    const layers = [{ base: 0.58, amp: 0.11, fill: '#262628', line: '#4c4c4e', p: 0.01, off: 1.2, step: 3 }, { base: 0.68, amp: 0.13, fill: '#171719', line: '#8d8a82', p: 0.018, off: 4.1, step: 1 }, { base: 0.8, amp: 0.1, fill: '#0f0f11', line: G1, p: 0.03, off: 7.4, step: 1 }];
    for (const L of layers) {
      for (let x = 0; x < w; x += 2) {
        const sx = x * 0.018 * (L.base * 10) + t * L.p * 8 + L.off;
        const ridge = 0.5 + 0.28 * Math.sin(sx) + 0.15 * Math.sin(sx * 2.3 + 1.2) + 0.07 * Math.sin(sx * 5.1 + 2.0);
        let top = Math.round(h * L.base - ridge * h * L.amp * 2);
        R(ctx, x, top, 2, h - top, L.fill);
        if (Math.floor(x / 2) % 2 === 0) R(ctx, x, top, 2, 1, L.line);
        if (L.step === 1 && Math.floor(x / 2) % 2 === 0) R(ctx, x, top + 1, 1, 1, L.line);
      }
    }
    // 前景山脊
    const fgY = (x) => Math.round(h * 0.86 + Math.sin(x * 0.025 + 2.4) * h * 0.035 + Math.sin(x * 0.063) * h * 0.013);
    for (let x = 0; x < w; x += 2) { const y = fgY(x); R(ctx, x, y, 2, h - y, '#0a0a0c'); if (Math.floor(x / 2) % 2 === 0) R(ctx, x, y, 2, 1, G3); }
    // 地平线雾带
    for (let i = 0; i < 3; i++) { const y = Math.round(h * (0.8 + i * 0.02)); ctx.globalAlpha = 0.12; R(ctx, 0, y, w, 1, G1); ctx.globalAlpha = 1; }
    // 小树与旅人剪影
    const treeAt = (x, scale) => {
      const base = fgY(x) + 1;
      R(ctx, x, base - 16 * scale, 2 * scale, 16 * scale, '#0a0a0c'); R(ctx, x - 5 * scale, base - 13 * scale, 12 * scale, 3 * scale, '#0a0a0c'); R(ctx, x - 7 * scale, base - 18 * scale, 16 * scale, 5 * scale, '#0a0a0c');
      R(ctx, x - 5 * scale, base - 22 * scale, 12 * scale, 5 * scale, '#0a0a0c'); R(ctx, x - 3 * scale, base - 25 * scale, 8 * scale, 4 * scale, '#0a0a0c');
      R(ctx, x - 3 * scale, base - 22 * scale, 4 * scale, 1 * scale, G4);
    };
    treeAt(Math.round(w * 0.12), 2); treeAt(Math.round(w * 0.82), 2); treeAt(Math.round(w * 0.92), 1); treeAt(Math.round(w * 0.24), 1);
    // 营火与旅人
    const hx = Math.round(w * 0.62), hy = fgY(hx) + 1, sc = 2;
    R(ctx, hx - 12 * sc, hy - 2, 7 * sc, 2, '#0a0a0c');
    // 人
    const px = hx, pb = hy;
    R(ctx, px - 3, pb - 12, 2, 6, WHITE); R(ctx, px + 1, pb - 12, 2, 6, WHITE); R(ctx, px - 2, pb - 10, 4, 1, '#0a0a0c');
    for (let i = 0; i < 11; i++) R(ctx, px - (5 + Math.floor(i * 0.3)) + 2, pb - 23 + i, 10 + Math.floor(i * 0.45), 1, WHITE);
    R(ctx, px - 3, pb - 28, 6, 6, WHITE); R(ctx, px - 1, pb - 10, 1, 1, '#0a0a0c');
    R(ctx, px - 6, pb - 32, 12, 2, WHITE); R(ctx, px - 4, pb - 34, 8, 2, WHITE); R(ctx, px - 1, pb - 35, 2, 1, WHITE);
    // 火
    const fx = hx + 26;
    for (let i = 0; i < 10; i++) { const ww = Math.max(1, Math.round((1 - i / 11) * 5 + Math.sin(t * 7 + i) * 0.9)), wob = Math.round(Math.sin(t * 5 + i * 0.6) * (i / 10) * 2); R(ctx, fx - ww + wob, hy - 2 - i, ww * 2, 1, WHITE); }
    for (let i = 0; i < 5; i++) R(ctx, fx - 1 + Math.round(Math.sin(t * 8 + i) * 1.2), hy - 3 - i, 2, 1, '#0d0d0f');
    for (let i = 0; i < 5; i++) { const p = (t * 0.12 + i * 0.23) % 1; R(ctx, fx + Math.round(Math.sin(t + i * 2) * 9 * p), hy - 4 - Math.round(p * 46), 1 + (i % 2), 1 + (i % 2), i % 2 ? G1 : WHITE); }
    // 飘落的灰烬 / 雪
    for (let i = 0; i < 48; i++) {
      const x = ((hash(i * 3 + 7) * w + t * (3 + hash(i) * 6)) % (w + 8)) - 4, y = ((hash(i * 5 + 9) * h + t * (5 + hash(i + 3) * 9)) % (h + 8)) - 4;
      ctx.globalAlpha = 0.35 + 0.45 * hash(i * 9 + 1); R(ctx, x, y + Math.round(Math.sin(t * 0.8 + i) * 4), 1 + (i % 5 === 0 ? 1 : 0), 1 + (i % 5 === 0 ? 1 : 0), i % 3 === 0 ? G1 : '#d7d4cc');
    }
    ctx.globalAlpha = 1;
  }

  IW.PixelArt = {
    INK, PAPER, WHITE, G1, G2, G3, G4, G5, VOID, PAL, R, lineP, circleP, ellipseP, ringP, diamondP, mixHex, hash, trand, makeCanvas,
    drawNum, numWidth, buildWorldArt, drawTorch, drawCampfire, drawWorkbench, drawFurnace, drawAnvil, drawChest, drawLantern, drawAltar,
    drawWaystone, drawPlatform, drawTuft, drawFlower, drawMushroom, drawBush, drawTreeTile, drawTreeRoot, drawPlayer, drawEnemy, drawBoss,
    drawProjectile, drawTitleScene
  };
})();
