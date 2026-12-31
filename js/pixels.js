(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const kit = window.PixelKit;
  const names = {knight:'骑士', sword:'长剑', tree:'古树', shrine:'神龛', crystal:'水晶', banner:'旗帜', gloamling:'墨魇', bonecrow:'骨鸦', thornhound:'棘犬', emberwisp:'烛魇', bellgolem:'钟傀'};
  const familyNames = {monsters:'怪物', props:'器物'};
  const icons = {
    map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',
    sword:'M3 21l6-6m-5-3 8 8M7 15 17 3l5-1-1 5-12 10',
    layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    canvas:'M3 3h18v18H3zM3 8h18M8 8v13', eye:'M1 12Q12-5 23 12Q12 29 1 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    palette:'M21 10c0-5-5-8-10-8a10 10 0 0 0 0 20c6 0-1-7 5-7q5 0 5-5ZM7 9h1m3-3h1m3 3h1M6 14h1',
    pen:'M3 21l1-5L18 2l4 4L8 20zM15 5l4 4', erase:'M9 20l-6-6L15 2l7 7-11 11zM8 9l7 7m-5 4h11',
    fill:'M3 12l9-9 9 9-9 9zM3 12h18M5 2l7 8m9 7v3', pick:'M4 17 16 5l3 3-12 12H4zM14 4l6 6m-3-4 4-4',
    line:'M3 21 21 3M2 19h3v3H2zM19 2h3v3h-3z', rect:'M3 5h18v14H3z', flip:'M12 2v20M8 6v12H2zM16 6v12h6z',
    grid:'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18', undo:'M3 10h11q7 0 7 9M9 4l-6 6 6 6', redo:'M21 10H10q-7 0-7 9M15 4l6 6-6 6',
    dice:'M3 3h18v18H3zM7 7h1m8 0h1m-5 5h.5M7 17h1m8 0h1', spark:'M9 5q0 9 8 9-8 0-8 8 0-8-8-8 8 0 8-9ZM18 2v8m-4-4h8',
    upload:'M12 16V2m-6 6 6-6 6 6M3 16v5h18v-5',download:'M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5',code:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',plus:'M12 4v16M4 12h16'
  };
  for (const el of all('[data-icon]')) {
    el.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[el.dataset.icon]}"/></svg>`);
  }
  const art = $('art'), frame = $('frame'), stage = $('stage');
  const past = [], future = [];
  let doc, stroke, timer, tool = 'pixel', color = 'a', cell = 1, family = 'monsters';
  const width = () => doc.rows[0].length, height = () => doc.rows.length;
  function notify(message) {
    $('notice').textContent = message;
    $('notice').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => $('notice').hidden = true, 2600);
  }
  function paint(canvas, sprite) {
    canvas.width = sprite.rows[0].length;
    canvas.height = sprite.rows.length;
    const ctx = canvas.getContext('2d');
    sprite.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] !== '.') {
        ctx.fillStyle = sprite.palette[row[x]];
        ctx.fillRect(x,y,1,1);
      }
    });
  }
  function fit() {
    cell = Math.max(1, Math.floor(Math.min((stage.clientWidth-34)/width(), (stage.clientHeight-34)/height())));
    frame.style.width = width()*cell+'px';
    frame.style.height = height()*cell+'px';
    frame.style.setProperty('--cell', cell+'px');
    $('zoom').textContent = cell+'×';
    const preview = $('preview'), box = preview.parentElement;
    const factor = Math.max(1,Math.floor(.9*Math.min(box.clientWidth/width(),box.clientHeight/height())));
    preview.style.width = factor*width()+'px';
    preview.style.height = factor*height()+'px';
  }
  function show(sprite) {
    paint(art,sprite);
    paint($('preview'),sprite);
  }
  function selectTool(button) {
    tool = button.dataset.tool;
    for (const b of all('[data-tool]')) b.setAttribute('aria-pressed',b===button);
    $('toolName').textContent = button.title.split(' ')[0];
  }
  function selectColor(key) {
    color = key;
    for (const b of $('palette').children) b.setAttribute('aria-pressed',b.dataset.key===key);
    $('tint').disabled = !key;
    $('tint').value = doc.palette[key] || '#edbb80';
    $('hex').textContent = key ? key+' · '+doc.palette[key].toUpperCase() : '请先新增颜色';
  }
  function palette() {
    $('palette').replaceChildren();
    const keys = Object.keys(doc.palette);
    for (const key of keys) {
      const b = document.createElement('button');
      b.dataset.key = key;
      b.title = key+' · '+doc.palette[key];
      b.setAttribute('aria-label',b.title);
      b.style.background = doc.palette[key];
      b.onclick = () => {
        selectColor(key);
        if (tool==='erase'||tool==='pick') selectTool(all('[data-tool]')[0]);
      };
      $('palette').append(b);
    }
    $('count').textContent = keys.length+' COLORS';
    selectColor(keys.includes(color) ? color : keys[0]);
  }
  function refresh() {
    stroke = null;
    $('size').textContent = `${width()} × ${height()} px ▾`;
    $('undo').disabled = !past.length;
    $('redo').disabled = !future.length;
    const docFamily = kit.families.monsters.includes(doc.kind) ? 'monsters' : 'props';
    if (docFamily !== family || !$('gallery').children.length) setFamily(docFamily);
    for (const b of $('gallery').children) b.setAttribute('aria-pressed',doc.kind===b.dataset.kind);
    if (typeof doc.seed==='number'||typeof doc.seed==='string') $('seed').value = doc.seed;
    show(doc);
    fit();
    palette();
  }
  // PixelKit edits are immutable. Each history entry represents one complete gesture.
  function commit(next) {
    kit.validate(next);
    if (doc) past.push(doc);
    if (past.length>80) past.shift();
    future.length = 0;
    doc = next;
    refresh();
  }
  function travel(from,to) {
    if (!from.length) return;
    to.push(doc);
    doc = from.pop();
    refresh();
  }
  $('undo').onclick = () => travel(past,future);
  $('redo').onclick = () => travel(future,past);
  $('flipX').onclick = () => commit(kit.edit(doc,[{op:'mirror',axis:'x'}]));
  $('flipY').onclick = () => commit(kit.edit(doc,[{op:'mirror',axis:'y'}]));
  $('grid').onclick = () => {
    $('mesh').hidden = !$('mesh').hidden;
    $('grid').setAttribute('aria-pressed',!$('mesh').hidden);
  };
  for (const b of all('[data-tool]')) {
    b.setAttribute('aria-label',b.title);
    b.onclick = () => selectTool(b);
  }
  $('tint').onchange = () => commit(kit.edit(doc,[{op:'palette',key:color,value:$('tint').value}]));
  $('add').onclick = () => {
    const key = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].find(k=>!doc.palette[k]);
    if (!key) return notify('字母和数字色号均已使用');
    color = key;
    commit(kit.edit(doc,[{op:'palette',key,value:'#edbb80'}]));
    $('palette').lastChild.scrollIntoView({block:'nearest'});
    $('tint').click();
  };
  function point(e) {
    const r = art.getBoundingClientRect();
    const x = Math.max(0,Math.min(width()-1,Math.floor((e.clientX-r.left)/cell)));
    const y = Math.max(0,Math.min(height()-1,Math.floor((e.clientY-r.top)/cell)));
    $('xy').textContent = `X ${x} · Y ${y}`;
    $('cursor').hidden = false;
    $('cursor').style.transform = `translate(${x*cell}px,${y*cell}px)`;
    return {x,y};
  }
  function extend({x,y}) {
    const s = stroke;
    const a = s.last || s.start;
    if (s.last && x===a.x && y===a.y) return;
    let op;
    if (s.mode==='rect') {
      op = {op:'rect',x:Math.min(x,a.x),y:Math.min(y,a.y),w:Math.abs(x-a.x)+1,h:Math.abs(y-a.y)+1};
    } else op = {op:'line', ...a, x2:x, y2:y};
    s.image = kit.edit(s.last ? s.image : doc,[{...op,color:s.color}]);
    if (s.mode==='pixel'||s.mode==='erase') s.last = {x,y};
    show(s.image);
  }
  art.oncontextmenu = e => e.preventDefault();
  art.onpointerdown = e => {
    if (stroke || (e.button!==0 && e.button!==2)) return;
    e.preventDefault();
    const start = point(e), mode = e.button===2 ? 'erase' : e.altKey ? 'pick' : tool;
    if (mode==='pick') {
      const key = doc.rows[start.y][start.x];
      if (key==='.') return notify('此处透明');
      selectColor(key);
      if (tool==='pick') selectTool(all('[data-tool]')[0]);
      return;
    }
    if (!color && mode!=='erase') return notify('请先新增颜色');
    if (mode==='fill') return commit(kit.edit(doc,[{op:'fill',...start,color}]));
    art.setPointerCapture(e.pointerId);
    stroke = {id:e.pointerId,start,mode,color:mode==='erase'?'.':color};
    extend(start);
  };
  art.onpointermove = e => {
    if (!stroke) point(e);
    else if (e.pointerId===stroke.id) extend(point(e));
  };
  art.onpointerup = e => {
    if (stroke?.id!==e.pointerId) return;
    extend(point(e));
    commit(stroke.image);
  };
  art.onlostpointercapture = e => {
    if (stroke?.id===e.pointerId) { stroke=null; show(doc); }
  };
  art.onpointerleave = () => { $('cursor').hidden=true; $('xy').textContent='X – · Y –'; };
  function generate(kind) {
    commit(kit.generate({kind,seed:$('seed').value}));
  }
  function renderGallery() {
    $('gallery').replaceChildren();
    for (const kind of kit.families[family]) {
      const b = document.createElement('button'), c = document.createElement('canvas');
      paint(c,kit.generate({kind,seed:2026}));
      b.dataset.kind = kind;
      b.append(c,names[kind]);
      b.onclick = () => generate(kind);
      $('gallery').append(b);
    }
  }
  function setFamily(next) {
    family = next;
    for (const b of $('families').children) {
      const active = b.dataset.family === family;
      b.setAttribute('aria-selected', active);
      b.tabIndex = active ? 0 : -1;
    }
    renderGallery();
  }
  for (const [key,label] of Object.entries(familyNames)) {
    const b = document.createElement('button');
    b.type = 'button'; b.role = 'tab'; b.dataset.family = key; b.textContent = label + ' · ' + kit.families[key].length;
    b.onclick = () => { setFamily(key); generate(kit.families[key][0]); };
    $('families').append(b);
  }
  $('generator').onsubmit = e => {e.preventDefault(); generate(kit.kinds.includes(doc.kind)?doc.kind:'knight');};
  $('dice').onclick = () => { $('seed').value = Math.floor(Math.random()*1000000); $('generator').requestSubmit(); };
  $('size').onclick = () => {
    $('w').value = width();
    $('h').value = height();
    $('dimensions').showModal();
  };
  $('resize').onsubmit = e => {
    e.preventDefault();
    const w = +$('w').value, h = +$('h').value, blank = e.submitter===$('blank');
    const rows = Array.from({length:h},(_,y)=>(blank?'':doc.rows[y]||'').slice(0,w).padEnd(w,'.'));
    commit(blank ? {format:doc.format,palette:doc.palette,rows} : {...doc,rows});
    $('dimensions').close();
  };
  all('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  $('import').onclick = () => { $('error').textContent=''; $('exchange').showModal(); $('source').focus(); };
  $('browse').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    try { $('source').value = await file.text(); $('error').textContent=''; }
    catch { $('error').textContent='无法读取文件'; }
    $('file').value='';
  };
  $('load').onsubmit = e => {
    e.preventDefault();
    try {
      const text = $('source').value.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'');
      commit(JSON.parse(text));
      $('exchange').close();
      notify('素材已导入');
    } catch(err) { $('error').textContent='导入失败：'+err.message; }
  };
  function download(blob,ext) {
    const a = document.createElement('a');
    a.download = 'ink-sprite.'+ext;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  $('json').onclick = () => download(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}),'json');
  $('png').onclick = () => art.toBlob(blob=>download(blob,'png'));
  document.addEventListener('keydown',e=>{
    if (document.querySelector('dialog[open]') || e.target.matches('input,textarea') || stroke || e.altKey) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey||e.metaKey) {
      if (key!=='z' && key!=='y') return;
      e.preventDefault();
      $(key==='y'||e.shiftKey?'redo':'undo').click();
    } else if (key==='h') $('grid').click();
    else all('[data-tool]')['begilr'.indexOf(key)]?.click();
  });
  selectTool(all('[data-tool]')[0]);
  setFamily('monsters');
  generate('gloamling');
  new ResizeObserver(fit).observe(stage);
  window.PixelStudio = {
    load(sprite) { commit(structuredClone(sprite)); return structuredClone(doc); },
    get() { return structuredClone(doc); }
  };
})();
