// סאונד מסונתז (בלי קבצים): יריות, טעינה, צעדים, פגיעות. כולל כיוון ומרחק.
export class Audio {
  constructor() { this.ctx = null; this.volume = 0.7; }
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    // באפר רעש לשימוש חוזר
    const len = this.ctx.sampleRate * 1.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  // יעד עם עוצמה ופאן לפי מיקום (pan -1..1, gain 0..1)
  out(gain = 1, pan = 0) {
    const g = this.ctx.createGain(); g.gain.value = gain;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p); p.connect(this.master);
    } else g.connect(this.master);
    return g;
  }
  noiseBurst(dest, t, dur, f0, f1, q = 0.8, vol = 1, type = "bandpass") {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  tone(dest, t, dur, f0, f1, vol = 0.5, type = "sine") {
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }

  // ירייה. kind: pistol/smg/rifle/sniper. dist במטרים (0 = השחקן), pan
  shot(kind, dist = 0, pan = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const far = Math.min(1, dist / 70);
    const P = { pistol: [1700, 0.14, 0.7, 150], smg: [2300, 0.1, 0.55, 180], rifle: [1300, 0.2, 0.9, 110], sniper: [800, 0.45, 1.2, 70] }[kind];
    const vol = (dist ? 0.85 / (1 + dist * 0.07) : 0.75) * P[2];
    const d = this.out(vol, pan);
    // ליבה חדה + "בום" נמוך + זנב הדהוד. ממרחק — עמום יותר
    const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 9000 - far * 7000;
    lp.connect(d);
    this.noiseBurst(lp, t, P[1] * 0.5, P[0] * 2.2, P[0] * 0.6, 0.6, 1.0);
    this.noiseBurst(lp, t, P[1] * (1.6 + far * 2), P[0], 200, 0.5, 0.6, "lowpass");
    this.tone(lp, t, P[1] * 0.9, P[3] * 1.4, P[3] * 0.5, 0.9, "triangle");
    if (kind === "sniper" || far > 0.3) this.noiseBurst(lp, t + 0.03, 0.6 + far, 900, 120, 0.4, 0.25, "lowpass");
  }
  click(vol = 0.4, f = 2400) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.out(vol);
    this.noiseBurst(d, t, 0.04, f, f * 0.8, 3, 1);
    this.tone(d, t, 0.03, f / 3, f / 4, 0.4, "square");
  }
  reload(dur) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.out(0.35);
    this.noiseBurst(d, t + 0.1, 0.06, 1500, 900, 4, 1);              // מחסנית יוצאת
    this.noiseBurst(d, t + dur * 0.55, 0.07, 2000, 1200, 4, 1);      // מחסנית נכנסת
    this.noiseBurst(d, t + dur * 0.85, 0.05, 3200, 2600, 5, 1);      // דריכה
    this.tone(d, t + dur * 0.85, 0.05, 700, 500, 0.3, "square");
  }
  dryFire() { this.click(0.35, 3500); }
  step(dist = 0, pan = 0, vol = 0.18) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.out(vol / (1 + dist * 0.25), pan);
    this.noiseBurst(d, t, 0.08, 500 + Math.random() * 300, 150, 1.2, 1, "lowpass");
  }
  jumpLand() { if (!this.ctx) return; const t = this.ctx.currentTime, d = this.out(0.3); this.noiseBurst(d, t, 0.12, 400, 90, 1, 1, "lowpass"); }
  hitmark(head) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.out(head ? 0.5 : 0.3);
    if (head) { this.tone(d, t, 0.25, 2400, 1900, 0.5, "triangle"); this.tone(d, t, 0.2, 3600, 3000, 0.25, "sine"); }
    else this.noiseBurst(d, t, 0.05, 1800, 1200, 2, 1);
  }
  hurt() { if (!this.ctx) return; const t = this.ctx.currentTime, d = this.out(0.45); this.noiseBurst(d, t, 0.18, 900, 200, 1, 1, "lowpass"); this.tone(d, t, 0.15, 160, 90, 0.6, "sine"); }
  impact(dist, pan) { if (!this.ctx) return; const t = this.ctx.currentTime, d = this.out(0.25 / (1 + dist * 0.15), pan); this.noiseBurst(d, t, 0.05, 3000, 1500, 2, 1); }
  whiz(pan) { if (!this.ctx) return; const t = this.ctx.currentTime, d = this.out(0.25, pan); this.noiseBurst(d, t, 0.12, 4000, 1500, 6, 1); }
  buy() { if (!this.ctx) return; const t = this.ctx.currentTime, d = this.out(0.3); this.tone(d, t, 0.08, 900, 900, 0.4, "square"); this.tone(d, t + 0.08, 0.12, 1350, 1350, 0.4, "square"); }
  beep(f = 880, dur = 0.15, vol = 0.3) { if (!this.ctx) return; const t = this.ctx.currentTime, d = this.out(vol); this.tone(d, t, dur, f, f, 0.6, "square"); }
  roundStart() { [0, 0.18, 0.36].forEach((k, i) => setTimeout(() => this.beep(i === 2 ? 1320 : 880, 0.14), k * 1000)); }
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.18, 0.25), i * 130)); }
  lose() { [440, 370, 311, 262].forEach((f, i) => setTimeout(() => this.beep(f, 0.22, 0.22), i * 160)); }
}
