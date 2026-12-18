// Neon Drift — מרוץ דריפט ניאון מלמעלה. משחק מקורי של gogli.
{
const $ = s => document.querySelector(s);
const cv = $("#c"), ctx = cv.getContext("2d");
let W = 0, H = 0, DPR = 1;
function resize() { DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
addEventListener("resize", resize); resize();
const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem("neondrift:" + k)); return v ?? d; } catch { return d; } },
                set(k, v) { try { localStorage.setItem("neondrift:" + k, JSON.stringify(v)); } catch {} } };

// ---------------- מסלולים ----------------
const TRACKS = [
  { name: "לולאת החוף", pts: [[300,820],[520,330],[1100,220],[1700,330],[2100,700],[1950,1250],[1350,1380],[1120,980],[720,1320]], hue: 190, ai: 0.9 },
  { name: "סיכות ראש", pts: [[260,420],[900,260],[1500,520],[2150,320],[2220,900],[1720,1000],[2120,1420],[1300,1460],[820,1120],[380,1420],[210,920]], hue: 300, ai: 0.96 },
  { name: "הספירלה", pts: [[300,300],[1200,220],[1320,700],[820,820],[900,1130],[1620,1020],[1820,420],[2240,520],[2170,1420],[1300,1460],[520,1360],[250,900]], hue: 40, ai: 1.0 },
];
const TW = 150, LAPS = 3, WORLD_W = 2400, WORLD_H = 1650;
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map(i => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}
function buildTrack(def) {
  const P = def.pts, n = P.length, raw = [];
  for (let i = 0; i < n; i++) for (let s = 0; s < 60; s++) raw.push(catmull(P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n], s / 60));
  // דגימה במרחקים שווים
  const pts = [raw[0]]; let acc = 0;
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc += d;
    if (acc >= 12) { pts.push(b); acc = 0; }
  }
  const N = pts.length, tan = [], curv = [];
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    tan.push([(b[0] - a[0]) / L, (b[1] - a[1]) / L]);
  }
  for (let i = 0; i < N; i++) {
    const a = tan[i], b = tan[(i + 6) % N];
    curv.push(Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])));
  }
  return { ...def, pts, tan, curv, N };
}

