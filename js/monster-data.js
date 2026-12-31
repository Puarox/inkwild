/* 墨野 INKWILD — 怪物志的五位居民。像素种子固定为 2026；数值是试炼场使用的原始定义。 */
(function (root) {
  'use strict';
  const MONSTERS = Object.freeze([
    Object.freeze({kind:'gloamling', name:'墨魇', en:'GLOAMLING', ai:'slime', label:'跃扑', count:3, seed:2026,
      hp:44, dmg:10, speed:82, w:28, h:28, r:15,
      blurb:'弓背的林地小魔，一蹦一蹿地逼近，落地时才是出剑的好时机。'}),
    Object.freeze({kind:'bonecrow', name:'骨鸦', en:'BONECROW', ai:'fly', label:'盘旋俯冲', count:3, seed:2026,
      hp:30, dmg:9, speed:160, w:30, h:26, r:14,
      blurb:'戴着颅骨面具的寒林鸦群，盘着圈俯冲啄击，轻巧但经不起重斩。'}),
    Object.freeze({kind:'thornhound', name:'棘犬', en:'THORNHOUND', ai:'walker', label:'奔袭撕咬', count:2, seed:2026,
      hp:58, dmg:14, speed:108, w:39, h:30, r:19,
      blurb:'背脊长满熔棘的四足猎犬，跑得很快、咬得很重，别让它贴脸。'}),
    Object.freeze({kind:'emberwisp', name:'烛魇', en:'EMBERWISP', ai:'ranged', label:'远距灯弹', count:2, seed:2026,
      hp:40, dmg:12, speed:104, w:26, h:30, r:14,
      blurb:'胸口提着一笼不灭灯火的旧日灯灵，隔着距离吐出一枚枚烛火墨弹。'}),
    Object.freeze({kind:'bellgolem', name:'钟傀', en:'BELLGOLEM', ai:'walker', label:'重步推进', count:1, seed:2026,
      hp:116, dmg:20, speed:48, w:36, h:52, r:22,
      blurb:'钟楼地基里醒来的石与铜。每一步都很慢，但钟腹的旧伤里藏着余烬。'})
  ]);
  if (typeof module !== 'undefined' && module.exports) module.exports = MONSTERS;
  else root.INK_MONSTERS = MONSTERS;
})(typeof window !== 'undefined' ? window : globalThis);
