# 墨野工坊：AI 约定

无服务端的两个数据协议：地图 `inkwild-forge-map`/v1 和像素素材 `ink-sprite/1`。浏览器入口：

- [forge.html](forge.html)：关卡工坊。选择「原野 / 雾谷 / 霜脊 / 断垣 / 钟楼庭院」，画笔编辑、撤销、导入导出；「AI 指令」粘贴 recipe；「像素工坊」做素材；「导入布景」后用「布景」工具放置；「试战」把地图交给跨窗口真实战斗。
- [pixels.html](pixels.html)：像素美术工坊。确定种子生成五类怪物与六类器物；左键画、右键擦、填充、直线、矩形、镜像、调色，支持 JSON / 透明 PNG。
- [monsters.html](monsters.html)：怪物志。五张卡片可单独试炼，也可「全志连战」；用的是真实战斗、武器精力和受击规则。

## 地图

地形是 436×156 格。`tiles/walls/liquids` 是逐格数组的 RLE，另有 `surface` 与 `features`。在控制台的 `LevelKit` 上操作，或直接进入工坊。

```json
{
  "style": "valley",
  "seed": "ashen-bell",
  "ops": [
    {"op":"stamp", "id":"ruin_arch", "x":64, "y":44},
    {"op":"rect", "x":54, "y":43, "w":20, "h":1, "tile":"STONE"},
    {"op":"spawn", "x":60, "y":42}
  ]
}
```

`style`：`wild`、`valley`、`ridge`、`ruins`、`arena`。相同选项逐格可复现。编辑操作：`rect`、`line`、`fill`、`stamp`、`spawn`、`decor`。`spawn` 填脚下的支撑格。对输入地图不做修改，一批操作要么全应用要么抛错，错误带 `ops[i]`。越界、未知方块/组件都会拒绝。`LevelKit.styles/tiles/stamps` 是机器可读的可用项。

```js
const map = LevelKit.generate({style:'ruins', seed:'bell-03'});
const map2 = LevelKit.edit(map, [{op:'spawn',x:60,y:42}]);
LevelKit.inspect(map2, {x:48,y:35,w:36,h:16});
LevelKit.recipe({ops:[{op:'rect',x:60,y:40,w:4,h:1,tile:'PLATFORM'}]}, map2);
```

`inspect` 返回统计、出生点、警告、ASCII 区域。`.` 空气，`g` 草，`d` 土，`#` 石，`~` 墨液；`region.legend` 给出本区域单字符到方块名的完整映射。坐标原点在左上角。

**布景**：`{op:'decor',x,y,scale:1|2|3|4,sprite:doc}`，sprite 通过 `PixelKit.validate`。同一格替换布景，`sprite:null` 清除；最多 128 枚。沿底部锚定到 `y` 格上缘，只用于渲染，不参与碰撞；导出、导入、撤销和游戏都能保留。

**试战**：当前战斗为水平地面。`LevelKit.arena(map)` 会清除出生点左右各 17 格、上方 14 格，并造 10 格高两侧界墙；`LevelKit.checkArena(map)` 拒绝平台、柱子、液体、缺口等会破坏 33 格平台的情况。`spawn.x` 须在 18 到 417，`spawn.y` 须在 14 到 151。在工坊按「整备擂台」再按「试战」，可把任一已支持的地图交给新窗口的暮钟骑士战。试战只读地图，关闭战斗后工坊依旧可撤销。操作者与接收者校验消息来源及协议，`file://` 直接打开也支持。

## 像素素材

```json
{
  "format":"ink-sprite/1",
  "kind":"knight",
  "seed":42,
  "palette":{"a":"#e6dac0"},
  "rows":["....aa....","...abbaa...","..abccba.."]
}
```