// ---------------- ציור המסלול פעם אחת לקנבס נסתר ----------------
let T = null, trackCv = null, marksCv = null, marksCtx = null;
const SC = 1;   // קנה מידה של הקנבסים הנסתרים
function renderTrack(t) {
  const c = document.createElement("canvas"); c.width = WORLD_W * SC; c.height = WORLD_H * SC;
  const g = c.getContext("2d"); g.scale(SC, SC);
  // רקע: רשת ניאון כהה
  g.fillStyle = "#0b0918"; g.fillRect(0, 0, WORLD_W, WORLD_H);
  g.strokeStyle = `hsla(${t.hue},90%,60%,0.07)`; g.lineWidth = 1;
  for (let x = 0; x <= WORLD_W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WORLD_H); g.stroke(); }
  for (let y = 0; y <= WORLD_H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(WORLD_W, y); g.stroke(); }
  // "בניינים" ניאון ברקע
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H, w = 30 + rnd() * 90, h = 30 + rnd() * 90;
    if (nearTrack(t, x + w / 2, y + h / 2) < TW + Math.max(w, h)) continue;
    g.fillStyle = `hsla(${(t.hue + rnd() * 120) % 360},70%,${8 + rnd() * 8}%,1)`; g.fillRect(x, y, w, h);
    g.strokeStyle = `hsla(${(t.hue + rnd() * 120) % 360},100%,60%,0.5)`; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
  const path = () => { g.beginPath(); t.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
  g.lineJoin = g.lineCap = "round";
  // זוהר שוליים
  path(); g.strokeStyle = `hsla(${t.hue},100%,60%,0.25)`; g.lineWidth = TW + 40; g.stroke();
  path(); g.strokeStyle = `hsl(${t.hue},100%,62%)`; g.lineWidth = TW + 10; g.stroke();
  // אספלט
  path(); g.strokeStyle = "#1b1a26"; g.lineWidth = TW - 4; g.stroke();
  path(); g.strokeStyle = "#22212e"; g.lineWidth = TW - 30; g.stroke();
  // פס אמצע מקווקו
  g.setLineDash([26, 30]); path(); g.strokeStyle = "#ffffff26"; g.lineWidth = 3; g.stroke(); g.setLineDash([]);
  // שפות צבעוניות (קרבס) בפניות חדות
  for (let i = 0; i < t.N; i += 2) {
    if (t.curv[i] < 0.22) continue;
    const p = t.pts[i], n = [-t.tan[i][1], t.tan[i][0]];
    for (const s of [-1, 1]) {
      g.fillStyle = (i >> 1) % 2 ? "#ff2bd6" : "#ffffff";
      g.beginPath(); g.arc(p[0] + n[0] * s * (TW / 2 - 4), p[1] + n[1] * s * (TW / 2 - 4), 6, 0, 7); g.fill();
    }
  }
  // קו זינוק משובץ
  const p0 = t.pts[0], tn = t.tan[0], nn = [-tn[1], tn[0]];
  for (let k = -6; k < 6; k++) for (let r = 0; r < 2; r++) {
    g.fillStyle = (k + r) % 2 ? "#fff" : "#111";
    const cx = p0[0] + nn[0] * (k + 0.5) * (TW / 12) + tn[0] * (r - 1) * 11, cy = p0[1] + nn[1] * (k + 0.5) * (TW / 12) + tn[1] * (r - 1) * 11;
    g.save(); g.translate(cx, cy); g.rotate(Math.atan2(tn[1], tn[0])); g.fillRect(-5.5, -TW / 24, 11, TW / 12); g.restore();
  }
  return c;
}
function nearTrack(t, x, y) {
  let best = Infinity;
  for (let i = 0; i < t.N; i += 3) { const p = t.pts[i], d = Math.hypot(p[0] - x, p[1] - y); if (d < best) best = d; }
  return best;
}

