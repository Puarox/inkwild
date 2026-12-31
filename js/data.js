/* 墨野 INKWILD — 游戏数据：方块、物品、配方、任务、纪碑 */
(function () {
  'use strict';
  const IW = (window.IW = window.IW || {});
  const TS = 32;
  const W = 436;
  const H = 156;
  const DAY_LEN = 300;
  const NIGHT_LEN = 180;
  const CYCLE = DAY_LEN + NIGHT_LEN;
  const SAVE_KEY = 'inkwild_save_v1';
  const SETTINGS_KEY = 'inkwild_settings_v1';

  const TILE = {
    AIR: 0, DIRT: 1, GRASS: 2, STONE: 3, SNOW: 4, ICE: 5, PLANK: 6, BRICK: 7,
    TORCH: 8, TREE: 9, PLATFORM: 10, WORKBENCH: 11, FURNACE: 12, ANVIL: 13,
    CHEST: 14, ALTAR: 15, WAYSTONE: 16, CAMPFIRE: 17, LANTERN: 18,
    ORE_IRON: 19, ORE_CRYSTAL: 20, FLOWER: 21, TUFT: 22, MUSHROOM: 23, BUSH: 24
  };

  // hardness 为基准秒数；tool 为高效工具；tier 为所需镐阶；light 为光照半径（格）
  const TILES = [];
  function tile(id, key, name, opt) {
    TILES[id] = Object.assign({
      id, key, name, solid: false, oneway: false, hardness: 0.4, tier: 0,
      tool: 'pick', drop: null, light: 0, furniture: false, support: 'any', unbreakable: false
    }, opt || {});
  }
  tile(TILE.AIR, 'AIR', '空气', {});
  tile(TILE.DIRT, 'DIRT', '泥土', { solid: true, hardness: 0.34, drop: 'dirt' });
  tile(TILE.GRASS, 'GRASS', '草土', { solid: true, hardness: 0.34, drop: 'dirt' });
  tile(TILE.STONE, 'STONE', '岩石', { solid: true, hardness: 0.82, drop: 'stone' });
  tile(TILE.SNOW, 'SNOW', '霜雪', { solid: true, hardness: 0.24, drop: 'snow' });
  tile(TILE.ICE, 'ICE', '寒冰', { solid: true, hardness: 0.62, drop: 'snow' });
  tile(TILE.PLANK, 'PLANK', '木板', { solid: true, hardness: 0.5, drop: 'wood' });
  tile(TILE.BRICK, 'BRICK', '石砖', { solid: true, hardness: 0.72, drop: 'stone_brick' });
  tile(TILE.TORCH, 'TORCH', '火把', { hardness: 0.05, drop: 'torch', light: 6.2, support: 'ground' });
  tile(TILE.TREE, 'TREE', '树干', { hardness: 1.0, tool: 'axe', drop: 'wood', light: 0 });
  tile(TILE.PLATFORM, 'PLATFORM', '木平台', { oneway: true, hardness: 0.22, drop: 'platform' });
  tile(TILE.WORKBENCH, 'WORKBENCH', '工作台', { hardness: 0.42, drop: 'workbench', furniture: true, support: 'ground', light: 1.8 });
  tile(TILE.FURNACE, 'FURNACE', '熔炉', { hardness: 0.5, drop: 'furnace', furniture: true, support: 'ground', light: 3.4 });
  tile(TILE.ANVIL, 'ANVIL', '铁砧', { hardness: 0.46, drop: 'anvil', furniture: true, support: 'ground' });
  tile(TILE.CHEST, 'CHEST', '木箱', { hardness: 0.4, drop: 'chest', furniture: true, support: 'ground' });
  tile(TILE.ALTAR, 'ALTAR', '唤夜祭坛', { hardness: 0.6, drop: 'altar', furniture: true, support: 'ground', light: 3.6 });
  tile(TILE.WAYSTONE, 'WAYSTONE', '远古纪碑', { hardness: 1.0, furniture: true, support: 'ground', light: 5.4, unbreakable: true });
  tile(TILE.CAMPFIRE, 'CAMPFIRE', '营火', { hardness: 0.34, drop: 'campfire', furniture: true, support: 'ground', light: 7.2 });
  tile(TILE.LANTERN, 'LANTERN', '月晶灯', { hardness: 0.25, drop: 'lantern', furniture: true, support: 'ground', light: 7.6 });
  tile(TILE.ORE_IRON, 'ORE_IRON', '墨铁矿', { solid: true, hardness: 1.18, tier: 1, drop: 'iron_ore' });
  tile(TILE.ORE_CRYSTAL, 'ORE_CRYSTAL', '月晶矿', { solid: true, hardness: 1.55, tier: 2, drop: 'crystal', light: 1.3 });
  tile(TILE.FLOWER, 'FLOWER', '野花', { hardness: 0.05, drop: 'fiber', support: 'ground' });
  tile(TILE.TUFT, 'TUFT', '草丛', { hardness: 0.05, drop: 'fiber', support: 'ground' });
  tile(TILE.MUSHROOM, 'MUSHROOM', '夜菇', { hardness: 0.06, drop: 'mushroom', support: 'ground', light: 0.6 });
  tile(TILE.BUSH, 'BUSH', '白莓丛', { hardness: 0.14, drop: 'berry', support: 'ground' });

  // 物品元数据
  // type: block(可放置方块) / place(可放置陈设) / tool / weapon / food / material
  const ITEMS = {};
  function item(id, def) { ITEMS[id] = Object.assign({ id, type: 'material', stack: 999, desc: '' }, def); }

  // —— 方块与陈设
  item('dirt', { name: '泥土', type: 'block', tile: TILE.DIRT, desc: '普通的泥土。可作地基，也可用来垫脚。' });
  item('stone', { name: '石块', type: 'block', tile: TILE.STONE, desc: '坚硬的岩石，基础建材。' });
  item('snow', { name: '霜雪块', type: 'block', tile: TILE.SNOW, desc: '来自霜脊的积雪，踩上去松软安静。' });
  item('wood', { name: '木材', type: 'block', tile: TILE.PLANK, desc: '白桦木料。可搭建、生火，也是大多数配方的原料。' });
  item('stone_brick', { name: '石砖', type: 'block', tile: TILE.BRICK, desc: '切割齐整的石砖，适合修筑坚固的庇护所。' });
  item('platform', { name: '木平台', type: 'place', tile: TILE.PLATFORM, desc: '单向平台。按 S + 空格 可从上方跃下。' });
  item('torch', { name: '火把', type: 'place', tile: TILE.TORCH, stack: 999, desc: '照亮洞穴与长夜。放在地面或墙边。' });
  item('campfire', { name: '营火', type: 'place', tile: TILE.CAMPFIRE, desc: '温暖的光源。互动后可休憩至清晨。' });
  item('workbench', { name: '工作台', type: 'place', tile: TILE.WORKBENCH, desc: '解锁进阶营造与装备配方。' });
  item('furnace', { name: '熔炉', type: 'place', tile: TILE.FURNACE, desc: '将墨铁矿熔炼成墨铁锭。' });
  item('anvil', { name: '铁砧', type: 'place', tile: TILE.ANVIL, desc: '锻造月晶装备与兵刃。' });
  item('chest', { name: '木箱', type: 'place', tile: TILE.CHEST, desc: '可存放 20 组物品。互动可开启，敲掉时返还内容物。' });
  item('altar', { name: '唤夜祭坛', type: 'place', tile: TILE.ALTAR, desc: '置于地面并互动，唤醒「蚀月之眼」。' });
  item('lantern', { name: '月晶灯', type: 'place', tile: TILE.LANTERN, desc: '比火把更明亮持久的光源。' });

  // —— 材料
  item('fiber', { name: '草纤维', type: 'material', desc: '从草丛与野花中取得，可用于捆扎火把与弓弦。' });
  item('gel', { name: '墨胶', type: 'material', desc: '墨团留下的黏稠凝胶。可用于熬制墨药。' });
  item('bone', { name: '兽骨', type: 'material', desc: '游魂与骸骨遗留的骨头，坚硬而苍白。' });
  item('iron_ore', { name: '墨铁矿', type: 'material', desc: '黯淡的铁矿。在熔炉中可熔炼为墨铁锭。' });
  item('iron_bar', { name: '墨铁锭', type: 'material', desc: '精炼后的墨铁，打造兵器与铁砧的骨架。' });
  item('crystal', { name: '月晶', type: 'material', desc: '只在深渊矿脉中生长的苍白晶体，蕴含月华。' });
  item('arrow', { name: '墨箭', type: 'ammo', stack: 999, desc: '短弓消耗的箭矢。可在行囊中手工削制。' });
  item('eclipse_heart', { name: '蚀月之心', type: 'material', desc: '蚀月之眼的核心，仍在缓缓搏动。可锻造传说中的破晓之刃。' });

  // —— 食物与药剂
  item('berry', { name: '白莓', type: 'food', stack: 99, heal: 12, useCd: 0.8, desc: '酸甜的野果。左键食用，恢复 12 点生命。' });
  item('mushroom', { name: '夜菇', type: 'food', stack: 99, heal: 6, useCd: 0.8, desc: '洞穴里的苍白蘑菇。生吃恢复 6 点生命，烤熟更佳。' });
  item('cooked_mushroom', { name: '烤夜菇', type: 'food', stack: 99, heal: 28, useCd: 1.0, desc: '在营火上烤得焦香。恢复 28 点生命。' });
  item('tonic', { name: '墨药', type: 'food', stack: 99, heal: 55, useCd: 1.15, desc: '苦涩却有效的药剂。恢复 55 点生命，并短暂净化痛楚。' });

  // —— 工具
  item('old_pick', { name: '旧镐', type: 'tool', stack: 1, tool: { kind: 'pick', tier: 1, speed: 1.0 }, desc: '祖辈留下的旧镐。可开采岩石与墨铁矿、砍伐木材（较慢）。' });
  item('iron_pick', { name: '墨铁镐', type: 'tool', stack: 1, tool: { kind: 'pick', tier: 2, speed: 1.65 }, desc: '锋利的墨铁镐，足以开采深层月晶矿。' });
  item('crystal_pick', { name: '月晶镐', type: 'tool', stack: 1, tool: { kind: 'pick', tier: 3, speed: 2.35 }, desc: '月华凝成的镐尖，开采如切纸般轻巧。' });
  item('wood_axe', { name: '手斧', type: 'tool', stack: 1, tool: { kind: 'axe', tier: 2, speed: 2.35 }, desc: '砍树专用。对树干造成成倍效率，也能拆除木制陈设。' });

  // —— 兵器
  item('wood_sword', { name: '木剑', type: 'weapon', stack: 1, weapon: { mode: 'sword', dmg: 10, cooldown: 0.42, range: 56, knock: 260 }, desc: '练习用的木剑。挥砍范围宽，足以对付墨团。' });
  item('iron_sword', { name: '墨铁剑', type: 'weapon', stack: 1, weapon: { mode: 'sword', dmg: 19, cooldown: 0.4, range: 62, knock: 330 }, desc: '漆黑而沉重的长剑，挥斩利落。' });
  item('crystal_blade', { name: '月刃', type: 'weapon', stack: 1, weapon: { mode: 'sword', dmg: 31, cooldown: 0.36, range: 70, knock: 420, wave: 14, waveRange: 230 }, desc: '月晶锻造的弯刃。每次挥砍都会放出一道月牙剑气。' });
  item('dawn_blade', { name: '破晓', type: 'weapon', stack: 1, weapon: { mode: 'sword', dmg: 50, cooldown: 0.32, range: 80, knock: 520, wave: 26, waveRange: 300, twin: true }, desc: '用蚀月之心铸成的传说之刃。双月剑气将撕裂长夜。' });
  item('wood_bow', { name: '短弓', type: 'weapon', stack: 1, weapon: { mode: 'bow', dmg: 13, cooldown: 0.55, speed: 720, spread: 0.035, range: 760 }, desc: '轻巧的白桦弓。射出背包中的墨箭。' });
  item('moon_staff', { name: '月晶杖', type: 'weapon', stack: 1, weapon: { mode: 'staff', dmg: 23, cooldown: 0.48, speed: 560, pierce: 3, life: 1.15 }, desc: '凝聚月华的法杖。射出可贯穿三名敌人的月轮，无需弹药。' });

  const STATIONS = { workbench: '工作台', furnace: '熔炉', anvil: '铁砧', campfire: '营火' };
  const CATEGORIES = [
    { id: 'all', name: '全部' }, { id: 'gear', name: '装备' },
    { id: 'build', name: '营造' }, { id: 'use', name: '补给' }, { id: 'mat', name: '材料' }
  ];

  function r(id, out, count, need, station, cat, opt) {
    return Object.assign({ id, out, count, need: Object.entries(need).map(([id, c]) => ({ id, count: c })), station: station || null, cat }, opt || {});
  }
  const RECIPES = [
    r('workbench', 'workbench', 1, { wood: 8 }, null, 'build'),
    r('torch', 'torch', 3, { wood: 1, fiber: 2 }, null, 'use'),
    r('campfire', 'campfire', 1, { wood: 6, stone: 4 }, null, 'build'),
    r('platform', 'platform', 2, { wood: 1 }, null, 'build'),
    r('wood_sword', 'wood_sword', 1, { wood: 7 }, null, 'gear'),
    r('wood_axe', 'wood_axe', 1, { wood: 5, stone: 2 }, null, 'gear'),
    r('wood_bow', 'wood_bow', 1, { wood: 6, fiber: 4 }, null, 'gear'),
    r('arrow', 'arrow', 5, { wood: 2, stone: 1 }, null, 'use'),

    r('chest', 'chest', 1, { wood: 12 }, 'workbench', 'build'),
    r('stone_brick', 'stone_brick', 2, { stone: 2 }, 'workbench', 'build'),
    r('furnace', 'furnace', 1, { stone: 16, wood: 4 }, 'workbench', 'build'),
    r('anvil', 'anvil', 1, { iron_bar: 5 }, 'workbench', 'build'),
    r('lantern', 'lantern', 1, { crystal: 1, wood: 2, iron_bar: 1 }, 'workbench', 'build'),
    r('altar', 'altar', 1, { stone_brick: 8, crystal: 4, iron_bar: 4 }, 'workbench', 'build'),
    r('iron_pick', 'iron_pick', 1, { wood: 3, iron_bar: 3 }, 'workbench', 'gear'),
    r('iron_sword', 'iron_sword', 1, { wood: 2, iron_bar: 4 }, 'workbench', 'gear'),
    r('tonic', 'tonic', 1, { berry: 2, mushroom: 2, gel: 1 }, 'workbench', 'use'),

    r('cooked_mushroom', 'cooked_mushroom', 1, { mushroom: 2 }, 'campfire', 'use'),
    r('iron_bar', 'iron_bar', 1, { iron_ore: 2 }, 'furnace', 'mat'),
    r('crystal_pick', 'crystal_pick', 1, { crystal: 4, iron_bar: 2 }, 'anvil', 'gear'),
    r('crystal_blade', 'crystal_blade', 1, { crystal: 5, iron_bar: 3 }, 'anvil', 'gear'),
    r('moon_staff', 'moon_staff', 1, { crystal: 6, wood: 4 }, 'anvil', 'gear'),
    r('dawn_blade', 'dawn_blade', 1, { eclipse_heart: 1, crystal: 8, iron_bar: 6 }, 'anvil', 'gear', { requires: 'boss' })
  ];
  const RECIPE_BY_ID = {};
  RECIPES.forEach(rc => { RECIPE_BY_ID[rc.id] = rc; });

  const QUESTS = [
    {
      id: 'first_tree', title: '拾荒起步', chapter: '第一章 · 白桦林',
      text: '走到树旁，选中手斧（3），按住左键砍倒一棵树。', goal: 1,
      progress: g => Math.min(1, g.stats.treesChopped),
      reward: [{ id: 'torch', count: 4 }], rewardText: '火把 ×4'
    },
    {
      id: 'workbench', title: '安身之所', chapter: '第二章 · 方寸之地',
      text: '按 E 打开行囊与手作，制作工作台（木材 ×8）并放在地面上。', goal: 1,
      progress: g => g.stats.workbenchesPlaced > 0 ? 1 : 0,
      reward: [{ id: 'berry', count: 3 }], rewardText: '白莓 ×3'
    },
    {
      id: 'first_iron', title: '炉火初燃', chapter: '第三章 · 地火',
      text: '制作并放置熔炉，把墨铁矿熔炼成墨铁锭。', goal: 1,
      progress: g => Math.min(1, g.stats.ironSmelted),
      reward: [{ id: 'tonic', count: 1 }], rewardText: '墨药 ×1'
    },
    {
      id: 'iron_weapon', title: '磨砺锋芒', chapter: '第四章 · 兵刃',
      text: '在铁砧上锻造一件月晶级兵器：铁剑、月刃、月晶杖或月晶镐之上的兵刃（铁剑在工作台即可）。', goal: 1,
      progress: g => Math.min(1, g.stats.ironWeaponCrafted),
      reward: [{ id: 'crystal', count: 2 }], rewardText: '月晶 ×2'
    },
    {
      id: 'waystones', title: '远古回响', chapter: '第五章 · 三碑',
      text: '寻访白桦林、墨沼地宫与霜脊之巅，唤醒三座远古纪碑。', goal: 3,
      progress: g => g.waystones.filter(Boolean).length,
      reward: [{ id: 'tonic', count: 2 }], rewardText: '墨药 ×2'
    },
    {
      id: 'boss', title: '长夜将尽', chapter: '终章 · 破晓',
      text: '制作并放置唤夜祭坛，与它互动，击败「蚀月之眼」。', goal: 1,
      progress: g => g.flags.bossDefeated ? 1 : 0,
      reward: [{ id: 'eclipse_heart', count: 1 }], rewardText: '蚀月之心 ×1'
    }
  ];

  const WAYSTONE_LORE = [
    {
      name: '林间纪碑', sub: '关于第一缕光',
      text: '「白桦记得每一个在此停步的人。光并不遥远——它只是需要有人先点燃火把。」\n\n碑文渗入你的掌心。最大生命 +15。'
    },
    {
      name: '沼心纪碑', sub: '关于沉没的王国',
      text: '「墨沼之下曾有一座城。人们用灯火驱散潮湿的长夜，直到他们忘记抬头看月亮。」\n\n石碑轻轻震颤。最大生命 +15。'
    },
    {
      name: '霜巅纪碑', sub: '关于长夜尽头',
      text: '「最冷的地方并非雪峰，而是不敢直视黑暗的眼睛。带着你的火与剑，去唤醒那只眼吧；它守着黎明，也守着恐惧。」\n\n寒风拂过。最大生命 +15。'
    }
  ];

  const BIOMES = [
    { id: 'forest', name: '白桦林', en: 'BIRCHWOOD', from: 0, to: 184, sub: '风穿过苍白树梢，墨团在草叶间蹦跳。' },
    { id: 'swamp', name: '墨沼', en: 'THE MIRE', from: 184, to: 318, sub: '黑水无声。地宫里的纪碑仍在等待。' },
    { id: 'snow', name: '霜脊', en: 'FROSTRIDGE', from: 318, to: 436, sub: '群山沉默，雪线之上立着一座古碑。' }
  ];

  const WORLD_FEATURES = {
    campX: 104,
    waystones: [
      { x: 52, name: '林间纪碑', where: 'surface' },
      { x: 248, name: '沼心纪碑', where: 'underground' },
      { x: 392, name: '霜巅纪碑', where: 'surface' }
    ],
    ruins: [
      { x: 70, depth: 14 },
      { x: 150, depth: 21 },
      { x: 310, depth: 17 },
      { x: 356, depth: 25 }
    ]
  };

  IW.TS = TS; IW.W = W; IW.H = H;
  IW.DAY_LEN = DAY_LEN; IW.NIGHT_LEN = NIGHT_LEN; IW.CYCLE = CYCLE;
  IW.SAVE_KEY = SAVE_KEY; IW.SETTINGS_KEY = SETTINGS_KEY;
  IW.TILE = TILE; IW.TILES = TILES; IW.ITEMS = ITEMS; IW.RECIPES = RECIPES;
  IW.RECIPE_BY_ID = RECIPE_BY_ID; IW.STATIONS = STATIONS; IW.CATEGORIES = CATEGORIES;
  IW.QUESTS = QUESTS; IW.WAYSTONE_LORE = WAYSTONE_LORE; IW.BIOMES = BIOMES;
  IW.WORLD_FEATURES = WORLD_FEATURES;

  IW.stack = function (id, count) {
    if (!id) return null;
    return { id, count: count == null ? 1 : count };
  };
  IW.maxStack = function (id) {
    const it = ITEMS[id]; return it ? (it.stack || 999) : 999;
  };
  IW.starterHotbar = function () {
    return [
      { id: 'old_pick', count: 1 }, { id: 'wood_sword', count: 1 }, { id: 'wood_axe', count: 1 },
      { id: 'wood_bow', count: 1 }, { id: 'arrow', count: 25 }, { id: 'wood', count: 12 },
      { id: 'torch', count: 6 }, { id: 'berry', count: 3 }, null, null
    ];
  };
  IW.emptyBag = function () { return new Array(30).fill(null); };
  IW.makeChestArray = function () { return new Array(20).fill(null); };
})();
