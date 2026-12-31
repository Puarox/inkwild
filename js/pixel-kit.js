/* 墨野 · indexed sprite generator and transactional editor. Coordinates start at (0,0). */
(function () {
  'use strict';
  const format = 'ink-sprite/1';
  const kinds = Object.freeze(['knight', 'sword', 'tree', 'shrine', 'crystal', 'banner']);
  const size = n => Number.isInteger(n) && n >= 1 && n <= 96;
  const record = v => v && typeof v === 'object' && !Array.isArray(v);
  function check(ok, reason) { if (!ok) throw new Error(`PixelKit: ${reason}`); }
  function swatch(key, value) {
    check(typeof key === 'string' && key.length === 1 && key !== '.', 'invalid palette key');
    check(typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value), 'expected #rrggbb');
  }
  function validate(doc) {
    check(record(doc) && doc.format === format, 'expected ink-sprite/1');
    const { rows, palette } = doc;
    check(record(palette), 'expected palette object');
    for (const [k, v] of Object.entries(palette)) swatch(k, v);
    check(Array.isArray(rows) && size(rows.length) && size(rows[0]?.length), 'expected 1–96 pixels per axis');
    for (const row of rows) {
      check(typeof row === 'string' && row.length === rows[0].length, 'unequal or missing row');
      for (const c of row) check(c === '.' || Object.hasOwn(palette, c), `unknown color ${c}`);
    }
    return doc;
  }

  // Integer line rasterization includes both endpoints, also for steep or reversed strokes.
  function stroke(put, x, y, u, v, c) {
    const dx = Math.abs(u - x), dy = -Math.abs(v - y);
    let error = dx + dy;
    while (true) {
      put(x, y, c);
      if (x === u && y === v) break;
      const twice = error * 2;
      if (twice >= dy) { error += dy; x += x < u ? 1 : -1; }
      if (twice <= dx) { error += dx; y += y < v ? 1 : -1; }
    }
  }
  function edit(doc, ops) {
    validate(doc);
    check(Array.isArray(ops), 'expected operation list');
    const palette = { ...doc.palette }, grid = doc.rows.map(row => row.split(''));
    const w = grid[0].length, h = grid.length;
    const put = (x, y, c) => { grid[y][x] = c; };
    const inside = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < w && y < h;
    for (const step of ops) {
      check(record(step), 'invalid operation');
      const { op, x, y, x2, y2, color, axis, key, value } = step;
      if (op === 'palette') { swatch(key, value); palette[key] = value; continue; }
      if (op === 'mirror') {
        check(axis === 'x' || axis === 'y', 'invalid axis');
        if (axis === 'x') grid.forEach(row => row.reverse()); else grid.reverse();
        continue;
      }
      check(inside(x, y), 'point out of bounds');
      check(typeof color === 'string' && (color === '.' || Object.hasOwn(palette, color)), 'unknown color');
      switch (op) {
        case 'pixel': put(x, y, color); break;
        case 'rect':
          check(size(step.w) && size(step.h) && inside(x + step.w - 1, y + step.h - 1), 'invalid rectangle');
          for (let j = y; j < y + step.h; j++) grid[j].fill(color, x, x + step.w);
          break;
        case 'line':
          check(inside(x2, y2), 'line out of bounds');
          stroke(put, x, y, x2, y2, color);
          break;
        case 'fill': {
          const from = grid[y][x];
          if (from === color) break;
          const stack = [[x, y]];
          while (stack.length) {
            const [i, j] = stack.pop();
            if (grid[j]?.[i] !== from) continue;
            put(i, j, color);
            stack.push([i-1,j], [i+1,j], [i,j-1], [i,j+1]);
          }
          break;
        }
        default: throw new Error(`PixelKit: unknown operation ${op}`);
      }
    }
    return { ...doc, palette, rows: grid.map(row => row.join('')) };
  }

  function generate({ kind = 'knight', seed = 1, width = 32, height = 32, palette: custom = {} } = {}) {
    check(kinds.includes(kind), 'unknown kind');
    check(size(width) && size(height), 'invalid dimensions');
    check(typeof seed === 'string' || Number.isFinite(seed), 'expected string or numeric seed');
    check(record(custom) || Array.isArray(custom), 'invalid palette');
    let state = 2166136261;
    for (const ch of String(seed)) state = Math.imul(state ^ ch.codePointAt(0), 16777619);
    const rand = n => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor(state / 4294967296 * n);
    };
    // a–e: ink and silver, f–g: brass, h–j: enamel, k–l: luminous inlay.
    const accents = ['793048 c94a51 ff8c67', '244a58 298d83 82dcac', '503260 98508a f59596', '304077 4778af 84cfea'];
    const tint = kind === 'tree' ? ['204636 3e8654 97ca61', '633e35 bc6139 f8b852', '194451 337779 8cc8ad'][rand(3)] : accents[rand(4)];
    const colors = `161627 34344b 64708a b2c3cf fff3d6 b5723f ffd16d ${tint} 2cb9b1 a5ffe1`.split(' ');
    const keys = 'abcdefghijkl';
    const palette = Object.fromEntries(colors.map((v, i) => [keys[i], '#' + v]));
    for (const [k, value] of Object.entries(custom)) {
      const key = Array.isArray(custom) ? keys[k] : k;
      swatch(key, value);
      palette[key] = value;
    }
    const grid = Array.from({ length: 32 }, () => Array(32).fill('.'));
    const dot = (x, y, c) => { if (grid[y]?.[x] !== undefined) grid[y][x] = c; };
    const line = (...args) => stroke(dot, ...args);
    function box(x, y, w, h, c) {
      for (let j = y; j < y+h; j++) line(x, j, x+w-1, j, c);
    }
    function stamp(x, y, ...rows) {
      rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') dot(x+i, y+j, c); }));
    }
    const spark = (x, y) => stamp(x-1, y-1, '.g.', 'geg', '.g.');
    const gem = (x, y) => stamp(x-2, y-2, '..g..', '.glf.', 'glkkf', '.fkf.', '..f..');
    if (kind === 'knight') {
      // Wind-swept plume, layered gorget and a kite shield with an enamel boss.
      const tip = 2 + rand(5);
      for (let x = tip; x < 17; x++) {
        const y = 2 + Math.round((x-11)**2 / 13);
        box(x, y, 1, 3 + rand(2), 'h'); box(x, y, 1, 2, 'i'); dot(x, y, 'j');
      }
      for (let y = 16; y <= 27; y++) {
        const left = 9 - Math.floor((y-16)*0.6);
        line(left,y,18,y,'h'); line(left,y,left+2,y,'i'); dot(left,y,'j');
      }
      stamp(9, 17, '..abddddccb', '.acdedddccbb', '.abcdddccbbb', '..abbccbbba', '..agfffffga', '..abjgiihba', '..bciiiihcb', '..cdbhhhbcb', '.adcbbaabcdc', '.acbba..abcb', 'aaddba..abdda', 'bbbbba..abbbb');
      stamp(8, 6, '.....fggf', '...bdddcccb', '..cdeeddcccb', '.cdeedddccbbb', '.cdddddccccbb', '.cddcbbbaaaab', '.bccaaaaallab', '.bcdaaaaaaaab', '..bcddddccccb', '...bcccacabcb', '...ahbbbabab', '..ijjiiiiihh', '.ihhhhiihhh');
      if (rand(2)) stamp(16,7,'g','g','g','g','f','f','f','g');
      else stamp(10,10,'gfff','fgf','.f');
      const sx = 25 + rand(2);
      box(sx,10+rand(5),2,11,'c'); line(sx,12,sx,20,'e');
      stamp(sx-2,19,'g...g','fgggf','..f..','.dcb.','.cbb.','..g..');
      stamp(5,18,'...ggg','gggiiiggf','gjiihiihf','gjiihiihf','gjiihiihf','fjiihiihf','.giihiif.','.fihhhhf.','..fihhf..','...fgf...');
      if (rand(2)) gem(9,22); else stamp(7,19,'..g..','..g..','ggggg','.fgf.','..g..','..g..');
    } else if (kind === 'sword') {
      const radius = 2 + rand(2), end = 26 + rand(4);
      for (let x = 4; x < 12; x++) {
        const y = 31-x;
        line(x-1,y-1,x+1,y+1,'h'); dot(x,y,x%2 ? 'f':'i');
      }
      for (let x = 11; x <= end; x++) {
        const y = 31-x, r = Math.min(radius, end-x);
        line(x-r,y-r,x+r,y+r,'c'); line(x-r,y-r,x,y,'d'); dot(x-r,y-r,'e');
        if (r > 1) dot(x,y,'b');
      }
      for (let x = 14 + rand(3); x < end-2; x += 3) dot(x,31-x,'l');
      const reach = 4 + rand(3);
      for (let i = -reach; i <= reach; i++) {
        const bend = Math.max(0, Math.abs(i)-3);
        stamp(10+i+bend,19+i-bend,'.g.','ggf','.f.');
      }
      gem(11,20); gem(4,27); spark(16+rand(6),5+rand(3)); spark(24,16+rand(5));
    } else if (kind === 'tree') {
      const lean = rand(5)-2;
      for (let y = 12; y <= 28; y++) {
        const x = 15 + Math.round(lean*(28-y)/13), r = 2 + Math.max(0,y-25);
        line(x-r,y,x+r,y,'b'); line(x-r,y,x-1,y,'f'); dot(x-r,y,'g');
      }
      for (const side of [-1,1]) {
        for (let i = 0; i < 3; i++) line(15,21+i,15+side*9,12+i,i ? 'b':'f');
        line(15,25,15+side*8,29,'b'); line(15,24,15+side*7,28,'f');
      }
      for (const [cx,cy,r] of [[8,14,6],[23,14,6],[15,15,6],[10,10,6],[21,10,6],[15,7,6]]) {
        const x = cx + rand(3)-1, y = cy + rand(2);
        for (let i = -r; i <= r; i++) {
          const span = Math.round(Math.sqrt(r*r-i*i)*0.8), t = y-span+rand(2);
          line(x+i,t,x+i,y+span+rand(2),'h');
          line(x+i,t,x+i,y+rand(3)-1,'i');
          if (i < 3) line(x+i,t,x+i,t+rand(3),'j');
        }
        stamp(x-3,y-1,'.j.j','j.j.');
        if (rand(2)) stamp(x+1,y+1,'.h','gi','f');
      }
      for (const x of [5,21]) stamp(x,27,'j..j','.ii.j','hhihh');
    } else if (kind === 'shrine') {
      const roof = 8+rand(3);
      for (const x of [6,22]) {
        box(x,roof,4,27-roof,'h'); box(x,roof,2,26-roof,'i');
        line(x,roof,x,24,'j'); box(x,14,4,1,'g');
        stamp(x-1,24,'ggffgf','.cccc.','cdddcb','bbbbbb');
      }
      box(4,13,24,2,'b'); line(4,13,27,13,'f');
      for (let x=2; x<30; x++) {
        const d = Math.min(x-2,29-x), y = roof - Math.max(0,3-d) - Math.max(0, d-8);
        line(x,y,x,roof+Math.min(2,d),'b'); dot(x,y,'d'); dot(x,y+1,'c');
        if (d>1) dot(x,roof+2,'f');
      }
      gem(15,roof-2);
      for (const x of [4,27]) {
        const y = 16+rand(3);
        line(x,14,x,y,'f'); stamp(x-1,y,'bbb','igi','jgj','igi','bbb','.f.','.i.');
      }
      box(11,26,10,2,'c'); line(11,26,20,26,'d');
      box(3,28,26,2,'b'); line(3,28,28,28,'c'); line(6,28,15,28,'d');
      gem(15,19+rand(3)); dot(18,17,'l'); dot(13,23,'k');
    } else if (kind === 'crystal') {
      for (const [cx,top,r,slope] of [[15,2+rand(4),6,rand(5)-2],[9,10+rand(6),4,-4],[21,11+rand(5),4,4]]) {
        for (let y=top; y<=26; y++) {
          const x = cx+Math.round(slope*(26-y)/(26-top));
          const span = Math.min(r,Math.floor((y-top)*0.8),28-y);
          const seam = x+Math.round(span*(y-top)/(26-top))-1;
          line(x-span,y,x+span,y,'h');
          line(x-span,y,Math.min(x+span,seam+1),y,y-top < r ? 'j':'i');
          dot(x-span,y,'j'); dot(Math.max(x-span,seam),y,y-top < r+2 ? 'e':'l');
          if (span === r) dot(x+span,y,'b');
        }
      }
      stamp(4,26,'..cccb...cdccbb.cccb','bcdddccbcdcccbccddcbbbc','bbccbbbbcbbccbbbbccbbbbb');
      spark(5+rand(4),5+rand(4)); spark(24+rand(3),5+rand(4));
    } else {
      const wave = rand(6), tail = 2+rand(5);
      box(5,5,3,25,'b'); line(5,5,5,29,'f'); line(6,5,6,27,'g'); gem(6,4);
      for (let x=8; x<=28; x++) {
        const y = 7+Math.round(Math.sin((x+wave)*0.35)*2);
        const fold = x+wave, notch = Math.max(0,x-28+tail);
        line(x,y,x,y+14,fold%18 < 6 ? 'h':'i');
        line(x,y+1,x,y+2,fold%18 < 6 ? 'i':'j');
        if (notch) line(x,y+8-notch,x,y+6+notch,'.');
        dot(x,y,'g'); dot(x,y+14,'f'); dot(x,y+13,'g');
      }
      const cy = 14+Math.round(Math.sin((17+wave)*0.35)*2);
      for (let i=-4; i<=4; i++) {
        dot(17+i,cy-4+Math.abs(i),'g'); dot(17+i,cy+4-Math.abs(i),'g');
      }
      if (rand(2)) gem(17,cy); else spark(17,cy);
      for (const y of [7,19,26]) line(4,y,8,y,'f');
    }
    // Outline only exposed edges, never let the outline grow into a second pass.
    const art = grid.map((row,y) => row.map((c,x) => {
      if (c !== '.') return c;
      const neighbors = [row[x-1],row[x+1],grid[y-1]?.[x],grid[y+1]?.[x]];
      return neighbors.some(v => v && v !== '.') ? 'a' : '.';
    }));
    const sample = (i,n) => Math.floor((i+0.5)*32/n);
    const rows = Array.from({ length: height }, (_,y) => Array.from({ length: width }, (_,x) =>
      art[sample(y,height)][sample(x,width)]).join(''));
    return validate({ format, kind, seed, palette, rows });
  }
  const api = Object.freeze({ kinds, generate, validate, edit });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PixelKit = api;
})();
