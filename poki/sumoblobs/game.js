// Sumo Blobs — קרב סומו בין בלובים על זירה מתכווצת. משחק מקורי של gogli.
{
const $ = s => document.querySelector(s);
const cv = $("#c"), ctx = cv.getContext("2d");
let W, H, DPR, S;
const ARENA = 330, WIN = 5;
function resize() { DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; S = Math.min(W, H) / (ARENA * 2 + 140); }
addEventListener("resize", resize); resize();
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("sumo:" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("sumo:" + k, JSON.stringify(v)); } catch {} } };
const isTouch = matchMedia("(pointer: coarse)").matches;

// ---------------- סאונד ----------------
const A = { ctx: null, muted: store.get("muted", false) };
function audioInit() {
  if (A.ctx) { A.ctx.resume?.(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  A.ctx = new C(); A.out = A.ctx.createGain(); A.out.gain.value = A.muted ? 0 : 0.55; A.out.connect(A.ctx.destination);
  const len = A.ctx.sampleRate * 0.4, b = A.ctx.createBuffer(1, len, A.ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; A.noise = b;
}
function tone(f, dur, vol, type = "sine", f2, delay = 0) {
  if (!A.ctx) return; const t = A.ctx.currentTime + delay, o = A.ctx.createOscillator(), g = A.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  boing(f) { tone(180 + f * 0.25, 0.22, Math.min(0.5, 0.12 + f / 1500), "sine", 90 + f * 0.1); tone(420 + f * 0.3, 0.1, 0.1, "triangle", 300); },
  dash() { if (!A.ctx) return; const t = A.ctx.currentTime, s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    s.buffer = A.noise; f.type = "bandpass"; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.2);
    g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); s.connect(f); f.connect(g); g.connect(A.out); s.start(t); },
  fall() { tone(900, 0.9, 0.25, "sine", 120); },
  point() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, 0.2, "triangle", null, i * 0.1)); },
  power() { [700, 1050, 1400].forEach((f, i) => tone(f, 0.12, 0.15, "square", null, i * 0.05)); },
  win() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.2, 0.2, "triangle", null, i * 0.12)); },
  freeze() { tone(2000, 0.4, 0.15, "sine", 800); },
  boom() { tone(120, 0.5, 0.5, "sawtooth", 40); },
};
$("#mute").textContent = A.muted ? "🔇" : "🔊";
$("#mute").onclick = () => { A.muted = !A.muted; store.set("muted", A.muted); $("#mute").textContent = A.muted ? "🔇" : "🔊"; if (A.out) A.out.gain.value = A.muted ? 0 : 0.55; };

// ---------------- בלובים ----------------
const COL = [{ body: "#ff5f8f", dark: "#c23464", light: "#ffb3cb" }, { body: "#38c9a8", dark: "#1f8a72", light: "#a6f0de" }];
function makeBlob(i) {
  return { i, x: 0, y: 0, vx: 0, vy: 0, r: 34, mass: 1, face: i ? Math.PI : 0, dashCd: 0, dashT: 0, sx: 1, sy: 1, wob: 0, wobV: 0,
    falling: 0, big: 0, fast: 0, frozen: 0, col: COL[i], hit: 0 };
}
const blobs = [makeBlob(0), makeBlob(1)];
let mode = "cpu", diff = store.get("diff", 1), score = [0, 0], radius = ARENA, roundT = 0, state = "menu", pauseState = null;
let powerups = [], puT = 5, parts = [], shake = 0, bannerT = 0, round = 1, cloudT = 0, slowmo = 1;

function resetRound() {
  radius = ARENA; roundT = 0; powerups = []; puT = 4 + Math.random() * 3;
  blobs.forEach((b, k) => Object.assign(b, { x: k ? 150 : -150, y: 0, vx: 0, vy: 0, r: 34, mass: 1, face: k ? Math.PI : 0, dashCd: 0.5, dashT: 0,
    falling: 0, big: 0, fast: 0, frozen: 0, sx: 1, sy: 1, wob: 0, wobV: 0 }));
}
function banner(t, ms = 1100) { const b = $("#banner"); b.textContent = t; b.classList.add("on"); bannerT = ms / 1000; }