// ---------------- סאונד מסונתז ----------------
const A = { ctx: null, muted: store.get("muted", false) };
function audioInit() {
  if (A.ctx) { A.ctx.resume?.(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  A.ctx = new C(); A.out = A.ctx.createGain(); A.out.gain.value = A.muted ? 0 : 0.6; A.out.connect(A.ctx.destination);
  // מנוע: שני מתנדים דרך מסנן
  A.eng = A.ctx.createOscillator(); A.eng.type = "sawtooth";
  A.eng2 = A.ctx.createOscillator(); A.eng2.type = "square";
  A.lp = A.ctx.createBiquadFilter(); A.lp.type = "lowpass"; A.lp.frequency.value = 600;
  A.eg = A.ctx.createGain(); A.eg.gain.value = 0;
  A.eng.connect(A.lp); A.eng2.connect(A.lp); A.lp.connect(A.eg); A.eg.connect(A.out);
  A.eng.start(); A.eng2.start();
  // צמיגים: רעש מסונן
  const len = A.ctx.sampleRate; const buf = A.ctx.createBuffer(1, len, len); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  A.noise = buf;
  A.sk = A.ctx.createBufferSource(); A.sk.buffer = buf; A.sk.loop = true;
  A.skf = A.ctx.createBiquadFilter(); A.skf.type = "bandpass"; A.skf.frequency.value = 1400; A.skf.Q.value = 2.5;
  A.skg = A.ctx.createGain(); A.skg.gain.value = 0;
  A.sk.connect(A.skf); A.skf.connect(A.skg); A.skg.connect(A.out); A.sk.start();
}
function beep(f, dur = 0.15, vol = 0.25, type = "square") {
  if (!A.ctx) return; const t = A.ctx.currentTime, o = A.ctx.createOscillator(), g = A.ctx.createGain();
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(A.out); o.start(t); o.stop(t + dur);
}
function whoosh() {
  if (!A.ctx) return; const t = A.ctx.currentTime, s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
  s.buffer = A.noise; f.type = "bandpass"; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.5);
  g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  s.connect(f); f.connect(g); g.connect(A.out); s.start(t); s.stop(t + 0.7);
}
function thud() { if (!A.ctx) return; beep(90, 0.15, 0.4, "sine"); }
$("#mute").textContent = A.muted ? "🔇" : "🔊";
$("#mute").onclick = () => { A.muted = !A.muted; store.set("muted", A.muted); $("#mute").textContent = A.muted ? "🔇" : "🔊"; if (A.out) A.out.gain.value = A.muted ? 0 : 0.6; };

// ---------------- מכוניות ----------------
const COLORS = [["#29f0ff", "#0a8fa8"], ["#ff2bd6", "#9b0f80"], ["#ffd23f", "#a8800a"], ["#7dff5a", "#2f9a1a"]];
const NAMES = ["אתה", "VOLT", "RAZOR", "NOVA"];
class Car {
  constructor(i, ai) {
    this.i = i; this.ai = ai; this.col = COLORS[i]; this.name = NAMES[i];
    this.x = 0; this.y = 0; this.a = 0; this.vx = 0; this.vy = 0;
    this.idx = 0; this.lap = 0; this.half = false; this.done = false; this.finishT = 0;
    this.nitro = ai ? 0 : 0.3; this.boost = 0; this.drift = 0; this.skill = 1;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  progress() { return this.lap * T.N + this.idx; }
}
let cars = [], me = null;

function physics(c, inp, dt) {
  const fx = Math.cos(c.a), fy = Math.sin(c.a), rx = -fy, ry = fx;
  let vf = c.vx * fx + c.vy * fy, vr = c.vx * rx + c.vy * ry;
  const off = offTrack(c);
  const maxV = (off ? 250 : 560) * (c.boost > 0 ? 1.35 : 1) * c.skill;
  if (inp.gas) vf += (c.boost > 0 ? 900 : 520) * dt * (vf < maxV ? 1 : 0);
  if (inp.brake) vf -= (vf > 0 ? 900 : 300) * dt;
  vf = Math.max(-160, vf);
  vf *= 1 - (off ? 1.8 : 0.35) * dt;
  if (vf > maxV) vf += (maxV - vf) * Math.min(1, dt * 3);
  const sgn = vf >= 0 ? 1 : -1;
  const turn = (inp.hand ? 3.7 : 2.9) * Math.min(1, Math.abs(vf) / 190) * sgn;
  c.a += inp.steer * turn * dt;
  if (inp.hand && Math.abs(vf) > 120) { vr += -inp.steer * Math.abs(vf) * 0.9 * dt; vf *= 1 - 0.25 * dt; }
  const grip = inp.hand ? 1.4 : off ? 5 : 7.5;
  vr *= Math.exp(-grip * dt);
  c.vx = fx * vf + rx * vr; c.vy = fy * vf + ry * vr;
  c.x += c.vx * dt; c.y += c.vy * dt;
  c.x = Math.max(20, Math.min(WORLD_W - 20, c.x)); c.y = Math.max(20, Math.min(WORLD_H - 20, c.y));
  if (c.boost > 0) c.boost -= dt;
  c.slip = Math.abs(vr); c.off = off; c.vf = vf;
}
function offTrack(c) { const p = T.pts[c.idx]; return Math.hypot(c.x - p[0], c.y - p[1]) > TW / 2 + 6; }
function updateIdx(c) {
  let best = Infinity, bi = c.idx;
  for (let k = -12; k <= 30; k++) {
    const i = (c.idx + k + T.N) % T.N, p = T.pts[i], d = (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2;
    if (d < best) { best = d; bi = i; }
  }
  // הקפה: מעבר מסוף המסלול להתחלה, אחרי שעברנו את האמצע
  if (bi > T.N * 0.4 && bi < T.N * 0.6) c.half = true;
  if (c.half && c.idx > T.N * 0.85 && bi < T.N * 0.15) { c.lap++; c.half = false; onLap(c); }
  c.idx = bi;
}
function aiInput(c) {
  const ahead = Math.floor(8 + c.speed / 40);
  const tp = T.pts[(c.idx + ahead) % T.N];
  const want = Math.atan2(tp[1] - c.y, tp[0] - c.x);
  let d = want - c.a; d = Math.atan2(Math.sin(d), Math.cos(d));
  const curve = T.curv[(c.idx + Math.floor(ahead * 1.4)) % T.N];
  const target = Math.max(170, 560 - curve * 420) * c.skill;
  const sp = c.vf;
  // קצת ניטרו לבוטים בישורות
  if (curve < 0.08 && c.nitro > 0.5 && c.boost <= 0 && Math.random() < 0.01) { c.boost = 1.6; c.nitro -= 0.5; }
  return { steer: Math.max(-1, Math.min(1, d * 2.6)), gas: sp < target, brake: sp > target + 70, hand: curve > 0.75 && sp > 330 };
}

// ---------------- קלט ----------------
const keys = {};
addEventListener("keydown", e => {
  keys[e.code] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.code === "KeyP" || e.code === "Escape") togglePause();
  if ((e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyN") && state === "race") useNitro();
});
addEventListener("keyup", e => { keys[e.code] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; if (state === "race") togglePause(true); });
const touch = { L: 0, R: 0, G: 0, B: 0, D: 0 };
const isTouch = matchMedia("(pointer: coarse)").matches;
for (const [id, k] of [["bL", "L"], ["bR", "R"], ["bG", "G"], ["bB", "B"], ["bD", "D"]]) {
  const b = $("#" + id);
  b.addEventListener("pointerdown", e => { e.preventDefault(); touch[k] = 1; b.classList.add("on"); b.setPointerCapture(e.pointerId); });
  const up = () => { touch[k] = 0; b.classList.remove("on"); };
  b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
}
$("#bN").addEventListener("pointerdown", e => { e.preventDefault(); useNitro(); });
function playerInput() {
  return {
    steer: ((keys.ArrowRight || keys.KeyD || touch.R) ? 1 : 0) - ((keys.ArrowLeft || keys.KeyA || touch.L) ? 1 : 0),
    gas: !!(keys.ArrowUp || keys.KeyW || touch.G || (isTouch && !touch.B)),
    brake: !!(keys.ArrowDown || keys.KeyS || touch.B),
    hand: !!(keys.Space || touch.D),
  };
}
function useNitro() {
  if (!me || me.nitro < 0.34 || me.boost > 0 || state !== "race") return;
  me.nitro -= 0.34; me.boost = 1.5; whoosh(); shake = 6;
}

// ---------------- חלקיקים ----------------
const parts = [];
function puff(x, y, col, n = 1, sp = 40, life = 0.6, size = 10) {
  for (let k = 0; k < n; k++) parts.push({ x, y, vx: (Math.random() - 0.5) * sp, vy: (Math.random() - 0.5) * sp, life, max: life, col, size: size * (0.6 + Math.random() * 0.8) });
  if (parts.length > 700) parts.splice(0, parts.length - 700);
}

// ---------------- מצב המשחק ----------------
let state = "menu", trackI = Math.min(store.get("sel", 0), store.get("unlocked", 0)), raceT = 0, countT = 0, shake = 0;
let driftScore = 0, driftChain = 0, driftShowT = 0, lapStart = 0, bestLap = Infinity;
const cam = { x: 0, y: 0, z: 1 };

function startRace() {
  audioInit();
  T = buildTrack(TRACKS[trackI]);
  trackCv = renderTrack(T);
  marksCv = document.createElement("canvas"); marksCv.width = WORLD_W; marksCv.height = WORLD_H; marksCtx = marksCv.getContext("2d");
  cars = [0, 1, 2, 3].map(i => new Car(i, i > 0));
  me = cars[0];
  const p0 = T.pts[0], tn = T.tan[0], nn = [-tn[1], tn[0]];
  // שתי שורות מאחורי קו הזינוק
  cars.forEach((c, k) => {
    const row = Math.floor(k / 2) + 1, side = k % 2 ? 1 : -1;
    c.x = p0[0] - tn[0] * row * 60 + nn[0] * side * 34; c.y = p0[1] - tn[1] * row * 60 + nn[1] * side * 34;
    c.a = Math.atan2(tn[1], tn[0]); c.idx = (T.N - row * 5) % T.N; c.lap = -1; c.half = true;
    if (c.ai) c.skill = TRACKS[trackI].ai * (0.94 + c.i * 0.03) * (1 + 0.02 * store.get("wins", 0));
  });
  cam.x = me.x; cam.y = me.y; cam.z = 1;
  parts.length = 0; driftScore = 0; driftChain = 0; bestLap = Infinity;
  state = "count"; countT = 3.99; raceT = 0;
  for (const id of ["#menu", "#res", "#pause"]) $(id).classList.add("hidden");
  $("#hud").classList.remove("hidden"); $("#pausebtn").classList.remove("hidden");
  for (const id of ["#tl", "#tr"]) $(id).classList.toggle("hidden", !isTouch);
  $("#mm").getContext("2d");
  if (A.eg) A.eg.gain.value = 0.05;
}
function onLap(c) {
  if (c.lap === 0) { if (c === me) lapStart = raceT; return; }
  if (c === me) {
    const lt = raceT - lapStart; lapStart = raceT;
    if (lt < bestLap) bestLap = lt;
    if (c.lap < LAPS) { flash(c.lap === LAPS - 1 ? "הקפה אחרונה!" : `הקפה ${c.lap + 1}`); beep(880, 0.12); beep(1320, 0.2); }
  }
  if (c.lap >= LAPS && !c.done) {
    c.done = true; c.finishT = raceT;
    if (c === me) finishRace();
  }
}
function flash(t) { const m = $("#msg"); m.textContent = t; m.style.opacity = 1; clearTimeout(flash.t); flash.t = setTimeout(() => m.style.opacity = 0, 1600); }
function ranking() {
  return [...cars].sort((a, b) => (b.done - a.done) || (a.done && b.done ? a.finishT - b.finishT : b.progress() - a.progress()));
}
function finishRace() {
  state = "done";
  setTimeout(() => {
    // מסיימים את המרוץ לשאר המכוניות לפי ההתקדמות
    const order = ranking(), place = order.indexOf(me) + 1;
    $("#resTitle").innerHTML = place === 1 ? "מקום 1!" : `מקום ${place}`;
    $("#resTitle").style.color = place === 1 ? "#ffd23f" : "#fff";
    const key = "best" + trackI, prev = store.get(key, null), total = me.finishT;
    const rec = !prev || total < prev;
    if (rec) store.set(key, total);
    if (place <= 2 && store.get("unlocked", 0) <= trackI && trackI < TRACKS.length - 1) { store.set("unlocked", trackI + 1); }
    if (place === 1) store.set("wins", store.get("wins", 0) + 1);
    $("#resSub").textContent = `זמן ${fmt(total)} · הקפה הכי טובה ${fmt(bestLap)} · נקודות דריפט ${Math.round(driftScore)}${rec ? " · שיא חדש! 🏆" : ""}`;
    $("#resTable").innerHTML = order.map((c, k) => `<tr class="${c === me ? "me" : ""}"><td>${k + 1}</td><td style="color:${c.col[0]}">${c.name}</td><td>${c.done ? fmt(c.finishT) : "—"}</td></tr>`).join("");
    const unlockedNext = store.get("unlocked", 0) > trackI && trackI < TRACKS.length - 1;
    $("#next").classList.toggle("hidden", !unlockedNext);
    $("#res").classList.remove("hidden"); $("#hud").classList.add("hidden"); $("#pausebtn").classList.add("hidden");
    for (const id of ["#tl", "#tr"]) $(id).classList.add("hidden");
    if (A.eg) A.eg.gain.value = 0; if (A.skg) A.skg.gain.value = 0;
    place === 1 ? [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.2), i * 120)) : beep(440, 0.3);
  }, 1200);
}
const fmt = t => !isFinite(t) ? "—" : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;

function togglePause(force) {
  if (state === "race" || state === "count") { state = state === "race" ? "pausedR" : "pausedC"; $("#pause").classList.remove("hidden"); if (A.eg) A.eg.gain.value = 0; if (A.skg) A.skg.gain.value = 0; }
  else if ((state === "pausedR" || state === "pausedC") && force !== true) { state = state === "pausedR" ? "race" : "count"; $("#pause").classList.add("hidden"); }
}

// ---------------- עדכון ----------------
function update(dt) {
  if (state === "count") {
    const before = Math.ceil(countT); countT -= dt; const now = Math.ceil(countT);
    $("#count").textContent = now > 0 ? now : "GO!";
    if (now !== before) beep(now > 0 ? 660 : 1320, now > 0 ? 0.15 : 0.35);
    if (countT <= 0) { state = "race"; setTimeout(() => $("#count").textContent = "", 700); }
  }
  const racing = state === "race" || state === "done";
  if (racing) raceT += dt;
  for (const c of cars) {
    let inp = { steer: 0, gas: false, brake: false, hand: false };
    if (racing) inp = c.done && c === me ? { steer: aiInput(c).steer, gas: true, brake: false, hand: false } : c.ai ? aiInput(c) : playerInput();
    if (c.done && c.ai) inp.gas = inp.gas && c.speed < 300;
    physics(c, inp, dt);
    updateIdx(c);
    // סימני צמיגים ועשן
    if (c.slip > 90 && c.speed > 120) {
      const bx = c.x - Math.cos(c.a) * 14, by = c.y - Math.sin(c.a) * 14, nx = -Math.sin(c.a) * 10, ny = Math.cos(c.a) * 10;
      marksCtx.fillStyle = "rgba(0,0,0,0.22)";
      marksCtx.fillRect(bx + nx - 2, by + ny - 2, 4, 4); marksCtx.fillRect(bx - nx - 2, by - ny - 2, 4, 4);
      if (Math.random() < 0.5) puff(bx, by, "rgba(200,200,220,", 1, 30, 0.7, 14);
    }
    if (c.boost > 0) puff(c.x - Math.cos(c.a) * 22, c.y - Math.sin(c.a) * 22, "rgba(41,240,255,", 2, 50, 0.35, 8);
    if (c.off && c.speed > 150 && Math.random() < 0.3) puff(c.x, c.y, "rgba(255,43,214,", 1, 80, 0.4, 5);
  }
  // התנגשויות בין מכוניות
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 40 && d > 0.01) {
      const nx = dx / d, ny = dy / d, push = (40 - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) { a.vx += nx * rv * 0.6; a.vy += ny * rv * 0.6; b.vx -= nx * rv * 0.6; b.vy -= ny * rv * 0.6;
        if ((a === me || b === me) && -rv > 80) { shake = 8; thud(); puff((a.x + b.x) / 2, (a.y + b.y) / 2, "rgba(255,210,63,", 8, 160, 0.4, 5); } }
    }
  }
  // דריפט: צוברים נקודות וניטרו
  if (state === "race") {
    if (me.slip > 110 && me.speed > 200 && !me.off) {
      driftChain += me.slip * dt * 0.12 * (1 + Math.min(3, driftChain / 300));
      me.nitro = Math.min(1, me.nitro + dt * 0.18);
      driftShowT = 1;
    } else if (driftChain > 0) {
      if (me.off) { flash("יצאת מהמסלול — הדריפט אבד"); driftChain = 0; }
      else if (me.slip < 60) { driftScore += driftChain; if (driftChain > 150) beep(1046, 0.1, 0.18); driftChain = 0; }
    }
    if (driftShowT > 0) driftShowT -= dt;
  }
  for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  // מצלמה
  const look = 0.35;
  cam.x += (me.x + me.vx * look - cam.x) * Math.min(1, dt * 5);
  cam.y += (me.y + me.vy * look - cam.y) * Math.min(1, dt * 5);
  const zBase = Math.min(W, H) < 600 ? 0.62 : 0.9;
  cam.z += ((zBase - Math.min(0.22, me.speed / 2600)) - cam.z) * Math.min(1, dt * 2);
  shake *= Math.exp(-dt * 8);
  // סאונד מנוע
  if (A.ctx && racing) {
    const sp = me.speed / 560;
    A.eng.frequency.value = 55 + sp * 140 + (me.boost > 0 ? 30 : 0); A.eng2.frequency.value = (55 + sp * 140) * 0.5;
    A.lp.frequency.value = 400 + sp * 1500; A.eg.gain.value = 0.06 + sp * 0.07;
    A.skg.gain.value = Math.min(0.25, Math.max(0, (me.slip - 90) / 600));
  }
}

