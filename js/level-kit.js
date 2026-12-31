// Shared by the forge, the game and tools/ink.mjs. Coordinates are in tiles.
(() => {
  const {Forge:F, TILE:T, TILES, W,H}=window.IW;
  const PixelKit=window.PixelKit;
  const styles=['wild','valley','ridge','ruins','arena'];
  const tiles=[...Object.keys(T),'WATER'], stamps=F.COMPONENT_NAMES;
  const check=(ok,msg)=>{if(!ok) throw Error(msg)};
  const point=(x,y)=>check(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<W&&y<H,`坐标越界 (${x},${y})`);
  function area(x,y,w,h){point(x,y);check(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0,'宽高须为正整数');point(x+w-1,y+h-1)}
  function generate({style='wild',seed='inkwild'}={}){
    check(styles.includes(style),'未知地形风格 '+style);
    check(typeof seed==='string'||Number.isInteger(seed),'seed 应为整数或字符串');
    const m=F.generate(String(seed));
    if(style==='wild')return m;
    const phase=m.seed%997/100;
    m.name=({valley:'雾谷',ridge:'霜脊',ruins:'断垣',arena:'钟楼庭院'})[style]+' · '+m.seedText.slice(0,24);
    m.features=[];
    const heights=[];
    for(let x=0;x<W;x++){
      const wave=Math.sin(x/19+phase), ripple=Math.cos(x/7+phase);
      const y=style==='arena'?44:style==='valley'?44+16*Math.sin(x/47+phase)+3*wave:
        style==='ridge'?38+13*wave+5*ripple:44+3*Math.round(wave);
      heights[x]=Math.round(y);
    }
    const anchors=[];
    for(let x=30;x<W-12;x+=style==='ruins'?25:43){
      const h=heights[x]; for(let i=-10;i<=10;i++)heights[x+i]=h;
      anchors.push(x);
    }
    for(const dir of [1,-1]) for(let x=dir===1?1:W-2;x>=0&&x<W;x+=dir)heights[x]=Math.min(heights[x],heights[x-dir]+1);
    for(let x=0;x<W;x++){
      const floor=heights[x];
      for(let y=0;y<H;y++){
        const i=y*W+x,depth=y-floor;
        m.liquids[i]=0; m.walls[i]=depth>0?1:0;
        m.tiles[i]=depth<0?0:depth>4?T.STONE:style==='arena'||style==='ruins'?T.BRICK:depth?T.DIRT:style==='ridge'?T.SNOW:T.GRASS;
      }
      if(style==='arena' && x%12===m.seed%12)m.tiles[(floor-1)*W+x]=T.TORCH;
      if(style==='ruins' && x%25<12)m.tiles[(floor-4)*W+x]=T.PLATFORM;
    }
    if(style!=='arena')anchors.forEach((x,i)=>{
      const id=!i?'old_camp':style==='ruins'?'ruin_arch':style==='ridge'?'frost_pines':i%3?'birch_grove':'stone_lantern';
      F.placeAt(m,id,x,heights[x]); m.features.push({id,name:F.COMPONENT_BY_ID[id].name,x,y:heights[x]});
    });
    m.spawn={x:style==='arena'?100:30,y:heights[30]}; m.surface=F.computeSy(m);return m;
  }
  function edit(map,ops){
    check(Array.isArray(ops)&&ops.length<=4096,'ops 须为不超过 4096 项的数组');
    const m=F.cloneMap(map);
    let budget=4000000;
    function apply(o){
      const {op,x,y,x2,y2,tile,w,h}=o;
      check(['rect','line','fill','stamp','spawn','decor'].includes(op),'未知操作 '+op);
      point(x,y);
      if(op==='spawn'){m.spawn={x,y};return}
      if(op==='decor'){
        const scale=o.scale??1;check([1,2,3,4].includes(scale),'scale 须为 1–4');
        m.decor=m.decor.filter(d=>d.x!==x||d.y!==y);
        if(o.sprite!==null){check(m.decor.length<128,'最多 128 处像素布景');m.decor.push({x,y,scale,sprite:structuredClone(PixelKit.validate(o.sprite))})}return;
      }
      if(op==='stamp'){
        check(stamps.includes(o.id),'未知组件 '+o.id); const d=F.COMPONENT_BY_ID[o.id];area(x-d.ax,y-d.ay,d.w,d.h);
        check(m.features.length<400,'组件过多'); F.placeAt(m,o.id,x,y);m.features.push({id:o.id,name:d.name,x,y});return;
      }
      check(tiles.includes(tile),'未知方块 '+tile);
      const set=i=>{check(--budget>=0,'批量写入过多');m.tiles[i]=T[tile]??0;m.liquids[i]=Number(tile==='WATER')};
      if(op==='rect'){
        area(x,y,w,h);for(let j=y;j<y+h;j++)for(let k=x;k<x+w;k++)set(j*W+k);
      }else if(op==='line'){
        point(x2,y2);const n=Math.max(1,Math.abs(x2-x),Math.abs(y2-y));
        for(let i=0;i<=n;i++)set(Math.round(y+(y2-y)*i/n)*W+Math.round(x+(x2-x)*i/n));
      }else if(op==='fill'){
        const start=y*W+x,id=m.tiles[start],water=m.liquids[start],q=[start];
        if(id===(T[tile]??0)&&water===Number(tile==='WATER'))return;
        while(q.length){const i=q.pop();if(m.tiles[i]!==id||m.liquids[i]!==water)continue;set(i);if(i%W)q.push(i-1);if(i%W<W-1)q.push(i+1);if(i>=W)q.push(i-W);if(i<W*(H-1))q.push(i+W)}
      }else throw Error('未知操作 '+op);
    }
    ops.forEach((op,i)=>{try{apply(op)}catch(e){throw Error(`ops[${i}]: ${e.message}`)}});
    m.surface=F.computeSy(m);return m;
  }
  const glyphs='.dg#si=B!T-AFVC*^+Lo%f,m?';
  function inspect(m,region={}){
    const {x=Math.max(0,m.spawn.x-12),y=Math.max(0,m.spawn.y-9)}=region;
    const {w=Math.min(36,W-x),h=Math.min(16,H-y)}=region;area(x,y,w,h);
    const rows=[],legend={},warnings=[];
    for(let j=y;j<y+h;j++){
      let row='';for(let k=x;k<x+w;k++){
        const i=j*W+k,id=m.tiles[i],g=m.liquids[i]?'~':glyphs[id];legend[g]=m.liquids[i]?'WATER':TILES[id].key;row+=g;
      }rows.push(row);
    }
    const foot=m.spawn.y*W+m.spawn.x;
    if(!TILES[m.tiles[foot]]?.solid && m.tiles[foot]!==T.PLATFORM)warnings.push('出生点没有支撑');
    if(m.spawn.y<2||[foot-W,foot-2*W].some(i=>TILES[m.tiles[i]]?.solid||m.liquids[i]))warnings.push('出生点被遮挡或浸水');
    return {name:m.name,seed:m.seedText,width:W,height:H,spawn:m.spawn,stats:F.stats(m),decor:m.decor?.length||0,warnings,region:{x,y,w,h,legend,rows}};
  }
  function draw(c,map,left,top){
    for(const {sprite:s,x,y,scale:k} of map.decor||[]){
      const l=Math.round((x+.5)*16-left-s.rows[0].length*k/2),t=Math.round(y*16-top-s.rows.length*k);
      if(l>c.canvas.width||l+s.rows[0].length*k<0)continue;
      s.rows.forEach((row,j)=>{for(let i=0;i<row.length;i++)if(row[i]!=='.'){c.fillStyle=s.palette[row[i]];c.fillRect(l+i*k,t+j*k,k,k)}});
    }
  }
  function recipe(input,current){
    const spec=Array.isArray(input)?{ops:input}:input;
    if(!spec||typeof spec!=='object'||!Object.keys(spec).length||Object.keys(spec).some(k=>!['style','seed','ops'].includes(k)))throw Error('需要 style / seed / ops');
    const base=('style' in spec||'seed' in spec)?generate(spec):current;
    check(base,'没有基础地图，请提供 style 或 seed');
    return edit(base,spec.ops===undefined?[]:spec.ops);
  }
  // The present knight AI operates on one horizontal plane.
  function arena(map){
    const {x,y}=map.spawn;
    check(x>=18&&x<W-18&&y>=14&&y<H-4,'擂台需要出生点左右各 18 格，上方 14 格，下方 4 格');
    return edit(map,[{op:'rect',x:x-17,y:y-14,w:35,h:14,tile:'AIR'},
      {op:'rect',x:x-17,y,w:35,h:4,tile:'BRICK'},
      ...[-17,17].map(dx=>({op:'rect',x:x+dx,y:y-10,w:1,h:10,tile:'STONE'}))]);
  }
  function checkArena(m){
    const {x,y}=m.spawn;
    const need='请先点「整备擂台」，再试战';
    check(x>=18&&x<W-18&&y>=14&&y<H-4,need);
    for(let i=x-17;i<=x+17;i++){
      const edge=Math.abs(i-x)===17;
      check(TILES[m.tiles[y*W+i]].solid,need);
      for(let j=1;j<=(edge?10:14);j++){
        const index=(y-j)*W+i;
        check(TILES[m.tiles[index]].solid===edge&&!m.liquids[index],need);
      }
    }
    return true;
  }
  window.LevelKit={generate,edit,inspect,styles,tiles,stamps,draw,recipe,arena,checkArena};
})();
