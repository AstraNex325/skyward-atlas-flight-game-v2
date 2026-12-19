// Skyward Atlas II — procedural WebAudio: engine hum tied to throttle,
// wind rush tied to airspeed, chimes for objectives, thunder in the storm,
// stall buzzer, trap clunk. No audio files, everything synthesized.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 72;
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 36;
    this.subOsc = sub;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); sub.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); sub.start();
    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    const wind = ctx.createBufferSource();
    wind.buffer = buffer; wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(windFilter); windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wind.start();
  }
  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 52 + throttle * 118 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.14, speed * 0.0011) : 0, t, 0.15);
  }
  tone(freq, dur = 0.18, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  chime(quality) {
    if (quality === 'centre') { this.tone(880, 0.16, 'sine', 0.18); this.tone(1318, 0.24, 'sine', 0.16, 0.07); }
    else if (quality === 'rim') this.tone(659, 0.16, 'triangle', 0.15);
    else this.tone(220, 0.22, 'triangle', 0.13, 0, 164);
  }
  thud(hard = false) {
    this.tone(hard ? 58 : 74, 0.32, 'sine', hard ? 0.4 : 0.26, 0, 38);
    this.noiseBurst(0.16, hard ? 0.3 : 0.16, 300);
  }
  noiseBurst(dur, gain, freq) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(); src.stop(ctx.currentTime + dur + 0.02);
  }
  thunder() {
    this.noiseBurst(1.5, 0.34, 140);
    this.tone(46, 1.3, 'sine', 0.22, 0.05, 30);
  }
  stallBuzzer() { this.tone(1180, 0.09, 'square', 0.045); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.17, i * 0.11));
  }
  click() { this.tone(740, 0.05, 'triangle', 0.07); }
}
