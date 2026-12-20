// Every sound is synthesised: a puttering radial engine that follows the
// throttle, wind that follows airspeed, ring chimes, thunder and the
// soft thump of a good landing. No audio files, no network.
export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, chopped by a slow LFO
    // so it putters like a little radial at idle.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const chop = ctx.createOscillator();
    chop.frequency.value = 11;
    const chopGain = ctx.createGain();
    chopGain.gain.value = 0.35;
    chop.connect(chopGain);
    chopGain.connect(this.engineGain.gain);
    this.engineOsc.connect(filter);
    this.engineOsc2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
    chop.start();
    this.chop = chop;

    // Wind: filtered noise, louder the faster the air moves.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = noise;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 480;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();
  }

  update(throttle, speedKnots, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 34 + throttle * 58 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 2, t, 0.08);
    this.chop.frequency.setTargetAtTime(7 + throttle * 16, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying && !this.muted ? 0.05 + throttle * 0.1 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(
      flying && !this.muted ? Math.min(0.14, Math.max(0, (speedKnots - 45) / 900)) : 0, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  ringChime(combo) {
    const base = 660 * Math.pow(1.059, Math.min(combo, 8));
    this.tone(base, 0.5, 'sine', 0.18);
    this.tone(base * 1.5, 0.65, 'sine', 0.12, null, 0.07);
    this.tone(base * 2, 0.8, 'triangle', 0.08, null, 0.14);
  }

  missBuzz() { this.tone(196, 0.35, 'triangle', 0.12, 147); }
  stallHorn() { this.tone(880, 0.16, 'square', 0.045); }
  thunder() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(320, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 1.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.6);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(); src.stop(ctx.currentTime + 1.7);
  }

  thump(hard) {
    this.tone(hard ? 70 : 96, 0.3, 'sine', hard ? 0.3 : 0.18, 44);
    if (hard) this.tone(220, 0.2, 'sawtooth', 0.06, 90);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.15, null, i * 0.13));
  }
}
