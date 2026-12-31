// 暮钟骑士 · 所有距离使用世界坐标，绘图时才缩小一半。
(() => {
  const IW=window.IW;
  const attacks={
    drag:{name:'拖剑上挑',wind:.88,reach:148,damage:26,from:.45,to:-1.36},
    cleave:{name:'迟落重斩',wind:1.34,reach:166,damage:40,from:-2.05,to:.33},
    turn:{name:'回身横扫',wind:.64,reach:158,damage:25,from:-.95,to:.22},
    leap:{name:'跃空砸击',wind:1.12,reach:112,damage:36,from:-1.93,to:.52}
  };
  function enter(b,state,time,cue){
    Object.assign(b,{state,stateT:time,duration:time,cue});
  }
  function prepare(g,b,move){
    const m=attacks[move], a=g.app.arena;
    b.struck=false; b.move=move; b.dir=Math.sign(g.player.x-b.x)||b.dir;
    b.start=b.x; b.landing=Math.max(a.left+40,Math.min(a.right-40,g.player.x-b.dir*46));
    enter(b,'wind',m.wind,m.name);
  }
  function strike(g,b){
    const m=attacks[b.move], p=g.player, dx=(p.x-b.x)*b.dir;
    const slam=b.move==='leap';
    if ((slam?Math.abs(dx)<=m.reach:dx>=-12 && dx<=m.reach) && p.y+p.h/2>b.floor-(slam?70:102)) {
      g.damagePlayer(m.damage+(b.phase===2?5:0),Math.sign(p.x-b.x)||b.dir,{knock:355});
    }
    IW.audio.sfx(slam?'land':'sword'); g.shake(slam?10:4);
    g.spawnParticles(b.x+b.dir*(slam?0:100),b.floor-5,'dust',14,{speed:150,life:.44,kind:'sq'});
    if (slam && b.phase===2) {
      for (const sign of [-1,1]) b.waves.push({x:b.x,sign,life:1.45});
    }
  }
  class Duel extends IW.Vigil {
    startBossFight(){
      if(!this.app.knight) return super.startBossFight();
      const floor=this.app.arena.groundY;
      this.boss={uid:'boss',type:'boss',def:{name:'暮钟骑士',ai:'boss'},knight:true,x:this.player.x+300,y:floor-54,floor,
        r:42,w:64,h:108,hp:960,maxHp:960,phase:1,dir:-1,seq:0,hurtFlash:0,hurtInvuln:0,angle:0,trail:[],waves:[],move:'drag'};
      this.flags.bossSpawned=true;
      enter(this.boss,'intro',1.25,'拔剑'); IW.audio.sfx('bossSummon');
      this.ui.banner('暮钟骑士','THE LAST BELL','','boss');
    }
    hurtBoss(dmg,...args){
      const b=this.boss;
      if(!b?.knight) return super.hurtBoss(dmg,...args);
      if(b.state==='intro'||b.state==='roar') return false;
      b.hp-=dmg; b.hurtFlash=.11; b.hurtInvuln=.05;
      this.floatTexts.push({x:b.x,y:b.y-52,text:String(dmg),kind:'enemy',max:.7,life:.7,vy:-40});
      this.shake(3); IW.audio.sfx('bossHit');
      this.spawnParticles(b.x,b.y,'spark',8,{speed:140,life:.32,kind:'plus'});
      if(b.hp<=0) this.killBoss();
      else if(b.phase===1 && b.hp<=480){
        b.phase=2; b.seq=2; b.y=b.floor-54;
        enter(b,'roar',1.65,'烬火附刃'); this.shake(9); IW.audio.sfx('roar');
        this.ui.banner('二相 · 熔钟','CINDER','','boss');
      }
      return true;
    }
    updateBoss(dt){
      const b=this.boss,p=this.player;
      if(!b?.knight) return super.updateBoss(dt);
      const a=this.app.arena, dx=p.x-b.x, d=Math.abs(dx);
      b.stateT-=dt; b.hurtFlash=Math.max(0,b.hurtFlash-dt); b.hurtInvuln=Math.max(0,b.hurtInvuln-dt);
      const u=Math.min(1,1-b.stateT/b.duration);
      for(const w of b.waves){
        w.life-=dt; w.x+=w.sign*320*dt;
        if(Math.abs(p.x-w.x)<24 && p.y+p.h/2>b.floor-32){
          w.life=0; this.damagePlayer(17,w.sign,{knock:200}); if(p.dead)return;
        }
      }
      b.waves=b.waves.filter(w=>w.life>0 && w.x>a.left && w.x<a.right);
      switch(b.state){
        case 'intro':case 'roar':case 'recover':
          if(u===1) enter(b,'walk',1.55,'拖剑逼近');
          break;
        case 'walk': {
          b.dir=Math.sign(dx)||b.dir;
          const move=['drag','cleave','leap','cleave'][b.seq%4];
          if(d>104) b.x+=b.dir*dt*(b.phase===1?152:194);
          if(d<125 || (move==='leap' && u>.17) || u===1){
            b.seq++; prepare(this,b,d>145?'leap':move);
          }
          break;
        }
        case 'wind':
          if(b.move==='leap'){
            const f=Math.max(0,(u-.29)/.71);
            b.x=b.start+(b.landing-b.start)*f; b.y=b.floor-54-Math.sin(f*Math.PI)*156;
          } else if(b.move==='drag' && u>.63) b.x+=b.dir*dt*142;
          if(b.stateT<.11) b.cue='出剑 · 翻滚';
          if(u===1) enter(b,'swing',.24,attacks[b.move].name);
          break;
        case 'swing':
          if(!b.struck && u>=.5){b.struck=true; strike(this,b);}
          if(u===1){
            b.struck=false;
            if(b.move!=='turn' && b.move!=='leap' && (dx*b.dir<0 || b.phase===2)) prepare(this,b,'turn');
            else enter(b,'recover',b.move==='leap'?1.42:1.05,'破绽 · 反击');
          }
      }
    }
  }
  IW.Duel=Duel;
  IW.drawKnight=function(c,b,g,left,top){
    const t=g.animTime,u=Math.min(1,1-b.stateT/b.duration),fire=b.phase===2;
    const wind=b.state==='wind',swing=b.state==='swing',walk=b.state==='walk',m=attacks[b.move];
    const black='#100f15',light=b.hurtFlash?'#fff':'#e6dac0',steel=b.hurtFlash?'#fff':'#8d91a0',shade='#464555',gold='#d9a457',heat=fire?'#ff6828':'#ffd789';
    function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h);}
    function poly(color,...v){c.fillStyle=color;c.beginPath();for(let i=0;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);c.closePath();c.fill();}
    c.save(); c.translate(Math.round(b.x/2-left),Math.round(b.floor/2-top));
    rect(-23,-1,46,3,'#0009');
    for(const w of b.waves){
      const x=(w.x-b.x)/2;
      for(let i=0;i<8;i++) {const h=4+Math.round(12*Math.abs(Math.sin(i*8+t*20)));rect(x-i*2*w.sign,-h,3,h,'#ed481b');rect(x-i*2*w.sign,-h/2,3,Math.ceil(h/2),'#ffdb68');}
    }
    if(wind){
      const slam=b.move==='leap',x=slam?(b.landing-b.x-m.reach)/2:b.dir<0?-m.reach/2:0,len=slam?m.reach:m.reach/2;
      rect(x,-2,len,2,'#58231d');rect(x,-3,Math.round(len*u),2,b.stateT<.11?'#fff2bf':'#ff6828');
      if(slam)for(const end of [x,x+len])rect(end,-10,2,10,'#ff8d48');
    }
    c.translate(0,Math.round((b.y+54-b.floor)/2)); c.scale(b.dir,1);
    const stride=walk?Math.round(5*Math.sin(t*10)):0;
    for(const side of [-1,1]){
      const x=side*(9+stride);rect(x-5,-21,10,21,black);rect(x-3,-18,6,14,shade);rect(x+1,-15,3,10,steel);rect(x-4,-4,13,4,black);rect(x,-4,8,2,light);rect(x-4,-17,9,5,steel);
    }
    c.translate(0,b.state==='recover'?5:walk?Math.round(Math.cos(t*20)):0);
    const tail=-36+Math.round(Math.sin(t*5)*4);
    poly('#431820',-8,-43,-23,-34,tail,-7,-23,-12,-27,-6,-6,-15,2,-39);
    poly('#a63a26',-9,-42,-21,-34,tail,-7,-18,-26,-15,-13,-6,-26);
    poly(black,-15,-41,14,-41,10,-29,16,-12,0,-16,-15,-11,-10,-29);
    for(let i=0;i<4;i++) {rect(-11+i,-41+i*4,23-i*2,4,shade);rect(-2,-41+i*4,13-i,3,steel);rect(5,-41+i*4,5-i,1,light);}
    for(let i=0;i<3;i++){rect(-11-i,-23+i*4,23+2*i,3,shade);rect(-9-i,-23+i*4,20+2*i,1,steel);}
    rect(-10,-27,21,3,black);rect(0,-27,5,3,gold);
    // 高盔、断缨、面甲和叠片肩甲
    poly('#a63a26',2,-51,-4,-61,-17,-60,-26,-53,-14,-56,-19,-52,-7,-56);
    poly(black,-9,-42,-9,-51,-1,-58,8,-55,12,-47,7,-38);
    poly(steel,-7,-45,-7,-51,0,-56,7,-53,10,-48,6,-40);
    poly(light,0,-56,6,-53,9,-49,4,-50);
    rect(-2,-49,13,4,black);rect(3,-48,8,1,heat);rect(1,-55,2,7,gold);rect(4,-45,2,5,black);
    for(let i=0;i<3;i++){rect(-18+i,-43+i*4,16,5,black);rect(-17+i,-43+i*4,14,4,shade);rect(-16+i,-43+i*4,13,1,i===0?gold:light);}
    let angle=2.76;
    if(wind){const start=m.from<0?2.76-2*Math.PI:2.76;angle=start+(m.from-start)*Math.min(1,u*2.8);}
    if(swing)angle=m.from+(m.to-m.from)*u;
    if(b.state==='recover')angle=m.to+((m.to<0?2.76-2*Math.PI:2.76)-m.to)*u;
    if(b.state==='roar')angle=-Math.PI/2;
    const arm=wind||swing?14:7;
    rect(-7,-35,arm+7,8,black);rect(-5,-34,arm+5,4,steel);
    c.translate(arm,-30);
    if(swing){c.beginPath();c.moveTo(0,0);c.arc(0,0,72,m.from,angle,m.to<m.from);c.fillStyle=fire?'#ff6c285c':'#fff3ce54';c.fill();}
    c.rotate(angle);
    rect(-13,-2,21,4,black);rect(-14,-3,4,6,gold);
    poly(black,5,-6,60,-6,73,0,60,6,5,6);
    poly(fire?'#ac3220':steel,6,-5,58,-5,71,0,58,5,6,5);
    poly(fire?'#ffcb5e':light,6,3,57,3,71,0,58,5,6,5);
    rect(8,-1,50,2,fire?'#ff8b29':shade);rect(4,-11,4,22,gold);rect(5,-8,2,16,light);
    for(let i=-1;i<2;i++)rect(i*4-5,-3,3,6,steel);
    if(fire)for(let i=0;i<19;i++){const h=Math.floor(4+4*Math.sin(13*t+i*4));rect(9+i*3,-5-h,3,h+1,'#ff631d');rect(9+i*3,-5,3,2,'#ffec8b');}
    if(wind&&b.stateT<.11){rect(59,-10,2,20,'#fff');rect(50,-1,20,2,'#fff');}
    c.restore();
  };
})();