// ---------------- קלט ----------------
const keys = {};
addEventListener("keydown", e => {
  keys[e.code] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Enter"].includes(e.code) && state !== "menu") e.preventDefault();
  if (state === "play") {
    if (e.code === "Space" || e.code === "ShiftLeft") dash(blobs[0]);
    if (e.code === "Enter" || e.code === "Slash" || e.code === "ShiftRight") { if (mode === "2p") dash(blobs[1]); else dash(blobs[0]); }
  }
  if (e.code === "KeyP" || e.code === "Escape") togglePause();
});
addEventListener("keyup", e => { keys[e.code] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; if (state === "play" || state === "between") togglePause(); });
// ג'ויסטיק מגע
const joy = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
cv.addEventListener("pointerdown", e => {
  if (e.pointerType === "mouse" || joy.id !== null) return;
  joy.id = e.pointerId; joy.x0 = e.clientX; joy.y0 = e.clientY; joy.dx = joy.dy = 0; cv.setPointerCapture(e.pointerId);
});
cv.addEventListener("pointermove", e => { if (e.pointerId !== joy.id) return; joy.dx = e.clientX - joy.x0; joy.dy = e.clientY - joy.y0; });
const joyEnd = e => { if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; } };
cv.addEventListener("pointerup", joyEnd); cv.addEventListener("pointercancel", joyEnd);
$("#dash").addEventListener("pointerdown", e => { e.preventDefault(); if (state === "play") dash(blobs[0]); });

function inputFor(b) {
  let x = 0, y = 0;
  if (b.i === 0) {
    x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); y = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
    if (mode === "cpu") { x += (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); y += (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0); }
    if (joy.id !== null) { const L = Math.hypot(joy.dx, joy.dy); if (L > 8) { x = joy.dx / Math.max(L, 50); y = joy.dy / Math.max(L, 50); } }
  } else if (mode === "2p") {
    x = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); y = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
  } else return ai(b);
  const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; }
  return { x, y };
}
// מחשב: דוחף את היריב החוצה ונשאר רחוק מהקצה
function ai(b) {
  const o = blobs[0], D = [0.55, 0.8, 1][diff];
  const myR = Math.hypot(b.x, b.y);
  if (myR > radius - b.r * 2.2) return norm(-b.x, -b.y);                    // סכנה: חוזרים למרכז
  const pu = powerups[0];
  if (pu && Math.hypot(pu.x - b.x, pu.y - b.y) < Math.hypot(pu.x - o.x, pu.y - o.y) * 0.9 && diff > 0) return norm(pu.x - b.x, pu.y - b.y);
  // נקודה "מאחורי" היריב ביחס למרכז, כדי לדחוף אותו החוצה
  const oR = Math.hypot(o.x, o.y) || 1, ux = o.x / oR, uy = o.y / oR;
  const tx = o.x - ux * (b.r + o.r) * 0.9, ty = o.y - uy * (b.r + o.r) * 0.9;
  const d = Math.hypot(o.x - b.x, o.y - b.y);
  const aim = d < 140 ? norm(o.x - b.x + ux * 40, o.y - b.y + uy * 40) : norm(tx - b.x, ty - b.y);
  if (d < 170 + diff * 30 && b.dashCd <= 0 && Math.random() < 0.04 * D * 3) {
    const dot = (aim.x * (o.x - b.x) + aim.y * (o.y - b.y)) / d;
    if (dot > 0.8) { b.face = Math.atan2(aim.y, aim.x); dash(b); }
  }
  return { x: aim.x * D, y: aim.y * D };
}
const norm = (x, y) => { const L = Math.hypot(x, y) || 1; return { x: x / L, y: y / L }; };
function dash(b) {
  if (b.dashCd > 0 || b.falling || b.frozen > 0) return;
  const p = 720 * (b.fast > 0 ? 1.25 : 1);
  b.vx += Math.cos(b.face) * p; b.vy += Math.sin(b.face) * p;
  b.dashCd = 1.1; b.dashT = 0.25; b.sx = 1.35; b.sy = 0.7; sfx.dash();
  for (let k = 0; k < 10; k++) parts.push({ x: b.x - Math.cos(b.face) * b.r, y: b.y - Math.sin(b.face) * b.r, vx: -Math.cos(b.face) * 200 + (Math.random() - 0.5) * 160, vy: -Math.sin(b.face) * 200 + (Math.random() - 0.5) * 160, life: 0.4, max: 0.4, s: 6, c: b.col.light });
}