// ---------------- ציור ----------------
function drawCar(c) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.scale(1.25, 1.25);
  // תאורת תחתית ניאון
  ctx.shadowColor = c.col[0]; ctx.shadowBlur = c.boost > 0 ? 30 : 18;
  ctx.fillStyle = c.col[1];
  roundRect(-22, -12, 44, 24, 7); ctx.fill();
  ctx.shadowBlur = 0;
  // גוף
  const g = ctx.createLinearGradient(0, -12, 0, 12); g.addColorStop(0, c.col[0]); g.addColorStop(1, c.col[1]);
  ctx.fillStyle = g; roundRect(-21, -11, 42, 22, 6); ctx.fill();
  // גג ושמשות
  ctx.fillStyle = "#0b0918"; roundRect(-6, -8, 16, 16, 4); ctx.fill();
  ctx.fillStyle = "rgba(160,230,255,.55)"; roundRect(8, -7, 5, 14, 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.fillRect(-2, -1.5, 8, 3);
  // פנסים ומשקף
  ctx.fillStyle = "#fffbe0"; ctx.fillRect(19, -9, 3, 5); ctx.fillRect(19, 4, 3, 5);
  ctx.fillStyle = "#ff3355"; ctx.fillRect(-22, -9, 2, 5); ctx.fillRect(-22, 4, 2, 5);
  // אלומת פנסים
  const lg = ctx.createRadialGradient(24, 0, 2, 24, 0, 110);
  lg.addColorStop(0, "rgba(255,250,220,0.22)"); lg.addColorStop(1, "rgba(255,250,220,0)");
  ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(22, -8); ctx.lineTo(130, -48); ctx.lineTo(130, 48); ctx.lineTo(22, 8); ctx.fill();
  ctx.restore();
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = "#07060f"; ctx.fillRect(0, 0, W, H);
  if (!T) return;
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  ctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (W / 2 - cam.x * cam.z + sx), DPR * (H / 2 - cam.y * cam.z + sy));
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(trackCv, 0, 0, WORLD_W, WORLD_H);
  ctx.drawImage(marksCv, 0, 0);
  for (const p of parts) { ctx.fillStyle = p.col + (p.life / p.max * 0.6).toFixed(3) + ")"; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.5 - p.life / p.max), 0, 7); ctx.fill(); }
  for (const c of cars) drawCar(c);
  // שמות מעל היריבים
  ctx.font = "bold 13px Rubik"; ctx.textAlign = "center";
  for (const c of cars) if (c.ai) { ctx.fillStyle = c.col[0]; ctx.fillText(c.name, c.x, c.y - 26); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // מהירות: קווי תנועה בשולי המסך בבוסט
  if (me && me.boost > 0) {
    ctx.strokeStyle = "rgba(41,240,255,.35)"; ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) { const y = Math.random() * H, x = Math.random() < 0.5 ? Math.random() * 80 : W - Math.random() * 80; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (Math.random() - 0.5) * 30, y + 60); ctx.stroke(); }
  }
}
function drawMinimap() {
  const m = $("#mm"), g = m.getContext("2d"), s = Math.min(m.width / WORLD_W, m.height / WORLD_H);
  g.clearRect(0, 0, m.width, m.height);
  g.strokeStyle = "#ffffff55"; g.lineWidth = 3; g.beginPath();
  T.pts.forEach((p, i) => i ? g.lineTo(p[0] * s, p[1] * s) : g.moveTo(p[0] * s, p[1] * s)); g.closePath(); g.stroke();
  for (const c of cars) { g.fillStyle = c.col[0]; g.beginPath(); g.arc(c.x * s, c.y * s, c === me ? 4 : 3, 0, 7); g.fill(); }
}
function hud() {
  const order = ranking(), place = order.indexOf(me) + 1;
  $("#pos").innerHTML = `${place}<small>/4</small>`;
  $("#lap").innerHTML = `${Math.min(LAPS, Math.max(1, me.lap + 1))}/${LAPS}<small>הקפה</small>`;
  $("#time").textContent = fmt(raceT);
  $("#spd").innerHTML = `${Math.round(me.speed * 0.42)}<small> קמ"ש</small>`;
  $("#nitro i").style.width = (me.nitro * 100) + "%";
  $("#nitro").classList.toggle("full", me.nitro >= 0.34);
  const d = $("#drift");
  if (driftChain > 5) { d.innerHTML = `${Math.round(driftChain)}<small>DRIFT ×${(1 + Math.min(3, driftChain / 300)).toFixed(1)}</small>`; d.style.opacity = 1; }
  else d.style.opacity = 0;
  drawMinimap();
}

