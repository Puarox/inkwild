(() => {
  const $=id=>document.getElementById(id), f=window.INK_FORGE;
  const q=$('recipe'), code=$('code'), report=$('report');
  code.value=JSON.stringify({style:'arena',seed:'ashen-bell',ops:[{op:'stamp',id:'ruin_arch',x:93,y:44},{op:'rect',x:104,y:41,w:5,h:1,tile:'PLATFORM'}]},null,2);
  f.applyRecipe=input=>f.commitMap(LevelKit.recipe(input,f.map));
  $('recipe-btn').onclick=()=>q.showModal();
  $('inspect').onclick=()=>{report.textContent=JSON.stringify(LevelKit.inspect(f.map),null,2)};
  $('apply').onclick=()=>{try{const spec=JSON.parse(code.value);f.applyRecipe(spec);if(spec.style)$('style').value=spec.style;$('inspect').click();report.textContent='✓ 已应用，可撤销\n'+report.textContent}catch(e){report.textContent='✕ '+e.message}};
  $('close').onclick=()=>q.close();
  $('new-level').onclick=f.generateFromInput;
  document.querySelectorAll('.kit [data-tool]').forEach(b=>b.onclick=()=>f.setTool(b.dataset.tool));
  $('arena-btn').title='在出生点左右各 17 格铺平擂台，保留像素布景，可撤销';
  $('arena-btn').onclick=()=>{try{f.commitMap(LevelKit.arena(f.map));f.showToast('已铺平出生区，可按 Ctrl+Z 撤销')}catch(err){f.showToast(err.message,'error')}};
  let fight;
  $('fight-btn').onclick=()=>{
    try{LevelKit.checkArena(f.map);fight=window.open('index.html?forge=1','_blank');if(!fight)throw Error('请允许打开试玩窗口')}
    catch(err){f.showToast(err.message,'error')}
  };
  window.addEventListener('message',e=>{
    const fromBattle=e.source===fight && (location.protocol==='file:' ? e.origin==='null' : e.origin===location.origin);
    if(fight && fromBattle && e.data==='ink:ready'){
      fight.postMessage({type:'ink:level',map:f.core.exportObject(f.map)},location.protocol==='file:'?'*':location.origin);fight=null;
    }
  });
  $('art-btn').onclick=()=>$('art-file').click();
  $('art-file').onchange=async e=>{
    try{const file=e.target.files[0];if(!file)return;
      f.state.sprite=PixelKit.validate(JSON.parse(await file.text()));f.setTool('decor');f.showToast('点击地面放置布景，可重复放置');
    }catch(err){f.showToast(err.message,'error')}finally{e.target.value=''}
  };
})();
