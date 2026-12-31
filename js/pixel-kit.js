/* 墨野 · indexed sprite generator and transactional editor. Coordinates start at (0,0). */
(function () {
  'use strict';
  const format = 'ink-sprite/1';
  const kinds = Object.freeze(['knight', 'sword', 'tree', 'shrine', 'crystal', 'banner', 'gloamling', 'bonecrow', 'thornhound', 'emberwisp', 'bellgolem']);
  const families = Object.freeze({ props: Object.freeze(['knight', 'sword', 'tree', 'shrine', 'crystal', 'banner']), monsters: Object.freeze(['gloamling', 'bonecrow', 'thornhound', 'emberwisp', 'bellgolem']) });
  // Monster palettes stay cohesive across seeds: h/i/j are shade, body and highlight accents.
  const monsterTints = {
    gloamling: ['1b4035 347458 91cf6c', '223b36 39755f 9ed58c'],
    bonecrow: ['202b4a 45608e a5c9e4', '2e294b 5d548c b7b0e1'],
    thornhound: ['4a241f 9b4434 f18d59', '3c2b22 8b5b38 e6b27e'],
    emberwisp: ['5e241e c9532f ffbb62', '5b2c1d c46a2a f4d37e'],
    bellgolem: ['1e4d49 3b8777 98d6ad', '294548 477c88 a4ccd9']
  };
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
    const tint = monsterTints[kind] ? monsterTints[kind][rand(monsterTints[kind].length)] : kind === 'tree' ? ['204636 3e8654 97ca61', '633e35 bc6139 f8b852', '194451 337779 8cc8ad'][rand(3)] : accents[rand(4)];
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
    function oval(cx, cy, rx, ry, c) {
      for (let y = cy - ry; y <= cy + ry; y++) {
        const t = 1 - (y - cy) * (y - cy) / ((ry + 0.5) * (ry + 0.5));
        const w = Math.round(rx * Math.sqrt(Math.max(0, t)));
        line(Math.floor(cx - w), y, Math.ceil(cx + w), y, c);
      }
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
    } else if (kind === 'gloamling') {
      // 墨魇：一双刀耳、骨角、提灯般的黄眼和一口碎牙；弓身蹲伏，尾巴不安分。
      for (const side of [-1, 1]) {
        for (let y = 10; y <= 15; y++) {
          const outer = 1 + Math.round(Math.abs(y - 12) * 0.9);
          const a = side < 0 ? outer : 22, b = side < 0 ? 9 : 31 - outer;
          line(a, y, b, y, y <= 11 ? 'j' : y <= 13 ? 'i' : 'h');
        }
        line(side < 0 ? 3 : 28, 12, side < 0 ? 8 : 23, 11, 'h');
        line(side < 0 ? 4 : 27, 12, side < 0 ? 8 : 23, 14, 'h');
      }
      // crooked ivory horns, one a little longer on some seeds
      line(11, 5, 9, 2, 'e'); line(12, 5, 10, 2, 'd'); line(9, 2, 8 + rand(2), 1, 'g');
      line(20, 5, 22, 2, 'e'); line(19, 5, 21, 2, 'd'); line(22, 2, 23 + rand(2), 1, 'g');
      // tail tucked behind the crouched body
      line(20, 25, 24, 27, 'h'); line(24, 27, 27, 26, 'i'); line(27, 26, 28, 23, 'i'); dot(28, 22, 'g');
      oval(15.5, 12, 8, 7, 'i');
      line(11, 7, 20, 7, 'j'); line(9, 8, 22, 8, 'j'); line(8, 9, 23, 9, 'i');
      line(7, 14, 8, 17, 'h'); line(24, 14, 23, 17, 'h'); line(10, 18, 21, 18, 'h');
      // big lantern eyes, with slit pupils and a single bright catchlight
      for (const ex of [10, 17]) {
        box(ex, 11, 5, 1, 'f'); box(ex, 14, 5, 1, 'f'); box(ex, 12, 1, 2, 'f'); box(ex + 4, 12, 1, 2, 'f');
        box(ex + 1, 12, 3, 2, 'g'); dot(ex + 1, 12, 'e'); dot(ex + 2, 12, 'a'); dot(ex + 2, 13, 'a');
      }
      line(9, 10, 13, 9, 'b'); line(18, 9, 22, 10, 'b');
      dot(15, 14, 'b'); dot(16, 14, 'b'); dot(15, 15, 'f'); dot(16, 15, 'f');
      // a wide, snaggle-toothed grin
      line(10, 16, 21, 16, 'a'); line(9, 17, 22, 17, 'b'); line(10, 18, 21, 18, 'h');
      for (const x of [10, 13, 16, 19, 22]) dot(x, 17, 'e');
      dot(12, 16, 'e'); dot(18, 16, 'e');
      // hunched torso and a ragged, gold-pinned hide
      oval(15.5, 24, 6, 5, 'i');
      line(11, 21, 11, 27, 'h'); line(20, 21, 20, 27, 'h'); line(13, 21, 18, 21, 'j');
      line(12, 25, 19, 25, 'f'); dot(15, 25, 'g'); dot(16, 25, 'g'); line(14, 24, 17, 24, 'h');
      // grasping arms and pale hooked claws
      for (const side of [-1, 1]) {
        const lx = x => side < 0 ? x : 31 - x;
        line(lx(10), 21, lx(7), 24, 'i'); line(lx(9), 22, lx(6), 25, 'h');
        line(lx(7), 24, lx(4), 26, 'i'); line(lx(5), 25, lx(3), 27, 'h');
        dot(lx(3), 26, 'e'); line(lx(3), 26, lx(1), 25, 'e'); line(lx(3), 27, lx(1), 28, 'e');
      }
      // bent legs, splayed feet, tiny ivory toes
      oval(11, 29, 3, 1, 'i'); oval(20, 29, 3, 1, 'i');
      line(9, 28, 12, 28, 'j'); line(19, 28, 22, 28, 'j');
      dot(8, 29, 'e'); dot(23, 29, 'e');
      if (rand(2)) spark(26 + rand(2), 6 + rand(2));
    } else if (kind === 'bonecrow') {
      // 骨鸦：颅骨做面、寒羽为翼、铜喙与垂下的爪，一截不齐的尾羽。
      const wing = [
        'j.............', 'jjj...........', '.jiij.........', '.jiiij........',
        '..jiiib.......', '..jiiicb......', '...jiicbb.....', '...jiiccb.....',
        '....jiiccbb...', '....jhicccb...', '....jhiicccbb.', '.....jhiccccb.',
        '.....jhiiccccb', '......jhicccbb', '.......jhiiccb', '........bhiccb'
      ];
      wing.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') { dot(1 + i, 6 + j, c); dot(30 - i, 6 + j, c); } }));
      // forked tail feathers
      for (const [dx, dy, c] of [[-3, 6, 'j'], [-1, 7, 'i'], [1, 7, 'c'], [3, 6, 'i'], [5, 5, 'b']]) {
        line(15, 24, 15 + dx, 23 + dy, c); dot(15 + dx, 23 + dy, c === 'j' ? 'e' : 'd');
      }
      // small hooked talons below the body
      line(12, 24, 10, 27, 'd'); line(10, 27, 9, 28, 'e'); dot(8, 28, 'e');
      line(19, 24, 21, 27, 'd'); line(21, 27, 22, 28, 'e'); dot(23, 28, 'e');
      oval(15.5, 19, 5, 7, 'c');
      line(11, 16, 11, 23, 'b'); line(13, 15, 18, 15, 'd'); line(13, 18, 17, 18, 'b');
      line(13, 21, 18, 21, 'd'); line(14, 23, 17, 23, 'b');
      for (const x of [12, 14, 17, 19]) dot(x, 20, 'd');
      // a crown of three swept quills behind the skull
      line(12, 8, 10, 4, 'i'); line(10, 4, 9, 3, 'j'); line(13, 7, 12, 3, 'j');
      line(18, 7, 19, 3, 'j'); line(19, 3, 20, 2, 'i'); line(17, 8, 17, 5, 'i');
      // skull, dark sockets, pinpoint eyes
      oval(15.5, 11, 5, 5, 'e');
      line(12, 14, 19, 14, 'd'); line(12, 15, 19, 15, 'c'); line(14, 16, 17, 16, 'd');
      box(12, 10, 3, 2, 'a'); box(17, 10, 3, 2, 'a'); dot(13, 11, 'g'); dot(18, 11, 'g');
      dot(15, 9, 'd'); dot(16, 9, 'd'); dot(15, 13, 'a'); dot(16, 13, 'a');
      // long bronze beak; highlight along its top ridge
      for (let x = 20; x <= 28; x++) {
        const drop = Math.round((x - 20) * 0.32);
        line(x, 13 + drop, x, 15 + drop, x > 26 ? 'f' : 'g');
        dot(x, 13 + drop, 'e'); if (x > 22) dot(x, 15 + drop, 'f');
      }
      line(20, 15, 25, 16, 'f'); dot(28, 16, 'g'); dot(29, 16, 'f');
      // loose down on the wind
      for (let i = 0; i < 2; i++) { const x = 2 + rand(4), y = 22 + rand(5); dot(x, y, 'j'); dot(x + 1, y + 1, 'i'); }
      spark(27 + rand(2), 4 + rand(2));
    } else if (kind === 'thornhound') {
      // 棘犬：侧身奔袭的四足猎犬，背生熔棘，卷尾如箭羽。
      // sweeping tail, lit like a hot coal at its tip
      line(10, 18, 6, 16, 'c'); line(9, 17, 5, 14, 'd'); line(5, 14, 3, 10, 'c'); line(6, 15, 3, 12, 'b');
      line(3, 10, 4, 7, 'i'); line(4, 7, 6, 5, 'j'); line(2, 10, 2, 8, 'h'); line(2, 8, 4, 6, 'i'); line(4, 6, 5, 5, 'g');
      // far legs (in shade) and near legs
      for (const [x, c] of [[13, 'b'], [24, 'b']]) { line(x, 23, x + 1, 28, c); box(x - 1, 28, 4, 2, c); }
      for (const [x, c] of [[8, 'c'], [19, 'c']]) { line(x, 23, x - 1, 28, c); box(x - 3, 28, 5, 2, 'c'); dot(x - 2, 29, 'e'); dot(x + 1, 29, 'e'); }
      // torso, belly shade and a lighter ridge
      oval(14.5, 19, 9, 5, 'c');
      line(7, 22, 21, 22, 'b'); line(9, 16, 19, 16, 'd'); line(11, 15, 17, 15, 'e');
      line(10, 23, 18, 23, 'b'); dot(16, 20, 'b'); dot(17, 21, 'b');
      // haunches
      oval(10, 21, 3, 3, 'd'); line(9, 22, 10, 23, 'b');
      // running hound neck and head
      line(20, 18, 24, 16, 'c'); line(21, 19, 25, 18, 'd'); line(20, 20, 25, 19, 'b');
      oval(24, 16, 5, 4, 'c'); line(21, 14, 26, 13, 'd');
      // pointed ears and ember crest
      stamp(20, 9, '.i..', 'iji.', 'ijj.', '.bb.');
      stamp(24, 10, '.j..', 'jij.', '.ib.');
      line(18, 15, 16, 11, 'h'); line(16, 11, 15, 9, 'i'); line(19, 14, 18, 11, 'j');
      // muzzle, wet nose, bared teeth
      box(26, 16, 5, 3, 'd'); line(25, 19, 30, 19, 'b'); dot(30, 16, 'a'); dot(29, 17, 'a');
      box(26, 19, 4, 1, 'a'); dot(27, 19, 'e'); dot(29, 19, 'e');
      // hot eye and brow
      box(24, 14, 3, 2, 'g'); dot(26, 15, 'a'); dot(24, 14, 'e'); line(23, 13, 26, 12, 'h'); line(23, 14, 23, 16, 'h');
      // furnace spines down the back
      for (let i = 0; i < 4; i++) {
        const x = 10 + i * 3, y = 13 - (i % 2);
        stamp(x, y, '.j.', 'jij', 'ihi');
        if (rand(2)) dot(x + 1, y - 1, 'g');
      }
      // a thin breath of cinder on some seeds
      if (rand(2)) { dot(30, 14, 'g'); dot(31, 12, 'i'); }
    } else if (kind === 'emberwisp') {
      // 烛魇：披着残破兜帽的浮游灯灵，火冠、金眼、胸口一笼不灭的灯芯。
      // side wisps
      line(6, 17, 4, 14, 'h'); line(4, 14, 5, 11, 'i'); line(5, 11, 3, 9, 'j'); line(26, 17, 28, 14, 'h'); line(28, 14, 27, 11, 'i'); line(27, 11, 29, 9, 'j');
      // rising fire crown: hot core at the top, embers at the skirt
      for (let y = 0; y <= 8; y++) {
        const w = Math.max(0, Math.round(y * 0.62 + (y > 2 ? Math.sin(y * 1.9) * 0.5 : 0)));
        const c = y <= 2 ? 'e' : y <= 4 ? 'g' : y <= 6 ? 'j' : y <= 7 ? 'i' : 'h';
        line(15 - w, y, 16 + w, y, c);
        if (y <= 4) dot(15 + (y % 2), y, 'e');
      }
      stamp(9, 5, '..j..', '.jij.', '.ihi.', '..h..'); stamp(20, 4, '..j..', '.jij.', '.ihi.', '..h..');
      // hood and trailing mantle
      oval(15.5, 14, 8, 8, 'b'); oval(15.5, 14, 7, 7, 'c'); line(9, 13, 9, 18, 'h'); line(22, 13, 22, 18, 'h');
      line(8, 19, 23, 19, 'i'); line(9, 20, 22, 20, 'h'); line(11, 21, 20, 21, 'b');
      oval(15.5, 13, 5, 5, 'a'); line(12, 16, 19, 16, 'b');
      // two gold eyes; the left is narrower, giving a lantern-like stare
      box(11, 12, 4, 2, 'g'); box(17, 12, 4, 2, 'g'); dot(12, 13, 'a'); dot(19, 13, 'a'); dot(11, 12, 'e'); dot(17, 12, 'e');
      dot(15, 16, 'g'); dot(16, 16, 'g'); dot(13, 10, 'i'); dot(19, 10, 'i');
      // chest lantern: brass frame, ivory glass, a living wick
      box(11, 21, 10, 6, 'f'); box(12, 22, 8, 4, 'g'); box(13, 23, 6, 2, 'e');
      line(14, 22, 14, 26, 'f'); line(18, 22, 18, 26, 'f'); dot(15, 23, 'l'); dot(16, 24, 'l'); dot(17, 23, 'g');
      line(14, 20, 17, 20, 'g'); line(15, 19, 16, 19, 'e'); box(10, 27, 12, 1, 'f');
      // sleeves, sparks held in little cinder hands
      for (const side of [-1, 1]) {
        const x = side < 0 ? 8 : 23, dx = side * 3;
        line(x, 21, x + dx, 24, 'c'); line(x + side, 22, x + dx, 25, 'h'); dot(x + dx - side, 25, 'j'); dot(x + dx - side, 26, 'g');
      }
      // ragged hanging hem and ember drips
      for (const [x, y, c] of [[10, 27, 'i'], [11, 29, 'h'], [13, 28, 'j'], [14, 29, 'h'], [17, 28, 'j'], [18, 29, 'h'], [20, 27, 'i'], [21, 29, 'h']]) dot(x, y, c);
      dot(8, 6, 'g'); dot(23, 7, 'g'); dot(25, 23, 'g'); dot(6, 24, 'j');
      if (rand(2)) spark(27, 4); else spark(4, 5);
    } else if (kind === 'bellgolem') {
      // 钟傀：石肩铜腹的守钟人，古锈爬上手臂，钟腹裂出一道旧伤。
      // squat legs and squared stone feet
      for (const x of [7, 18]) {
        box(x, 24, 7, 4, 'c'); box(x + 1, 24, 2, 3, 'd'); line(x, 27, x + 6, 27, 'b');
        box(x - 1, 28, 9, 2, 'b'); line(x, 28, x + 6, 28, 'c'); dot(x - 1, 29, 'h'); dot(x + 7, 29, 'h');
      }
      // heavy shoulders and long arms behind the bell
      for (const side of [-1, 1]) {
        const x = side < 0 ? 1 : 24;
        box(x, 13, 7, 6, 'c'); line(x, 13, x + 6, 13, 'd'); line(x, 14, x + 2, 14, 'j');
        line(x + (side < 0 ? 0 : 6), 16, x + (side < 0 ? 0 : 6), 23, 'h'); line(x + (side < 0 ? 1 : 5), 15, x + (side < 0 ? 1 : 5), 22, 'i');
        box(x + 1, 19, 5, 6, 'c'); box(x + (side < 0 ? 1 : 4), 19, 2, 5, 'd');
        box(x, 25, 7, 3, 'b'); line(x, 25, x + 6, 25, 'c'); dot(x + 1, 27, 'h'); dot(x + 5, 27, 'h');
        line(x + 2, 22, x + 4, 22, 'h'); line(x + 2, 23, x + 4, 23, 'h');
      }
      // bell-shaped torso, flaring from neck to skirt
      for (let y = 12; y <= 25; y++) {
        const hw = Math.round(3 + (y - 12) * 0.76);
        line(15 - hw, y, 16 + hw, y, 'c');
        if (hw > 3) { dot(15 - hw, y, 'b'); dot(15 - hw + 1, y, 'b'); dot(16 + hw, y, 'd'); dot(16 + hw - 1, y, 'h'); }
      }
      // verdigris bands and rivets
      line(10, 16, 21, 16, 'i'); line(11, 17, 20, 17, 'h');
      line(7, 21, 24, 21, 'h'); line(8, 22, 23, 22, 'i');
      for (const x of [8, 12, 19, 23]) dot(x, 21, 'j');
      line(5, 24, 26, 24, 'g'); line(5, 25, 26, 25, 'f'); for (const x of [7, 11, 15, 20, 24]) dot(x, 24, 'e');
      for (const x of [9, 13, 18, 22]) line(x, 18, x + 1, 19, 'j');
      // a long crack across the bell chest
      line(18, 18, 17, 20, 'a'); line(17, 20, 19, 22, 'a'); line(19, 22, 18, 23, 'a');
      if (rand(2)) { line(12, 18, 13, 19, 'h'); line(13, 19, 12, 20, 'a'); } else { line(9, 18, 10, 20, 'h'); dot(12, 19, 'b'); }
      // the clapper-heart glowing behind a small barred opening
      box(13, 18, 5, 3, 'a'); box(14, 18, 3, 2, 'g'); dot(15, 18, 'e'); dot(15, 19, 'l');
      // head: a squat stone crown with cold green eyes
      line(13, 5, 18, 5, 'd'); line(12, 6, 19, 6, 'd'); box(12, 7, 8, 5, 'c'); box(12, 11, 8, 1, 'b');
      line(13, 7, 14, 7, 'j'); line(17, 7, 18, 7, 'j'); dot(12, 6, 'i'); dot(19, 6, 'i');
      box(13, 9, 2, 1, 'g'); box(18, 9, 2, 1, 'g'); dot(13, 9, 'e'); dot(18, 9, 'e'); dot(15, 10, 'b'); dot(16, 10, 'b');
      // a tiny censer-bell finial, with brass feet
      line(15, 2, 16, 2, 'e'); line(14, 3, 17, 3, 'g'); line(13, 4, 18, 4, 'f'); dot(15, 3, 'e'); dot(16, 4, 'e');
      line(14, 11, 17, 11, 'g'); box(15, 11, 2, 1, 'e');
      // frost-moss on the left shoulder and scuffs on the feet
      for (const [x, y] of [[3, 14], [4, 15], [5, 14], [26, 14], [25, 15], [23, 20], [2, 24], [9, 28], [20, 27]]) dot(x, y, 'j');
      if (rand(2)) { dot(4, 4, 'g'); dot(6, 3, 'j'); } else { dot(27, 7, 'j'); dot(26, 9, 'g'); }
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
  const api = Object.freeze({ kinds, families, generate, validate, edit });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PixelKit = api;
})();