// ---------------- עדכון ----------------
function update(dt) {
  dt *= slowmo; if (slowmo < 1) slowmo = Math.min(1, slowmo + dt * 1.5);
  cloudT += dt;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $("#banner").classList.remove("on"); }
  for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; }
  parts = parts.filter(p => p.life > 0);
  shake *= Math.exp(-dt * 8);
  if (state !== "play" && state !== "between") return;
  if (state === "play") {
    roundT += dt;
    // הזירה מתכווצת אחרי 6 שניות
    if (roundT > 6) radius = Math.max(150, radius - dt * 6.5);
    puT -= dt;
    if (puT <= 0 && powerups.length < 1) {
      const a = Math.random() * 6.28, r = Math.random() * (radius - 80);
      powerups.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, type: ["big", "fast", "freeze", "boom"][Math.floor(Math.random() * 4)], t: 0 });
      puT = 6 + Math.random() * 4;
    }
  }
  for (const b of blobs) {
    b.dashCd -= dt; b.dashT -= dt; b.big -= dt; b.fast -= dt; b.frozen -= dt; b.hit -= dt;
    const targetR = b.big > 0 ? 52 : 34; b.r += (targetR - b.r) * Math.min(1, dt * 6); b.mass = (b.r / 34) ** 2;
    if (b.falling) { b.falling += dt; b.x += b.vx * dt * 0.4; b.y += b.vy * dt * 0.4; continue; }
    const inp = state === "play" && b.frozen <= 0 ? inputFor(b) : { x: 0, y: 0 };
    const acc = 1500 * (b.fast > 0 ? 1.6 : 1) / Math.sqrt(b.mass);
    b.vx += inp.x * acc * dt; b.vy += inp.y * acc * dt;
    if (inp.x || inp.y) b.face = Math.atan2(inp.y, inp.x);
    const fr = b.dashT > 0 ? 0.6 : 3.2;
    b.vx *= Math.exp(-fr * dt); b.vy *= Math.exp(-fr * dt);
    const maxV = (b.dashT > 0 ? 900 : 340) * (b.fast > 0 ? 1.35 : 1);
    const sp = Math.hypot(b.vx, b.vy); if (sp > maxV) { b.vx *= maxV / sp; b.vy *= maxV / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    // נפילה מהזירה
    if (Math.hypot(b.x, b.y) > radius + b.r * 0.35 && state === "play") fall(b);
    // אנימציית ג'לי: קפיץ
    b.wobV += (-b.wob * 260 - b.wobV * 9) * dt; b.wob += b.wobV * dt;
    b.sx += (1 - b.sx) * Math.min(1, dt * 7); b.sy += (1 - b.sy) * Math.min(1, dt * 7);
  }
  // התנגשות בין הבלובים
  const [a, b] = blobs;
  if (!a.falling && !b.falling) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
    if (d < min && d > 0.01) {
      const nx = dx / d, ny = dy / d, over = min - d, tm = a.mass + b.mass;
      a.x -= nx * over * b.mass / tm; a.y -= ny * over * b.mass / tm; b.x += nx * over * a.mass / tm; b.y += ny * over * a.mass / tm;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) {
        const boost = (a.dashT > 0 || b.dashT > 0) ? 1.9 : 1.25;           // דאש = מכה חזקה
        const j = -(1 + boost) * rv / (1 / a.mass + 1 / b.mass);
        a.vx -= j * nx / a.mass; a.vy -= j * ny / a.mass; b.vx += j * nx / b.mass; b.vy += j * ny / b.mass;
        const f = -rv;
        sfx.boing(f); shake = Math.min(18, f / 40);
        for (const q of [a, b]) { q.wobV += f * 0.5; q.hit = 0.25; }
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        for (let k = 0; k < Math.min(18, f / 30); k++) parts.push({ x: cx, y: cy, vx: (Math.random() - 0.5) * f, vy: (Math.random() - 0.5) * f, life: 0.5, max: 0.5, s: 5, c: "#fff" });
        if (f > 700) slowmo = 0.35;
      }
    }
  }
  // בונוסים
  for (const p of powerups) {
    p.t += dt;
    for (const bl of blobs) if (!bl.falling && Math.hypot(p.x - bl.x, p.y - bl.y) < bl.r + 22) { takePower(bl, p); p.taken = true; break; }
  }
  powerups = powerups.filter(p => !p.taken);
}
function takePower(b, p) {
  const o = blobs[1 - b.i];
  sfx.power();
  if (p.type === "big") { b.big = 6; banner("🍄 GIANT!", 800); }
  if (p.type === "fast") { b.fast = 6; banner("⚡ TURBO!", 800); }
  if (p.type === "freeze") { o.frozen = 1.6; sfx.freeze(); banner("❄️ FROZEN!", 800); }
  if (p.type === "boom") {
    sfx.boom(); shake = 20;
    const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1, f = Math.max(250, 900 - d);
    o.vx += dx / d * f; o.vy += dy / d * f; o.wobV += 400;
    for (let k = 0; k < 40; k++) { const an = k / 40 * 6.28; parts.push({ x: b.x, y: b.y, vx: Math.cos(an) * 520, vy: Math.sin(an) * 520, life: 0.45, max: 0.45, s: 7, c: "#ffd23f" }); }
    banner("💥 BOOM!", 800);
  }
}
function fall(b) {
  b.falling = 0.001; sfx.fall(); state = "between";
  const w = 1 - b.i; score[w]++;
  setTimeout(() => sfx.point(), 500);
  renderScore();
  const name = mode === "cpu" ? (w === 0 ? "Your point!" : "CPU scores!") : (w === 0 ? "Pink scores!" : "Green scores!");
  banner(name, 1300);
  setTimeout(() => {
    if (score[w] >= WIN) return matchOver(w);
    round++; resetRound(); state = "count"; countdown();
  }, 1700);
}
function countdown() {
  let n = 3; banner(String(n), 600);
  const tick = () => { n--; if (state !== "count") return; if (n > 0) { banner(String(n), 600); tone(660, 0.12, 0.2, "square"); setTimeout(tick, 600); } else { banner("PUSH!", 700); tone(1320, 0.25, 0.2, "square"); state = "play"; } };
  tone(660, 0.12, 0.2, "square"); setTimeout(tick, 600);
}
function matchOver(w) {
  state = "over"; sfx.win(); Poki.stop();
  const t = mode === "cpu" ? (w === 0 ? "You win!" : "CPU wins") : (w === 0 ? "Pink wins!" : "Green wins!");
  $("#winTitle").textContent = t; $("#winTitle").style.color = COL[w].body;
  $("#winSub").textContent = `${score[0]} : ${score[1]}`;
  if (mode === "cpu" && w === 0) store.set("wins" + diff, store.get("wins" + diff, 0) + 1);
  $("#over").classList.remove("hidden"); $("#score").classList.add("hidden"); $("#pausebtn").classList.add("hidden"); $("#dash").classList.add("hidden");
}
function renderScore() {
  for (const k of [0, 1]) $("#s" + (k + 1)).innerHTML = Array.from({ length: WIN }, (_, i) => `<i class="${i < score[k] ? "on" : ""}"></i>`).join("");
  $("#n1").textContent = mode === "cpu" ? "You" : "Pink"; $("#n2").textContent = mode === "cpu" ? "CPU" : "Green";
}
let adBusy = false;
function startMatch(m) {
  if (adBusy) return;
  adBusy = true; audioInit(); Poki.stop();
  const mute = () => { if (A.out) A.out.gain.value = 0; }, unmute = () => { if (A.out) A.out.gain.value = A.muted ? 0 : 0.55; };
  Poki.breakThen(mute, unmute).then(() => { adBusy = false; beginMatch(m); });
}
function beginMatch(m) {
  Poki.start(); mode = m; score = [0, 0]; round = 1; resetRound(); renderScore();
  $("#menu").classList.add("hidden"); $("#over").classList.add("hidden");
  $("#score").classList.remove("hidden"); $("#pausebtn").classList.remove("hidden");
  $("#dash").classList.toggle("hidden", !isTouch);
  state = "count"; countdown();
}
function togglePause() {
  if (state === "play" || state === "count" || state === "between") { pauseState = state; state = "pause"; $("#pause").classList.remove("hidden"); Poki.stop(); }
  else if (state === "pause") { state = pauseState === "count" ? "play" : pauseState; $("#pause").classList.add("hidden"); Poki.start(); }
}

