// audio.js — small synthesized sounds: a click for the UI, a pop when
// things spawn, a wooden thud scaled by impact, and a proper boom for
// the bomb. All WebAudio, no files, created on first user gesture.

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slide = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  noise(dur, gain = 0.2, freq = 800) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t);
  }

  click() { this.tone(660, 0.05, 'square', 0.05); }
  pop() { this.tone(300, 0.12, 'sine', 0.14, 320); }
  thud(strength = 0.1) {
    this.noise(0.09, Math.min(0.22, 0.04 + strength), 500);
    this.tone(90, 0.08, 'sine', Math.min(0.15, strength));
  }
  boom() {
    this.noise(0.5, 0.4, 300);
    this.tone(70, 0.45, 'sine', 0.3, -40);
  }
  cheer() {
    this.tone(523, 0.1, 'triangle', 0.1);
    setTimeout(() => this.tone(659, 0.1, 'triangle', 0.1), 90);
    setTimeout(() => this.tone(784, 0.16, 'triangle', 0.12), 180);
  }
}
