// The optional ambient sound: a soft, low drone made with the Web Audio API (no sound files). Off by default; the
// AudioContext is only made when the visitor clicks "♪" (browsers also require that). Every Market Pulse lifts the
// pitch a little; it then sinks back slowly.
//
//   const drone = new AmbientDrone(); await drone.start(); drone.bump(); drone.stop();
const BASE_HZ = 55;            // a low A
const MAX_LIFT = 0.5;          // at most half again higher
const VOLUME = 0.05;

export default class AmbientDrone {
  constructor() {
    this.context = null;
    this.lift = 0;
    this.lastBump = 0;
  }

  // Make the sound: three soft oscillators through a low-pass filter that slowly breathes, fading in over 2 s.
  async start() {
    if (this.context) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    const ctx = new Context();
    await ctx.resume();
    const now = ctx.currentTime;
    this.master = ctx.createGain();
    this.master.gain.setValueAtTime(0, now);
    this.master.gain.linearRampToValueAtTime(VOLUME, now + 2);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoDepth.gain.value = 160;
    lfo.connect(lfoDepth).connect(filter.frequency);
    filter.connect(this.master).connect(ctx.destination);
    this.voices = [[1, "sine", 1], [1.5, "sine", 0.6], [2, "triangle", 0.25]].map(([ratio, type, level]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = BASE_HZ * ratio;
      osc.detune.value = ratio === 1.5 ? 4 : 0;
      gain.gain.value = level;
      osc.connect(gain).connect(filter);
      osc.start(now);
      return { osc, ratio };
    });
    lfo.start(now);
    this.lfo = lfo;
    this.context = ctx;
  }

  // A burst happened: lift the pitch a little (less the higher it already is), then let it sink back.
  bump() {
    const ctx = this.context;
    if (!ctx) return;
    const now = ctx.currentTime;
    const sunk = Math.exp(-(now - this.lastBump) / 12);           // how much of the last lift is left
    this.lift = Math.min(MAX_LIFT, this.lift * sunk + 0.04);
    this.lastBump = now;
    for (const { osc, ratio } of this.voices) {
      const hz = osc.frequency;
      hz.cancelScheduledValues(now);
      hz.setValueAtTime(hz.value, now);
      hz.setTargetAtTime(BASE_HZ * ratio * (1 + this.lift), now, 0.35);
      hz.setTargetAtTime(BASE_HZ * ratio, now + 2, 12);
    }
  }

  // Fade out and close the AudioContext.
  stop() {
    const ctx = this.context;
    if (!ctx) return;
    this.context = null;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.4);
    setTimeout(() => ctx.close().catch(() => {}), 500);
    this.lift = 0;
  }
}
