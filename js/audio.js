/* 墨野 INKWILD — 纯 WebAudio 合成音效与极简氛围配乐，不加载任何音频文件 */
(function () {
  'use strict';
  const IW = window.IW;
  class AudioEngine {
    constructor() {
      this.ctx = null; this.master = null; this.musicGain = null; this.sfxGain = null;
      this.enabled = true; this.mood = 'title'; this.step = 0; this.nextTime = 0;
      this.timer = null; this.noiseBuffer = null; this.lastStepAt = 0;
    }
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        const c = this.ctx;
        this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.9 : 0;
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -18; comp.knee.value = 16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
        this.master.connect(comp); comp.connect(c.destination);
        this.musicGain = c.createGain(); this.musicGain.gain.value = 0.28; this.musicGain.connect(this.master);
        this.sfxGain = c.createGain(); this.sfxGain.gain.value = 0.65; this.sfxGain.connect(this.master);
        // 噪声缓冲
        const len = Math.floor(c.sampleRate * 1.2);
        this.noiseBuffer = c.createBuffer(1, len, c.sampleRate);
        const d = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.nextTime = c.currentTime + 0.15;
        if (!this.timer) this.timer = setInterval(() => this.schedule(), 180);
        return true;
      } catch (e) { this.ctx = null; return false; }
    }
    setEnabled(v) {
      this.enabled = !!v;
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(this.enabled ? 0.9 : 0, this.ctx.currentTime, 0.04);
      }
    }
    setMood(m) { if (this.mood !== m) { this.mood = m; this.step = 0; } }
    // —— 底层合成
    tone(freq, dur, opt) {
      if (!this.ensure() || !this.enabled) return;
      opt = opt || {};
      const c = this.ctx, t = (opt.at || c.currentTime) + (opt.delay || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = opt.type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (opt.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t + dur);
      const vol = opt.vol == null ? 0.2 : opt.vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (opt.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(opt.bus || this.sfxGain);
      o.start(t); o.stop(t + dur + 0.03);
    }
    noise(dur, opt) {
      if (!this.ensure() || !this.enabled) return;
      opt = opt || {};
      const c = this.ctx, t = (opt.at || c.currentTime) + (opt.delay || 0);
      const src = c.createBufferSource(); src.buffer = this.noiseBuffer; src.loop = true;
      const f = c.createBiquadFilter(); f.type = opt.filter || 'lowpass'; f.frequency.setValueAtTime(opt.freq || 900, t);
      if (opt.toFreq) f.frequency.exponentialRampToValueAtTime(opt.toFreq, t + dur);
      f.Q.value = opt.q || 0.7;
      const g = c.createGain(); const vol = opt.vol == null ? 0.15 : opt.vol;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (opt.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(opt.bus || this.sfxGain);
      src.start(t); src.stop(t + dur + 0.03);
    }
    sfx(name, p) {
      if (!this.ensure() || !this.enabled) return;
      p = p || {};
      switch (name) {
        case 'click': this.tone(520, 0.045, { type: 'square', vol: 0.06, to: 400 }); break;
        case 'select': this.tone(660, 0.06, { type: 'triangle', vol: 0.1, to: 880 }); break;
        case 'jump': this.tone(280, 0.14, { type: 'triangle', vol: 0.14, to: 560 }); break;
        case 'dash': this.noise(0.2, { filter: 'bandpass', freq: 1400, toFreq: 320, vol: 0.18, q: 0.9 }); this.tone(180, 0.12, { type: 'sawtooth', vol: 0.06, to: 80 }); break;
        case 'land': this.noise(0.09, { filter: 'lowpass', freq: 300, vol: 0.14 }); break;
        case 'step': this.noise(0.035, { filter: 'lowpass', freq: 380, vol: 0.04 }); break;
        case 'dig': this.noise(0.05, { filter: 'bandpass', freq: 700 + Math.random() * 500, vol: 0.12, q: 1.2 }); this.tone(160 + Math.random() * 70, 0.04, { type: 'square', vol: 0.035 }); break;
        case 'break': this.noise(0.16, { filter: 'lowpass', freq: 1100, toFreq: 250, vol: 0.24 }); this.tone(120, 0.11, { type: 'triangle', vol: 0.15, to: 60 }); break;
        case 'place': this.tone(190, 0.07, { type: 'triangle', vol: 0.16, to: 130 }); this.noise(0.04, { filter: 'lowpass', freq: 700, vol: 0.1 }); break;
        case 'pickup': this.tone(740 + (p.n || 0) * 30, 0.06, { type: 'triangle', vol: 0.11, to: 980 }); this.tone(1100, 0.09, { type: 'sine', vol: 0.07, delay: 0.05 }); break;
        case 'craft': this.tone(440, 0.08, { type: 'triangle', vol: 0.13 }); this.tone(660, 0.09, { type: 'triangle', vol: 0.12, delay: 0.07 }); this.noise(0.07, { filter: 'highpass', freq: 2000, vol: 0.05, delay: 0.07 }); break;
        case 'eat': this.noise(0.07, { filter: 'bandpass', freq: 900, vol: 0.12 }); this.tone(300, 0.12, { type: 'sine', vol: 0.13, to: 520, delay: 0.08 }); break;
        case 'heal': this.tone(523, 0.2, { type: 'sine', vol: 0.1 }); this.tone(659, 0.25, { type: 'sine', vol: 0.1, delay: 0.09 }); this.tone(784, 0.35, { type: 'sine', vol: 0.09, delay: 0.18 }); break;
        case 'hurt': this.tone(170, 0.2, { type: 'sawtooth', vol: 0.16, to: 62 }); this.noise(0.13, { filter: 'lowpass', freq: 600, vol: 0.2 }); break;
        case 'sword': this.noise(0.14, { filter: 'bandpass', freq: 900 + (p.pitch || 0), toFreq: 2900, vol: 0.18, q: 1.4 }); this.tone(320, 0.08, { type: 'triangle', vol: 0.045, to: 520 }); break;
        case 'mobHit': this.noise(0.09, { filter: 'bandpass', freq: 520 + Math.random() * 280, vol: 0.18, q: 1.5 }); this.tone(140, 0.09, { type: 'square', vol: 0.07, to: 80 }); break;
        case 'mobDie': this.tone(240, 0.22, { type: 'triangle', vol: 0.12, to: 55 }); this.noise(0.18, { filter: 'lowpass', freq: 900, toFreq: 180, vol: 0.16 }); break;
        case 'shoot': this.tone(420, 0.09, { type: 'triangle', vol: 0.12, to: 880 }); this.noise(0.05, { filter: 'highpass', freq: 2500, vol: 0.045 }); break;
        case 'magic': this.tone(620, 0.22, { type: 'sine', vol: 0.13, to: 1310 }); this.tone(930, 0.28, { type: 'sine', vol: 0.06, to: 1400, delay: 0.03 }); break;
        case 'error': this.tone(190, 0.12, { type: 'square', vol: 0.07 }); this.tone(150, 0.15, { type: 'square', vol: 0.06, delay: 0.1 }); break;
        case 'open': this.tone(360, 0.07, { type: 'triangle', vol: 0.1, to: 520 }); this.noise(0.07, { filter: 'highpass', freq: 1600, vol: 0.05 }); break;
        case 'close': this.tone(420, 0.07, { type: 'triangle', vol: 0.08, to: 280 }); break;
        case 'bossSummon': this.tone(55, 1.3, { type: 'sawtooth', vol: 0.24, to: 38 }); this.noise(1.2, { filter: 'lowpass', freq: 240, toFreq: 90, vol: 0.25 }); this.tone(220, 0.8, { type: 'sine', vol: 0.1, to: 110 }); break;
        case 'bossHit': this.tone(90, 0.16, { type: 'square', vol: 0.12, to: 50 }); this.noise(0.12, { filter: 'bandpass', freq: 700, vol: 0.18 }); break;
        case 'bossDie': this.noise(1.4, { filter: 'lowpass', freq: 1600, toFreq: 70, vol: 0.35 }); this.tone(80, 1.2, { type: 'sawtooth', vol: 0.2, to: 30 }); this.tone(523, 0.5, { type: 'sine', vol: 0.1, delay: 0.5 }); break;
        case 'waystone': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.7, { type: 'sine', vol: 0.12, delay: i * 0.14 })); this.noise(0.8, { filter: 'highpass', freq: 3000, vol: 0.045 }); break;
        case 'death': this.tone(220, 0.7, { type: 'sawtooth', vol: 0.14, to: 45 }); this.tone(110, 1.0, { type: 'triangle', vol: 0.15, to: 35 }); break;
        case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => { this.tone(f, 0.9, { type: 'triangle', vol: 0.13, delay: i * 0.16 }); this.tone(f * 2, 0.7, { type: 'sine', vol: 0.045, delay: i * 0.16 }); }); break;
        case 'rest': this.tone(392, 0.5, { type: 'sine', vol: 0.1 }); this.tone(523, 0.6, { type: 'sine', vol: 0.08, delay: 0.15 }); break;
        case 'roar': this.tone(85, 0.8, { type: 'sawtooth', vol: 0.18, to: 45 }); this.noise(0.7, { filter: 'lowpass', freq: 500, toFreq: 120, vol: 0.22 }); break;
        case 'explode': this.noise(0.45, { filter: 'lowpass', freq: 1400, toFreq: 70, vol: 0.32 }); this.tone(90, 0.35, { type: 'triangle', vol: 0.18, to: 35 }); break;
      }
    }
    // —— 生成式配乐
    schedule() {
      const c = this.ctx;
      if (!c) return;
      if (c.state !== 'running') return;
      const now = c.currentTime;
      if (this.nextTime < now - 0.2) this.nextTime = now + 0.08;
      const cfg = {
        title: { bpm: 62, scale: [50, 52, 55, 57, 60, 62, 64, 67, 69, 72], pat: [0, -1, 2, -1, 4, -1, 3, 2, 0, -1, 5, -1, 4, 3, 2, -1, 0, -1, 2, 4, 6, -1, 5, 4, 3, -1, 2, 1, 0, -1, -1, -1], leadEvery: 1, leadVol: 0.15, bass: [0, -1, -1, -1, 4, -1, -1, -1, 0, -1, -1, -1, 5, -1, -1, -1], dark: false },
        day: { bpm: 76, scale: [55, 57, 60, 62, 64, 67, 69, 72, 74, 76], pat: [0, 2, 4, 3, -1, 5, 4, 2, 0, 2, 4, 6, 5, 4, 3, -1, 2, 4, 5, 7, 6, 5, 4, 2, 3, 4, 2, 1, 0, -1, 2, -1], leadEvery: 1, leadVol: 0.125, bass: [0, -1, -1, -1, 3, -1, -1, -1, 0, -1, -1, -1, 5, -1, 4, -1], dark: false },
        night: { bpm: 58, scale: [43, 45, 48, 50, 52, 55, 57, 60, 62, 64], pat: [0, -1, -1, 2, -1, 4, -1, -1, 3, -1, 2, -1, 0, -1, -1, -1, 2, -1, 4, -1, 5, -1, 4, 3, -1, 2, -1, -1, 0, -1, -1, -1], leadEvery: 2, leadVol: 0.11, bass: [0, -1, -1, -1, -1, -1, -1, -1, 3, -1, -1, -1, -1, -1, 2, -1], dark: true },
        cave: { bpm: 54, scale: [38, 40, 43, 45, 47, 50, 52, 55, 57, 59], pat: [0, -1, -1, -1, 2, -1, -1, 4, -1, -1, 3, -1, -1, 2, -1, -1, 0, -1, 5, -1, -1, 4, -1, -1, 2, -1, -1, 3, -1, 1, -1, -1], leadEvery: 2, leadVol: 0.105, bass: [0, -1, -1, -1, -1, -1, -1, -1, -1, -1, 3, -1, -1, -1, -1, -1], dark: true },
        boss: { bpm: 108, scale: [45, 47, 50, 52, 53, 56, 57, 59, 62, 64], pat: [0, 0, 2, 0, 3, 2, 4, -1, 5, 4, 3, 2, 3, 2, 1, 0, 0, 0, 2, 0, 3, 4, 5, -1, 6, 5, 4, 3, 4, 3, 2, 1], leadEvery: 1, leadVol: 0.11, bass: [0, -1, 0, -1, 4, -1, 0, -1, 0, -1, 0, 3, 4, -1, 2, -1], dark: true },
        victory: { bpm: 70, scale: [55, 57, 60, 62, 64, 67, 69, 72, 74, 76], pat: [0, 2, 4, 6, 5, -1, 4, 3, 2, 4, 5, 7, 8, -1, 7, 5, 4, 5, 6, 8, 7, 6, 5, 4, 3, 2, 4, 5, 6, -1, 4, 0], leadEvery: 1, leadVol: 0.125, bass: [0, -1, -1, -1, 4, -1, -1, -1, 0, -1, -1, -1, 5, -1, 3, -1], dark: false }
      }[this.mood] || null;
      if (!cfg) return;
      const stepDur = 60 / cfg.bpm / 2;
      while (this.nextTime < now + 0.45) {
        const s = this.step % 32, t = this.nextTime;
        const idx = cfg.pat[s];
        if (idx >= 0) {
          const midi = cfg.scale[idx % cfg.scale.length] + 12;
          this.musicNote(midi, t, stepDur * (cfg.leadEvery > 1 ? 1.9 : 1.5), cfg.leadVol, 'triangle');
          if (cfg.leadEvery === 1 && s % 4 === 2) this.musicNote(midi + 12, t + stepDur * 0.5, stepDur * 0.8, cfg.leadVol * 0.28, 'sine');
        }
        const b = cfg.bass[s % 16];
        if (b >= 0) this.musicNote(cfg.scale[b] - (cfg.dark ? 0 : 0), t, stepDur * 3.4, cfg.leadVol * 0.72, 'sine');
        if (this.mood === 'boss') {
          this.musicNoise(t, 0.08, s % 2 === 0 ? 0.09 : 0.05, 380);
          if (s % 4 === 0) this.musicNote(cfg.scale[0] - 12, t, 0.25, 0.1, 'sawtooth');
        } else if (s % 16 === 0) {
          this.musicNoise(t, 0.3, 0.028, 240);
        }
        this.nextTime += stepDur;
        this.step++;
      }
    }
    musicNote(midi, t, dur, vol, type) {
      const c = this.ctx; if (!c) return;
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.3), t + 0.035);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.16), t + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.musicGain);
      o.start(t); o.stop(t + dur + 0.05);
    }
    musicNoise(t, dur, vol, freq) {
      const c = this.ctx; if (!c || !this.noiseBuffer) return;
      const src = c.createBufferSource(); src.buffer = this.noiseBuffer; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.4, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.musicGain);
      src.start(t); src.stop(t + dur + 0.03);
    }
  }
  IW.audio = new AudioEngine();
})();