// ---------------- לולאה ----------------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (state === "count" || state === "race" || state === "done") { update(dt); hud(); }
  else if (state === "menu" && T) { cam.x += Math.cos(now / 3000) * 0.6; cam.y += Math.sin(now / 3000) * 0.4; }
  draw();
}
requestAnimationFrame(loop);
window.__nd = { get state() { return state; }, get me() { return me; }, get cars() { return cars; }, keys, update, startRace, useNitro };

// ---------------- תפריט ----------------
function renderMenu() {
  const unlocked = store.get("unlocked", 0);
  $("#tracks").innerHTML = TRACKS.map((t, i) => {
    const best = store.get("best" + i, null);
    return `<button class="tr ${i > unlocked ? "lock" : ""}" data-i="${i}" aria-pressed="${i === trackI}"><canvas width="150" height="100"></canvas><b>${t.name}</b><small>${i > unlocked ? "סיימו במקום 1-2 במסלול הקודם" : best ? "שיא: " + fmt(best) : "עוד אין שיא"}</small></button>`;
  }).join("");
  $("#tracks").querySelectorAll(".tr").forEach((b, i) => {
    const tt = buildTrack(TRACKS[i]), g = b.querySelector("canvas").getContext("2d"), s = Math.min(150 / WORLD_W, 100 / WORLD_H);
    g.strokeStyle = `hsl(${TRACKS[i].hue},100%,62%)`; g.lineWidth = 5; g.shadowColor = g.strokeStyle; g.shadowBlur = 8; g.lineJoin = "round";
    g.beginPath(); tt.pts.forEach((p, k) => k ? g.lineTo(p[0] * s, p[1] * s) : g.moveTo(p[0] * s, p[1] * s)); g.closePath(); g.stroke();
    b.onclick = () => { if (i > unlocked) return; trackI = i; store.set("sel", i); renderMenu(); };
  });
}
renderMenu();
$("#go").onclick = startRace;
$("#again").onclick = startRace;
$("#next").onclick = () => { trackI = Math.min(TRACKS.length - 1, trackI + 1); store.set("sel", trackI); startRace(); };
$("#toMenu").onclick = () => { state = "menu"; $("#res").classList.add("hidden"); $("#menu").classList.remove("hidden"); renderMenu(); };
$("#resume").onclick = () => togglePause();
$("#pausebtn").onclick = () => togglePause();
$("#quit").onclick = () => { state = "menu"; $("#pause").classList.add("hidden"); $("#hud").classList.add("hidden"); $("#pausebtn").classList.add("hidden");
  for (const id of ["#tl", "#tr"]) $(id).classList.add("hidden"); $("#menu").classList.remove("hidden"); renderMenu(); if (A.eg) A.eg.gain.value = 0; if (A.skg) A.skg.gain.value = 0; };
// רקע לתפריט: המסלול הראשון
T = buildTrack(TRACKS[trackI]); trackCv = renderTrack(T); marksCv = document.createElement("canvas"); marksCv.width = 4; marksCv.height = 4; marksCtx = marksCv.getContext("2d");
cam.x = 1200; cam.y = 800; cam.z = 0.7;
}