// ---------------- ציור ----------------
const clouds = Array.from({ length: 9 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.9, v: 0.01 + Math.random() * 0.02 }));
function drawBG() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#7fd3ff"); g.addColorStop(1, "#c8f0ff");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (const c of clouds) {
    const x = ((c.x + cloudT * c.v) % 1.3 - 0.15) * W, y = c.y * H, s = c.s * Math.min(W, H) * 0.12;
    ctx.fillStyle = "#ffffffcc";
    for (const [ox, oy, r] of [[0, 0, 1], [0.8, 0.15, 0.75], [-0.8, 0.2, 0.7], [0.3, -0.35, 0.7]]) { ctx.beginPath(); ctx.arc(x + ox * s, y + oy * s, r * s, 0, 7); ctx.fill(); }
  }
}
function drawArena() {
  // צל של האי
  ctx.fillStyle = "#2b1d3a22"; ctx.beginPath(); ctx.ellipse(0, radius * 0.2 + 40, radius * 1.05, radius * 0.75, 0, 0, 7); ctx.fill();
  // צד האי (אדמה)
  ctx.fillStyle = "#b86b3e"; ctx.beginPath(); ctx.ellipse(0, 26, radius, radius, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#8f4f2b"; ctx.beginPath(); ctx.ellipse(0, 40, radius * 0.96, radius * 0.96, 0, 0, Math.PI); ctx.fill();
  // משטח: טבעות מתחלפות
  const rings = 6;
  for (let k = rings; k > 0; k--) {
    ctx.fillStyle = k % 2 ? "#fff3d6" : "#ffe1a8";
    ctx.beginPath(); ctx.arc(0, 0, radius * k / rings, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = "#ff5f8f"; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, radius - 4, 0, 7); ctx.stroke();
  // קו האזהרה המהבהב כשהזירה מתכווצת
  if (roundT > 6 && state === "play") { ctx.strokeStyle = `rgba(255,95,143,${0.4 + 0.4 * Math.sin(roundT * 8)})`; ctx.lineWidth = 3; ctx.setLineDash([12, 10]); ctx.beginPath(); ctx.arc(0, 0, radius - 22, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  // לוגו במרכז
  ctx.fillStyle = "#ffcf7a"; ctx.font = "60px 'Lilita One'"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("SUMO", 0, 0);
}
function drawBlob(b) {
  const fallS = b.falling ? Math.max(0, 1 - b.falling * 1.2) : 1;
  if (fallS <= 0) return;
  ctx.save(); ctx.translate(b.x, b.y);
  // צל
  if (!b.falling) { ctx.fillStyle = "#2b1d3a33"; ctx.beginPath(); ctx.ellipse(4, b.r * 0.75, b.r * 0.9, b.r * 0.35, 0, 0, 7); ctx.fill(); }
  const sp = Math.hypot(b.vx, b.vy), ang = Math.atan2(b.vy, b.vx), st = Math.min(0.25, sp / 2400);
  ctx.rotate(ang); ctx.scale((b.sx + st) * fallS * (1 + b.wob * 0.002), (b.sy - st) * fallS * (1 - b.wob * 0.002)); ctx.rotate(-ang);
  if (b.falling) ctx.rotate(b.falling * 8);
  // גוף
  const r = b.r;
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
  g.addColorStop(0, b.frozen > 0 ? "#e8fbff" : b.col.light); g.addColorStop(0.55, b.frozen > 0 ? "#9fe6ff" : b.col.body); g.addColorStop(1, b.frozen > 0 ? "#5ab8e0" : b.col.dark);
  ctx.fillStyle = g; ctx.beginPath();
  for (let k = 0; k <= 24; k++) { const a = k / 24 * 6.28, w = 1 + Math.sin(a * 3 + cloudT * 6) * 0.025 + (b.hit > 0 ? Math.sin(a * 5) * 0.06 : 0); ctx.lineTo(Math.cos(a) * r * w, Math.sin(a) * r * w); }
  ctx.fill();
  ctx.fillStyle = "#ffffff99"; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.22, r * 0.13, -0.6, 0, 7); ctx.fill();
  // פנים: מסתכלים על היריב
  const o = blobs[1 - b.i], la = Math.atan2(o.y - b.y, o.x - b.x), ex = Math.cos(la) * r * 0.12, ey = Math.sin(la) * r * 0.12;
  const edge = Math.hypot(b.x, b.y) > radius - r * 1.6, angry = b.dashT > 0;
  for (const s of [-1, 1]) {
    const x = s * r * 0.3, y = -r * 0.1;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(x, y, r * 0.2, r * (edge ? 0.26 : 0.22), 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#2b1d3a"; ctx.beginPath(); ctx.arc(x + ex, y + ey, r * (edge ? 0.07 : 0.1), 0, 7); ctx.fill();
    if (angry) { ctx.strokeStyle = "#2b1d3a"; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.moveTo(x - s * r * 0.18, y - r * 0.3); ctx.lineTo(x + s * r * 0.12, y - r * 0.2); ctx.stroke(); }
  }
  ctx.strokeStyle = "#2b1d3a"; ctx.lineWidth = r * 0.07; ctx.beginPath();
  if (edge || b.falling) ctx.ellipse(0, r * 0.32, r * 0.12, r * 0.15, 0, 0, 7);
  else if (angry) { ctx.moveTo(-r * 0.18, r * 0.36); ctx.lineTo(r * 0.18, r * 0.36); }
  else ctx.arc(0, r * 0.22, r * 0.18, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // סימני מצב
  if (b.fast > 0) { ctx.fillStyle = "#ffd23f"; ctx.font = `${r * 0.6}px Rubik`; ctx.fillText("⚡", 0, -r * 1.2); }
  if (b.frozen > 0) { ctx.strokeStyle = "#ffffffcc"; ctx.lineWidth = 3; ctx.strokeRect(-r * 1.05, -r * 1.05, r * 2.1, r * 2.1); }
  ctx.restore();
  // טבעת קירור הדאש
  if (!b.falling && b.dashCd > 0) { ctx.strokeStyle = b.col.dark; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 8, -Math.PI / 2, -Math.PI / 2 + (1 - b.dashCd / 1.1) * 6.28); ctx.stroke(); }
}
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawBG();
  const sh = shake, ox = (Math.random() - 0.5) * sh, oy = (Math.random() - 0.5) * sh;
  ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * (W / 2 + ox), DPR * (H / 2 + 20 + oy));
  drawArena();
  for (const p of powerups) {
    const y = p.y + Math.sin(p.t * 4) * 5;
    ctx.fillStyle = "#ffffffdd"; ctx.beginPath(); ctx.arc(p.x, y, 24, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2b1d3a33"; ctx.lineWidth = 3; ctx.stroke();
    ctx.font = "26px Rubik"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText({ big: "🍄", fast: "⚡", freeze: "❄️", boom: "💥" }[p.type], p.x, y + 1);
  }
  const order = [...blobs].sort((a, b) => a.y - b.y);
  for (const b of order) drawBlob(b);
  for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // ג'ויסטיק מגע
  if (joy.id !== null) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.strokeStyle = "#2b1d3a44"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(joy.x0, joy.y0, 50, 0, 7); ctx.stroke();
    const L = Math.min(50, Math.hypot(joy.dx, joy.dy)), a = Math.atan2(joy.dy, joy.dx);
    ctx.fillStyle = "#2b1d3a55"; ctx.beginPath(); ctx.arc(joy.x0 + Math.cos(a) * L, joy.y0 + Math.sin(a) * L, 24, 0, 7); ctx.fill();
  }
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (state !== "pause") update(dt);
  draw();
}
requestAnimationFrame(loop);

// תפריט
const dBtns = $("#diff").querySelectorAll("button");
const setDiff = v => { diff = v; store.set("diff", v); dBtns.forEach(b => b.setAttribute("aria-pressed", +b.dataset.v === v)); };
dBtns.forEach(b => b.onclick = () => setDiff(+b.dataset.v)); setDiff(diff);
$("#vsCpu").onclick = () => startMatch("cpu");
$("#vs2").onclick = () => startMatch("2p");
$("#again").onclick = () => startMatch(mode);
$("#toMenu").onclick = () => { state = "menu"; $("#over").classList.add("hidden"); $("#menu").classList.remove("hidden"); };
$("#resume").onclick = togglePause; $("#pausebtn").onclick = togglePause;
$("#quit").onclick = () => { state = "menu"; Poki.stop(); $("#pause").classList.add("hidden"); $("#score").classList.add("hidden"); $("#pausebtn").classList.add("hidden"); $("#dash").classList.add("hidden"); $("#menu").classList.remove("hidden"); };
if (isTouch) $("#vs2").classList.add("hidden");
resetRound();
Poki.loaded();
window.__sb = { get state() { return state; }, blobs, keys, update, dash, get score() { return score; }, set mode(m) { mode = m; }, startMatch };
}