`.` 是透明像素，其他单字符对应 `palette`。尺寸 1–96；`PixelKit.validate(doc)` 检查格式、矩阵尺寸、色值和调色板索引。`PixelKit.edit(doc,ops)` 不可变，支持 `pixel`、`rect`、`line`、`fill`（四连通）、`mirror`（`axis:'x'` 左右翻转 / `'y'` 上下）、`palette`。颜色一律使用色板键，`.` 表示擦成透明。`PixelKit.generate({kind,seed,width?,height?,palette?,ops?})` 中第三、第四项可选，默认 32×32、12 色，颜色可按同名键覆盖。`PixelKit.kinds` 共 11 项；`PixelKit.families` 分成 `props`（`knight/sword/tree/shrine/crystal/banner`）与 `monsters`（`gloamling/bonecrow/thornhound/emberwisp/bellgolem`）。同 `kind + seed + size + palette` 可复现。

```js
PixelKit.generate({kind:'knight', seed:'ember-7', width:48, height:48})
PixelKit.edit(sprite, [{op:'mirror',axis:'x'}, {op:'palette',key:'a',value:'#ffcc77'}])
```

浏览器页暴露 `window.PixelStudio.load(doc)`（返回深拷贝）与 `.get()`（深拷贝）。也可用文件导入/粘贴 JSON。透明 PNG 为原尺寸；地图内布景再按 1–4 倍整数放大。

**怪物素材包**：五个怪物生成器（`gloamling` 墨魇、`bonecrow` 骨鸦、`thornhound` 棘犬、`emberwisp` 烛魇、`bellgolem` 钟傀）的种子固定为 2026，每种都可在 `seed` 变化时得到同主题变体。试炼数值与名称在 `js/monster-data.js`，五张卡上的怪物贴图来自 `PixelKit.generate`，战斗画面使用同一份生成结果。静态导出在 `assets/monsters/`：`<kind>.json`、`<kind>.png` 与 `manifest.json`；改了共享生成器后用 `node tools/export-monsters.mjs` 重建。

```js
PixelKit.families.monsters.map(kind => PixelKit.generate({kind, seed:2026}))
```

## 无浏览器命令行（给 AI）

Node 22+，零 npm 依赖。通用形式 `COMMAND [input.json|-] [output|-] [base.json]`，`-` 表示 stdin/stdout。失败时退出码非零、stderr 为 `{"ok":false,"error":"…"}` JSON。先读取 `catalog` 发现字段、可用项和示例，再写 JSON，最后用 `check` 验证。

```powershell
node tools/ink.mjs catalog
node tools/ink.mjs level recipe.json map.json
node tools/ink.mjs level edit.json edited.json map.json
node tools/ink.mjs inspect edited.json
node tools/ink.mjs check edited.json
node tools/ink.mjs arena map.json arena.json
node tools/ink.mjs sprite sprite-recipe.json knight.json
node tools/ink.mjs png knight.json knight.png
node tools/ink.mjs batch jobs.json batch-output.json
```

`level` 配方可仅含 `ops` 修改 `base.json`；也可以带 `style`/`seed` 重新生成再编辑。`check` 因出生点缺支撑、被压住、浸水等警告而失败；`sprite` recipe 可为 `{kind,seed,width,height,palette,ops}`，带 base 时只接受 `ops`。`batch` 最多 100 条 `{command,input,base}`；`png` 输出透明 RGBA PNG。`arena` 整备 `spawn` 周围平台。命令行和网页共用同一核心 JS。

## 开发验证

```powershell
node tools/pixel-unit.mjs       # 确定生成、编辑、浏览器/Node 一致性
node tools/monster-unit.mjs     # 怪物 JSON/PNG/manifest 与生成器一致
node tools/workshop-unit.mjs    # 地图不可变、布景往返、PNG/JSON 批处理 CLI
node tools/workshop-test.mjs    # Chrome：AI 配方、撤销、落笔、跨窗口试战、像素工坊
node tools/monsters-test.mjs    # Chrome：怪物图鉴、真实键鼠、五种 AI、胜负与五阵连战
node tools/knight-test.mjs      # 暮钟骑士机制回归
node tools/forge-test.mjs       # 工坊原有交互回归
node tools/vigil-test.mjs       # 蚀月之眼回归
```
