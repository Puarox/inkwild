/* 墨野 INKWILD — 程序化物品图标，全部由 Canvas 绘制，无外部素材 */
(function () {
  'use strict';
  const IW = window.IW;
  const INK = '#121212', PAPER = '#f6f4ee', GRAY = '#a9a69d', MID = '#727068';
  const cache = {};

  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke !== null) { ctx.strokeStyle = stroke || INK; ctx.lineWidth = lw || 1.8; ctx.stroke(); }
  }
  function rect(ctx, x, y, w, h, fill, stroke, lw, r) {
    ctx.beginPath();
    if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke !== null) { ctx.strokeStyle = stroke || INK; ctx.lineWidth = lw || 1.8; ctx.stroke(); }
  }
  function line(ctx, x1, y1, x2, y2, lw, color) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = color || INK; ctx.lineWidth = lw || 1.8; ctx.lineCap = 'round'; ctx.stroke();
  }
  function dot(ctx, x, y, r, fill, stroke) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
  }
  function star(ctx, x, y, r) {
    line(ctx, x - r, y, x + r, y, 1.5); line(ctx, x, y - r, x, y + r, 1.5);
  }
  function blockBase(ctx, fill, jag) {
    // 不规则方块底：右上缺角，墨线描边
    poly(ctx, jag
      ? [[5, 10], [9, 6], [22, 5], [27, 9], [27, 26], [23, 29], [7, 28], [5, 23]]
      : [[4, 8], [8, 4], [23, 4], [28, 9], [28, 23], [24, 28], [8, 28], [4, 23]], fill);
  }

  const draw = {
    dirt(ctx) {
      blockBase(ctx, PAPER);
      dot(ctx, 10, 13, 1.5, INK); dot(ctx, 20, 11, 1.1, INK); dot(ctx, 16, 21, 1.8, INK);
      dot(ctx, 8, 22, 1.1, INK); dot(ctx, 23, 23, 1.4, MID);
      line(ctx, 11, 17, 14, 17, 1.4); line(ctx, 18, 17, 21, 16, 1.4);
    },
    stone(ctx) {
      blockBase(ctx, '#d9d6ce', true);
      poly(ctx, [[15, 6], [19, 12], [16, 17], [21, 24], [17, 27], [13, 20], [15, 16], [12, 11]], INK, null);
      line(ctx, 6, 17, 10, 15, 1.4); line(ctx, 23, 8, 26, 12, 1.4); dot(ctx, 10, 23, 1.2, MID);
    },
    snow(ctx) {
      blockBase(ctx, '#fbfaf6');
      star(ctx, 15, 15, 4); dot(ctx, 8, 20, 1.1, INK); dot(ctx, 23, 11, 1.1, INK); star(ctx, 22, 22, 2.2);
      line(ctx, 4, 24, 10, 28, 2.2, '#c8c5bc'); line(ctx, 22, 4, 28, 8, 2.2, '#c8c5bc');
    },
    wood(ctx) {
      blockBase(ctx, PAPER);
      line(ctx, 11, 6, 11, 27, 1.5); line(ctx, 20, 5, 20, 27, 1.5);
      line(ctx, 14, 11, 17, 11, 1.2); line(ctx, 14, 21, 17, 20, 1.2); dot(ctx, 24, 15, 1.1, INK);
      line(ctx, 6, 19, 9, 19, 1.2);
    },
    stone_brick(ctx) {
      blockBase(ctx, '#d2cfc6');
      line(ctx, 4, 12, 28, 12, 1.5); line(ctx, 4, 20, 28, 20, 1.5);
      line(ctx, 12, 5, 12, 12, 1.5); line(ctx, 20, 12, 20, 20, 1.5); line(ctx, 11, 20, 11, 28, 1.5);
      line(ctx, 23, 20, 23, 28, 1.5); line(ctx, 4, 24, 10, 24, 1.2);
    },
    platform(ctx) {
      rect(ctx, 3, 11, 26, 5, INK, INK, 1.6, 1);
      rect(ctx, 7, 16, 3.5, 11, INK, null); rect(ctx, 21.5, 16, 3.5, 11, INK, null);
      line(ctx, 5, 17, 12, 23, 1.6); line(ctx, 27, 17, 20, 23, 1.6);
      line(ctx, 10, 9, 22, 9, 1.1, MID);
    },
    torch(ctx) {
      line(ctx, 15.5, 17, 13, 29, 3.4, INK); line(ctx, 14.5, 20, 14, 24, 1.2, PAPER);
      poly(ctx, [[15, 4], [19, 9], [22, 13], [20, 18], [15, 19], [11, 17], [10, 12], [13, 8]], INK);
      poly(ctx, [[15, 10], [18, 13], [17, 16], [14, 16], [13, 13]], PAPER, null);
      dot(ctx, 23, 6, 1.2, INK); dot(ctx, 9, 7, 1, MID); line(ctx, 12, 4, 14, 2.5, 1.4, INK);
    },
    campfire(ctx) {
      line(ctx, 6, 25, 25, 16, 4.2, INK); line(ctx, 8, 16, 27, 26, 4.2, INK);
      line(ctx, 9, 23, 23, 17, 1.2, PAPER); line(ctx, 11, 18, 25, 25, 1.2, PAPER);
      poly(ctx, [[16, 3], [21, 8], [24, 13], [22, 18], [16, 19], [11, 18], [8, 14], [9, 9], [12, 10], [14, 7]], INK);
      poly(ctx, [[16, 10], [19, 13], [18, 16], [15, 17], [13, 14], [14, 12]], PAPER, null);
      star(ctx, 25, 8, 2.4); dot(ctx, 7, 10, 1.3, INK);
    },
    workbench(ctx) {
      rect(ctx, 3, 12, 26, 4, INK, INK, 1.6, 1);
      rect(ctx, 6, 16, 3.5, 13, INK, null); rect(ctx, 22.5, 16, 3.5, 13, INK, null);
      line(ctx, 9, 26, 22, 21, 1.8); line(ctx, 23, 26, 10, 21, 1.8);
      // 台面上的小锯子
      line(ctx, 8, 9, 21, 9, 2.4, INK); line(ctx, 21, 6, 26, 6, 3, INK); dot(ctx, 8, 9, 1.2, PAPER, INK);
    },
    furnace(ctx) {
      poly(ctx, [[6, 28], [5, 13], [9, 6], [23, 6], [27, 13], [26, 28]], INK);
      ctx.beginPath(); ctx.moveTo(11, 27); ctx.lineTo(11, 18); ctx.quadraticCurveTo(16, 10, 21, 18); ctx.lineTo(21, 27); ctx.closePath();
      ctx.fillStyle = PAPER; ctx.fill(); ctx.strokeStyle = PAPER; ctx.lineWidth = 1.2; ctx.stroke();
      poly(ctx, [[16, 15], [19, 19], [18, 23], [15, 24], [13, 21], [14, 18]], INK, null);
      line(ctx, 7, 10, 11, 5, 2.2, INK); line(ctx, 25, 10, 21, 5, 2.2, INK);
      line(ctx, 16, 2.5, 16, 4.5, 1.6, INK); line(ctx, 25, 5, 27, 3, 1.4, MID);
    },
    anvil(ctx) {
      poly(ctx, [[3, 10], [10, 8], [22, 8], [26, 10], [29, 12], [23, 14], [21, 15], [21, 18], [25, 21], [25, 24], [27, 27], [7, 27], [9, 24], [13, 22], [14, 18], [12, 15], [6, 14], [2, 12]], INK);
      line(ctx, 6, 11, 17, 11, 1.5, PAPER); line(ctx, 11, 24, 21, 24, 1.4, PAPER);
      star(ctx, 25, 5, 2.4); dot(ctx, 6, 6, 1.2, INK);
    },
    chest(ctx) {
      rect(ctx, 4, 12, 24, 15, INK, INK, 1.8, 1.5);
      ctx.beginPath(); ctx.moveTo(4, 13); ctx.quadraticCurveTo(5, 4, 16, 4); ctx.quadraticCurveTo(27, 4, 28, 13); ctx.closePath();
      ctx.fillStyle = INK; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      line(ctx, 5, 13, 27, 13, 1.8, PAPER);
      rect(ctx, 13.5, 13, 5, 7, PAPER, INK, 1.3, 1); dot(ctx, 16, 16, 1.1, INK);
      line(ctx, 8, 16, 8, 25, 1.3, PAPER); line(ctx, 24, 16, 24, 25, 1.3, PAPER);
      line(ctx, 10, 9, 20, 7, 1.2, '#d1cec5');
    },
    altar(ctx) {
      poly(ctx, [[7, 29], [25, 29], [23, 24], [9, 24]], INK);
      poly(ctx, [[12, 24], [20, 24], [18, 16], [14, 16]], INK);
      ctx.beginPath(); ctx.ellipse(16, 10, 8.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.ellipse(16, 10, 5.4, 3.7, 0, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
      dot(ctx, 16, 10, 2.2, INK); dot(ctx, 15.2, 9.3, 0.7, PAPER);
      line(ctx, 16, 1, 16, 3, 1.4); line(ctx, 5, 5, 7, 6.5, 1.3); line(ctx, 27, 5, 25, 6.5, 1.3);
      line(ctx, 10, 26, 22, 26, 1.2, PAPER);
    },
    lantern(ctx) {
      line(ctx, 16, 3, 16, 7, 2.2); ctx.beginPath(); ctx.arc(16, 6, 4, Math.PI, 0); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      poly(ctx, [[11, 10], [21, 10], [25, 18], [21, 28], [11, 28], [7, 18]], INK);
      rect(ctx, 13, 13, 6, 11, PAPER, null, 0, 2);
      line(ctx, 16, 14, 16, 23, 1.3, INK); line(ctx, 13.8, 18.5, 18.2, 18.5, 1.3, INK);
      star(ctx, 5, 10, 2.1); star(ctx, 27, 22, 2.1); line(ctx, 16, 29, 16, 31, 1.5, MID);
    },
    fiber(ctx) {
      const b = (x1, y1, x2, y2, x3, y3) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x2, y2, x3, y3); ctx.strokeStyle = INK; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.stroke(); };
      b(14, 28, 10, 17, 8, 7); b(17, 28, 18, 16, 22, 5); b(19, 28, 24, 21, 27, 14); b(12, 28, 6, 23, 3, 19);
      dot(ctx, 8, 7, 2.1, INK); dot(ctx, 22, 5.5, 2.1, INK); dot(ctx, 27, 14, 1.8, INK);
      line(ctx, 12, 25, 21, 24, 2.2, INK);
    },
    gel(ctx) {
      ctx.beginPath(); ctx.moveTo(6, 23); ctx.bezierCurveTo(3, 15, 8, 8, 15, 8); ctx.bezierCurveTo(23, 8, 29, 15, 26, 23); ctx.bezierCurveTo(24, 29, 9, 30, 6, 23); ctx.closePath();
      ctx.fillStyle = '#3b3b38'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(12, 14, 4, 2.3, -0.5, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
      dot(ctx, 12.5, 21, 1.5, PAPER); dot(ctx, 19, 21, 1.5, PAPER); line(ctx, 14.5, 25, 17, 25, 1.2, PAPER);
      dot(ctx, 23, 11, 1.5, INK);
    },
    bone(ctx) {
      line(ctx, 9, 24, 23, 9, 4.8, INK);
      dot(ctx, 8, 22, 3.8, INK); dot(ctx, 10.5, 25.5, 3.4, INK); dot(ctx, 24, 10, 3.8, INK); dot(ctx, 21.5, 6.5, 3.4, INK);
      line(ctx, 11, 23, 22, 11, 1.3, PAPER); dot(ctx, 7.5, 22, 0.9, PAPER); dot(ctx, 23.5, 9, 0.9, PAPER);
    },
    iron_ore(ctx) {
      poly(ctx, [[5, 22], [8, 10], [15, 4], [23, 6], [28, 15], [25, 27], [11, 28]], '#6e6c66', INK, 1.9);
      poly(ctx, [[12, 9], [18, 7], [21, 12], [16, 16], [11, 13]], INK, null);
      poly(ctx, [[9, 18], [14, 20], [12, 25], [8, 23]], PAPER, INK, 1.2);
      poly(ctx, [[18, 17], [24, 16], [23, 22], [19, 23]], INK, null);
      star(ctx, 23, 9, 2.1); dot(ctx, 16, 21, 1.3, PAPER);
    },
    crystal(ctx) {
      poly(ctx, [[15, 3], [21, 10], [20, 25], [13, 28], [9, 17], [12, 10]], PAPER, INK, 1.8);
      poly(ctx, [[23, 12], [28, 17], [26, 27], [21, 25], [21, 17]], '#cbc8c0', INK, 1.7);
      poly(ctx, [[8, 16], [11, 20], [10, 28], [5, 26], [4, 20]], '#dedbd3', INK, 1.7);
      line(ctx, 15, 4, 15, 24, 1.3, INK); line(ctx, 12, 11, 16, 13, 1.1, MID); line(ctx, 13, 28, 15, 20, 1.1, INK);
      star(ctx, 25, 6, 2.6); star(ctx, 5, 10, 1.7);
    },
    iron_bar(ctx) {
      poly(ctx, [[4, 24], [9, 16], [24, 16], [28, 24], [23, 28], [8, 28]], INK, INK, 1.8);
      poly(ctx, [[9, 16], [13, 11], [27, 11], [24, 16]], '#77756e', INK, 1.7);
      line(ctx, 12, 19, 22, 19, 1.5, PAPER); line(ctx, 10, 23, 19, 23, 1.2, '#9e9b93');
      star(ctx, 25, 7, 2.2);
    },
    arrow(ctx) {
      line(ctx, 7, 26, 25, 7, 2.6, INK);
      poly(ctx, [[27, 4], [28, 12], [20, 10]], INK, INK, 1.5);
      line(ctx, 6, 19, 11, 25, 1.8, INK); line(ctx, 9, 16, 14, 22, 1.8, INK); line(ctx, 4, 22, 9, 28, 1.8, INK);
      dot(ctx, 6, 25, 2.1, PAPER, INK);
    },
    eclipse_heart(ctx) {
      dot(ctx, 16, 16, 11.5, INK);
      ctx.beginPath(); ctx.ellipse(16, 16, 8.5, 5.6, -0.45, 0, Math.PI * 2); ctx.strokeStyle = PAPER; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(16, 16, 4.2, 2.4, -0.45, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
      dot(ctx, 15.2, 15.2, 1.6, INK);
      star(ctx, 28, 5, 2.7); star(ctx, 5, 9, 1.8); star(ctx, 24, 28, 1.6);
    },
    berry(ctx) {
      dot(ctx, 12, 18, 6.3, PAPER, INK); dot(ctx, 20, 20, 5.8, INK); dot(ctx, 18, 12, 5, PAPER, INK);
      dot(ctx, 18, 12, 1.1, INK); dot(ctx, 9, 16, 1.2, INK); dot(ctx, 21, 18, 1.1, PAPER);
      line(ctx, 15, 8, 18, 4, 1.8); ctx.beginPath(); ctx.ellipse(21, 4.5, 3.5, 1.8, 0.35, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
    },
    mushroom(ctx) {
      rect(ctx, 13, 16, 6, 12, PAPER, INK, 1.8, 2);
      ctx.beginPath(); ctx.moveTo(4, 16); ctx.quadraticCurveTo(5, 4, 16, 4); ctx.quadraticCurveTo(27, 4, 28, 16); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
      dot(ctx, 11, 10, 2, PAPER); dot(ctx, 19, 8, 1.6, PAPER); dot(ctx, 22, 13, 1.4, PAPER);
      line(ctx, 10, 26, 16, 26, 1.2, INK);
    },
    cooked_mushroom(ctx) {
      line(ctx, 5, 27, 27, 7, 2.2, INK);
      dot(ctx, 10, 20, 5, INK); poly(ctx, [[10, 24], [14, 25], [13, 30], [9, 29]], PAPER, INK, 1.5);
      ctx.beginPath(); ctx.moveTo(15, 17); ctx.quadraticCurveTo(15, 7, 24, 6); ctx.quadraticCurveTo(30, 10, 27, 17); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
      dot(ctx, 21, 11, 1.5, PAPER); dot(ctx, 25, 13, 1.3, PAPER);
      line(ctx, 5, 9, 8, 6, 1.5, MID); line(ctx, 10, 11, 12, 8, 1.5, MID);
    },
    tonic(ctx) {
      rect(ctx, 13, 4, 6, 5, INK, INK, 1.5, 1);
      poly(ctx, [[13, 9], [19, 9], [22, 14], [25, 23], [22, 28], [10, 28], [7, 23], [10, 14]], PAPER, INK, 1.9);
      ctx.save(); ctx.beginPath(); ctx.moveTo(8.5, 20); ctx.quadraticCurveTo(16, 18, 23.5, 20); ctx.lineTo(25, 23); ctx.lineTo(22, 28); ctx.lineTo(10, 28); ctx.lineTo(7, 23); ctx.closePath(); ctx.fillStyle = INK; ctx.fill(); ctx.restore();
      line(ctx, 16, 21, 16, 25.5, 1.6, PAPER); line(ctx, 13.8, 23.2, 18.2, 23.2, 1.6, PAPER);
      dot(ctx, 12, 16, 1.2, MID); star(ctx, 25, 8, 2.2);
    },
    old_pick(ctx) {
      line(ctx, 8, 27, 23, 10, 3.2, INK); line(ctx, 10, 25, 20, 14, 1.2, PAPER);
      ctx.beginPath(); ctx.moveTo(11, 9); ctx.quadraticCurveTo(21, 2, 29, 9); ctx.quadraticCurveTo(24, 10, 21, 15); ctx.lineTo(18, 12); ctx.quadraticCurveTo(15, 10, 11, 12); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
      line(ctx, 12, 10, 16, 12, 1.3, PAPER); line(ctx, 14, 15, 18, 12, 3, INK); line(ctx, 13.5, 15, 17.5, 12, 1.4, MID);
    },
    iron_pick(ctx) {
      line(ctx, 8, 27, 22, 11, 3.6, INK); line(ctx, 9.5, 25.5, 20, 13.5, 1.2, PAPER);
      ctx.beginPath(); ctx.moveTo(8, 11); ctx.quadraticCurveTo(20, 1, 30, 7); ctx.quadraticCurveTo(25, 11, 22, 17); ctx.lineTo(18, 13); ctx.quadraticCurveTo(15, 11, 10, 15); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.moveTo(12, 10); ctx.quadraticCurveTo(20, 5, 26, 8); ctx.strokeStyle = PAPER; ctx.lineWidth = 1.5; ctx.stroke();
      star(ctx, 26, 17, 2.2); dot(ctx, 11, 12, 1.3, PAPER);
    },
    crystal_pick(ctx) {
      line(ctx, 7, 27, 22, 11, 3.3, INK); line(ctx, 9, 25.5, 21, 13, 1.3, PAPER);
      poly(ctx, [[8, 12], [13, 5], [23, 2], [29, 6], [24, 10], [21, 17], [17, 13], [12, 14]], PAPER, INK, 1.9);
      poly(ctx, [[15, 8], [22, 4], [26, 6], [21, 10], [18, 13], [16, 11]], '#bdbab2', INK, 1.3);
      line(ctx, 12, 9, 15, 8, 1.3, INK); star(ctx, 28, 17, 2.8); star(ctx, 6, 8, 2.2); dot(ctx, 11, 16, 1.3, PAPER);
    },
    wood_axe(ctx) {
      line(ctx, 8, 27, 23, 8, 3.6, INK); line(ctx, 10, 25, 21, 11, 1.2, PAPER);
      poly(ctx, [[17, 9], [24, 3], [30, 7], [28, 16], [22, 19], [20, 14], [16, 13]], INK, INK, 1.8);
      line(ctx, 22, 6, 26, 9, 2.1, PAPER); line(ctx, 21, 13, 25, 11, 1.2, '#77756e');
      dot(ctx, 11, 24, 2, INK); dot(ctx, 11, 24, 0.8, PAPER);
    },
    wood_sword(ctx) {
      poly(ctx, [[11, 20], [24, 3], [29, 4], [27, 10], [14, 24]], PAPER, INK, 1.9);
      line(ctx, 15, 20, 26, 7, 1.3, INK); line(ctx, 19, 22, 24, 17, 1.2, MID);
      line(ctx, 8, 20, 18, 28, 3.8, INK); dot(ctx, 11, 22, 1.4, PAPER);
      line(ctx, 5, 27, 10, 22, 3.8, INK); line(ctx, 6, 26, 8.5, 23.5, 1.2, PAPER);
    },
    iron_sword(ctx) {
      poly(ctx, [[11, 20], [24, 3], [29, 3], [28, 9], [13, 24]], INK, INK, 1.8);
      line(ctx, 15, 19, 25, 7, 1.5, PAPER); line(ctx, 18, 21, 23, 15, 1.2, '#8d8a82');
      line(ctx, 8, 19, 19, 28, 4.2, INK); line(ctx, 8, 19, 19, 28, 1.4, PAPER);
      line(ctx, 4, 27, 10, 21, 4, INK); dot(ctx, 5, 26, 1.1, PAPER);
      star(ctx, 26, 11, 2.4);
    },
    crystal_blade(ctx) {
      poly(ctx, [[12, 19], [20, 6], [26, 2], [30, 7], [27, 14], [15, 24]], PAPER, INK, 1.9);
      poly(ctx, [[15, 19], [24, 5], [26, 2], [24, 10], [16, 22]], '#bfbcb4', INK, 1.2);
      line(ctx, 13, 18, 23, 10, 1.2, MID);
      line(ctx, 7, 19, 19, 27, 4.2, INK); dot(ctx, 12, 22, 1.5, PAPER); dot(ctx, 15, 24, 1, PAPER);
      line(ctx, 4, 27, 10, 21, 3.8, INK); star(ctx, 28, 17, 2.5); star(ctx, 9, 11, 2);
    },
    dawn_blade(ctx) {
      poly(ctx, [[12, 19], [21, 5], [27, 2], [30, 6], [29, 12], [16, 24]], INK, INK, 1.8);
      poly(ctx, [[15, 19], [22, 7], [27, 3], [28, 7], [26, 12], [16, 22]], PAPER, INK, 1.2);
      line(ctx, 17, 18, 26, 8, 1.4, INK);
      line(ctx, 7, 18, 19, 27, 4.3, INK); dot(ctx, 11, 21, 1.6, PAPER); dot(ctx, 15, 24, 1.2, PAPER);
      line(ctx, 4, 27, 10, 21, 3.8, INK);
      ctx.beginPath(); ctx.arc(16, 16, 13, -2.5, -0.8); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
      star(ctx, 25, 6, 3.1); star(ctx, 5, 8, 2.4); star(ctx, 29, 26, 2.1);
    },
    wood_bow(ctx) {
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.quadraticCurveTo(31, 12, 22, 29); ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.quadraticCurveTo(20, 12, 22, 29); ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
      line(ctx, 10, 4, 22, 29, 1.2, MID);
      line(ctx, 19, 14, 24, 16, 3.5, INK); line(ctx, 20, 15, 23, 15.5, 1.2, PAPER);
      line(ctx, 5, 22, 28, 7, 1.9, INK); poly(ctx, [[29, 5], [29, 10], [25, 8]], INK, null);
      line(ctx, 5, 18, 8, 22, 1.5, INK); line(ctx, 3, 21, 6, 25, 1.5, INK);
    },
    moon_staff(ctx) {
      line(ctx, 7, 28, 19, 14, 3.2, INK); line(ctx, 9, 26, 18, 15, 1.2, PAPER);
      ctx.beginPath(); ctx.arc(21, 10, 7.4, 0.7, Math.PI * 1.6); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
      dot(ctx, 21, 10, 3.3, PAPER, INK); dot(ctx, 22, 9, 1.4, INK);
      line(ctx, 18, 13, 14, 15, 3.8, INK); star(ctx, 28, 19, 2.2); star(ctx, 8, 8, 2.5); dot(ctx, 14, 5, 1.2, MID);
    }
  };

  function fallback(ctx, id) {
    poly(ctx, [[16, 4], [28, 16], [16, 28], [4, 16]], PAPER, INK, 1.9);
    line(ctx, 16, 10, 16, 19, 2.4, INK); dot(ctx, 16, 22.5, 1.5, INK);
  }

  IW.drawIcon = function (ctx, id, x, y, size) {
    if (!id) return;
    const s = size / 32;
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const fn = draw[id];
    if (fn) fn(ctx); else fallback(ctx, id);
    ctx.restore();
  };

  IW.iconURL = function (id, size) {
    const key = id + '@' + (size || 80);
    if (cache[key]) return cache[key];
    const cv = document.createElement('canvas');
    const px = size || 80;
    cv.width = px; cv.height = px;
    const ctx = cv.getContext('2d');
    IW.drawIcon(ctx, id, 0, 0, px);
    cache[key] = cv.toDataURL('image/png');
    return cache[key];
  };

  IW.iconImg = function (id, cls) {
    return '<img class="item-icon ' + (cls || '') + '" alt="" draggable="false" src="' + IW.iconURL(id, 80) + '">';
  };
})();
