# 墨野 · 守火试炼

![暮钟骑士 · 大剑决斗](docs/knight.png)

默认挑战「暮钟骑士」，也能在开场或结算时切回「蚀月之眼」。骑士有 960 点生命，拖剑上挑和迟落重斩的蓄力时间不同，看剑尖闪光再滚。绕背会触发回身横扫。半血后大剑附火，地面斩击追加横扫，跃砸产生向两侧扩散的地火。跳过火浪，等「破绽」提示再反击。骑士回归测试：`node tools/knight-test.mjs`。

![暮钟骑士 · 二相熔钟](docs/knight-fire.png)

用 Chrome / Edge 打开 [index.html](index.html)。选择一件遗物，按 Enter 开战。单场挑战，不保存进度。地图工坊仍在 [forge.html](forge.html)。

A/D 移动，空格跳跃。Shift 在地面翻滚，消耗 28 精力，前 0.24 秒无敌。J 木剑轻斩、K 月刃重斩，均在起手时瞄准首领。也可 1–4 换武器，单击左键朝鼠标攻击。每击耗 16 / 19 / 26 / 33 精力；短弓限 12 支箭。攻击有前后摇，不能靠一直按住连发。

蚀月之眼有 720 生命。冲锋前 0.25 秒以红线锁定落点，朝远离落点的方向滚。生命降到 60% 和 25% 后分别改为二连、三连。最后一次冲锋后才有安全反击时间。Q 饮用余烬瓶（每局 3 次，每次 +48 生命，0.72 秒内受击中断）；结算后可换戒，R 或 Enter 再战。

遗物参考 dark-souls-archive/dataset/dark_souls_items.csv 中绿花戒指、生命戒指、原素瓶的功能，分别改编成青蕨戒（精力每秒恢复 45 而非 33）、赤髓戒（生命上限从 120 到 150）和余烬瓶。运行时无需档案或联网。

使用 Node 22+ 和本机 Chrome 运行 `node tools/vigil-test.mjs`。该测试在当前目录输出两张截图，使用固定步进和注入伤害验证阶段及胜负，不代表真人通关。旧版 playtest 针对旧白莓与连射规则，不作为新版验收标准。

`node tools/knight-test.mjs` 验证骑士的翻滚规避、火浪、转相与首领切换。`node tools/duel-play.mjs` 仅用移动、翻滚和重斩在战斗模拟中走完 960 生命的完整二相流程。

## 关卡与像素工坊

- **[关卡工坊](forge.html)**：保留画笔、组件、撤销和试走；新增五种地貌风格、AI JSON 配方、出生点/填充/布景工具、整备擂台，以及跨窗口真机试战。
- **[像素美术工坊](pixels.html)**：确定性的五类怪物与六类器物生成器；支持画笔、填充、直线、矩形、镜像、调色板、撤销和 PNG / `ink-sprite/1` JSON 导出。
- **[怪物志与怪物试炼](monsters.html)**：五种新怪物——墨魇、骨鸦、棘犬、烛魇、钟傀。可单选一只，也可打完整五阵连战；复用真实战斗、武器精力、受击规则。
- **[AI 工坊约定](AI_WORKSHOP.md)**：地图和像素 JSON 协议、校验、命令行与示例。
- **`node tools/ink.mjs catalog`**：不需要浏览器，输出可用风格、方块、组件和操作。

![暮钟骑士 · 自定义擂台试战](docs/workshop-battle.png)

像素 UI 截图见 [像素美术工坊](docs/workshop-pixels.png)。

## 怪物志：五影登场

![怪物志 · 五影登场](docs/monsters-gallery.png)

像素工坊的「怪物」页签里有五个可复现的 32×32 生物生成器；每个怪物都既能在画布上继续改像素，也能直接带入试炼场：

| 怪物 | 外形 | 试炼行为 | 生命 / 伤害 |
|---|---|---|---|
| 墨魇 GLOAMLING | 刀耳、骨角、黄眼的林地小魔 | 蹦跳逼近，落地露破绽 | 44 / 10，×3 |
| 骨鸦 BONECROW | 颅骨面具、寒羽、铜喙 | 盘旋俯冲 | 30 / 9，×3 |
| 棘犬 THORNHOUND | 熔棘背脊和箭羽卷尾 | 高速奔袭撕咬 | 58 / 14，×2 |
| 烛魇 EMBERWISP | 兜帽灯灵、火冠、胸口灯芯 | 保持距离，射出墨弹 | 40 / 12，×2 |
| 钟傀 BELLGOLEM | 石肩、铜钟躯、钟腹裂纹 | 缓慢但沉重地推近 | 116 / 20，×1 |

打开 [monsters.html](monsters.html) 后可用 **全志连战** 依次挑战五阵。J / K 会自动瞄准最近的怪物；Q 每局 3 瓶余烬，其余武器、精力与翻滚规则沿用暮钟试炼。原版 `knight-test` / `vigil-test` 不受影响。

![钟傀 · 怪物试炼](docs/monsters-battle.png)

静态素材包在 `assets/monsters/`：每种怪物各有 `ink-sprite/1` JSON、透明原尺寸 PNG，以及带名称/数值的 `manifest.json`。用 `node tools/export-monsters.mjs` 可从共享生成器重建。

```powershell
node tools/pixel-unit.mjs       # 像素生成器、编辑器与浏览器/Node 一致性
node tools/monster-unit.mjs     # 五种怪物素材包、清单与生成器一致
node tools/workshop-unit.mjs    # 地图编辑原子性、布景往返、PNG/JSON 批处理 CLI
node tools/workshop-test.mjs    # Chrome：配方、撤销、真实落笔、跨窗口试战、像素工坊
node tools/monsters-test.mjs    # Chrome：怪物图鉴、真实键鼠交战、五种 AI、胜负与连战
```
