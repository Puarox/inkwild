// 守火试炼：独立于工坊和探索模式。所有时间由固定步长推进。
(() => {
  const IW = window.IW;
  const moves = [
    { cost: 16, wind: .13, cooldown: .28, dmg: 44, range: 90 },
    { cost: 19, wind: .19, cooldown: .32, dmg: 19 },
    { cost: 26, wind: .28, cooldown: .38, dmg: 31 },
    { cost: 33, wind: .34, cooldown: .42, dmg: 74, range: 115, wave: false }
  ];
  class Vigil extends IW.Game {
    onKeyDown(e) {
      if (this.paused || e.repeat) return;
      if (e.code === 'KeyJ' || e.code === 'KeyK') return this.queue(e.code === 'KeyJ' ? 0 : 3, true);
      if (/^(Digit|Numpad)[05-9]$/.test(e.code)) return;
      if (['Space','KeyW','ArrowUp'].includes(e.code) && (this.player.pending || this.player.drink)) return;
      super.onKeyDown(e);
    }
    onWheel(e) { e.preventDefault(); if (!this.paused) this.selectSlot((this.sel + (e.deltaY > 0 ? 1 : 3)) % 4); }
    onMouseDown(e) {
      if (this.paused) return;
      this.onMouseMove(e);
      if (e.button === 0) this.queue(this.sel, false);
    }
    queue(slot, lock) {
      if (!this.boss || this.player.dead) return;
      this.selectSlot(slot);
      this.player.buffer = { slot, lock, ttl: .14 };
    }
    quickHeal() {
      const p = this.player;
      if (!this.boss || p.dead || p.pending || p.drink || p.attackCd || p.dashTime || p.hurtTime || !p.flasks || p.hp === p.maxHp) return;
      p.drink = .72; p.buffer = null;
    }
    damagePlayer(...args) {
      if (!super.damagePlayer(...args)) return false;
      Object.assign(this.player, { pending:null, drink:0, buffer:null, attackAnim:null, invuln:.52 });
      return true;
    }
    updateActions(dt) {
      const p = this.player, b = this.boss;
      if (!b || p.dead) return;
      if (p.drink) {
        p.drink = Math.max(0,p.drink-dt);
        if (!p.drink) { p.flasks--; this.healPlayer(48); p.attackCd = .18; }
      }
      const a = p.pending;
      if (a && (a.time -= dt) <= 0) {
        p.pending = null;
        this.executeAttack(a.item, {...a.aim, ox:p.x, oy:p.y-4});
      }
      const q = p.buffer;
      if (!q) return;
      if ((q.ttl -= dt) <= 0) { p.buffer = null; return; }
      if (p.pending || p.attackCd || p.hurtTime || p.drink || p.dashTime) return;
      p.buffer = null;
      const m = moves[q.slot], src = IW.ITEMS[this.hotbar[q.slot].id];
      if (p.stamina < m.cost) return this.ui.toast('精力不足');
      if (src.weapon.mode === 'bow' && !this.countItem('arrow')) return this.ui.toast('箭已用尽');
      const aim = this.getAim();
      if (q.lock) {
        aim.angle = Math.atan2(b.y-aim.oy,b.x-aim.ox);
        aim.dx = Math.cos(aim.angle); aim.dy = Math.sin(aim.angle);
      }
      p.facing = aim.dx >= 0 ? 1 : -1;
      p.stamina -= m.cost; p.staminaRegenDelay = m.wind + .42;
      p.pending = { time:m.wind, aim, item:{ ...src, weapon:{ ...src.weapon, ...m } } };
      p.attackCd = m.wind + m.cooldown;
    }
    bossPhaseFx(b, phase) {
      this.projectiles = []; b.trail = []; b.target = null;
      IW.audio.sfx('roar'); this.shake(8);
      this.ui.banner(phase === 2 ? '裂瞳 · 二连袭' : '蚀月 · 三连袭', 'PHASE '+phase, '', 'boss');
    }
    aimCharge(b) {
      const {left,right,groundY} = this.app.arena;
      const x = this.player.x + Math.sign(this.player.x-b.x)*32;
      b.target = { x:Math.max(left+40,Math.min(right-40,x)), y:groundY-58 };
    }
    updateBoss(dt) {
      const b = this.boss, p = this.player;
      if (!b || p.dead) return;
      const floor = this.app.arena.groundY;
      b.angle += dt; b.stateT -= dt;
      b.hurtFlash = Math.max(0,b.hurtFlash-dt); b.hurtInvuln = Math.max(0,b.hurtInvuln-dt);
      b.trail = b.trail.filter(t => (t.life -= dt)>0);
      const enter = (state,time) => { b.state = state; b.stateT = time; };
      const warn = time => { enter('telegraph',time); this.aimCharge(b); IW.audio.sfx('roar'); };
      switch (b.state) {
        case 'intro': case 'roar': case 'recover':
          if (b.stateT <= 0) enter('idle',.84);
          break;
        case 'idle': {
          const side = b.x > p.x ? 1 : -1;
          b.x += (p.x+side*240-b.x)*dt*3;
          b.y += (floor-185-b.y)*dt*4;
          if (b.stateT <= 0) {
            if (++b.attackCount % 2 === 0) {
              if (b.phase === 3) this.bossRain(b);
              else this.bossOrbs(b,Math.atan2(p.y-b.y,p.x-b.x));
              enter('idle',1.65);
            } else { b.chargeCombo = b.phase-1; warn(.92); }
          }
          break;
        }
        case 'telegraph':
          if (b.stateT > .25) this.aimCharge(b);
          if (b.stateT <= 0) {
            const dx=b.target.x-b.x, dy=b.target.y-b.y, d=Math.hypot(dx,dy)||1;
            b.chargeDirX=dx/d; b.chargeDirY=dy/d; b.hit=false;
            enter('charge',Math.max(.12,d/940)); IW.audio.sfx('dash');
          }
          break;
        case 'charge': {
          const f = dt / (Math.max(0,b.stateT)+dt);
          b.x += (b.target.x-b.x)*f; b.y += (b.target.y-b.y)*f;
          b.trail.push({x:b.x,y:b.y,life:.2,max:.2});
          if (!b.hit && Math.abs(p.x-b.x)<46 && Math.abs(p.y-b.y)<57) {
            b.hit=true; this.damagePlayer(30+3*b.phase,Math.sign(p.x-b.x)||1,{knock:310});
          }
          if (b.stateT<=0) {
            if (b.chargeCombo>0) { b.chargeCombo--; warn(.65); }
            else enter('recover',1.48-.1*b.phase);
          }
          break;
        }
      }
    }
  }
  IW.Vigil = Vigil;
})();
