// Gravity Flip — ראנר שבו הופכים את כוח המשיכה. משחק מקורי של gogli.
{
const $ = s => document.querySelector(s);
const cv = $("#c"), ctx = cv.getContext("2d");
const LH = 540, FLOOR = 452, CEIL = 88, CELL = 40, PS = 30;      // יחידות לוגיות
let W, H, DPR, S, LW;
function resize() { DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; S = H / LH; LW = W / S; }
addEventListener("resize", resize); resize();
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("gflip:" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("gflip:" + k, JSON.stringify(v)); } catch {} } };

// ---------------- סאונד ומוזיקה ----------------
const A = { ctx: null, muted: store.get("muted", false), next: 0, step: 0 };
function audioInit() {
  if (A.ctx) { A.ctx.resume?.(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  A.ctx = new C(); A.out = A.ctx.createGain(); A.out.gain.value = A.muted ? 0 : 0.5; A.out.connect(A.ctx.destination);
  A.music = A.ctx.createGain(); A.music.gain.value = 0.32; A.music.connect(A.out);
  const len = A.ctx.sampleRate * 0.5, b = A.ctx.createBuffer(1, len, A.ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  A.noise = b;
}
function tone(f, t, dur, vol, type = "square", dest = A.out, f2) {
  const o = A.ctx.createOscillator(), g = A.ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  flip(up) { if (A.ctx) tone(up ? 300 : 600, A.ctx.currentTime, 0.12, 0.2, "triangle", A.out, up ? 700 : 260); },
  coin() { if (!A.ctx) return; const t = A.ctx.currentTime; tone(1320, t, 0.08, 0.15); tone(1760, t + 0.06, 0.12, 0.15); },
  die() { if (!A.ctx) return; const t = A.ctx.currentTime; tone(220, t, 0.5, 0.35, "sawtooth", A.out, 40);
    const s = A.ctx.createBufferSource(), g = A.ctx.createGain(); s.buffer = A.noise; g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45); s.connect(g); g.connect(A.out); s.start(t); },
  boost() { if (A.ctx) tone(400, A.ctx.currentTime, 0.3, 0.15, "sawtooth", A.out, 1600); },
};
// לופ סינת'וייב פשוט: בס + ארפג'יו
const BASS = [45, 45, 41, 43], ARP = [0, 7, 12, 15, 12, 7, 3, 7];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function music() {
  if (!A.ctx || state !== "play") return;
  const bpm = 118 + Math.min(40, (speed - 360) / 12), st = 60 / bpm / 4;
  while (A.next < A.ctx.currentTime + 0.15) {
    const k = A.step, bar = Math.floor(k / 16) % 4, root = BASS[bar];
    if (k % 4 === 0) tone(mtof(root), A.next, st * 3.5, 0.35, "sawtooth", A.music);
    if (k % 8 === 4) { const s = A.ctx.createBufferSource(), g = A.ctx.createGain(), f = A.ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 2000;
      s.buffer = A.noise; g.gain.setValueAtTime(0.25, A.next); g.gain.exponentialRampToValueAtTime(0.001, A.next + 0.12); s.connect(f); f.connect(g); g.connect(A.music); s.start(A.next); s.stop(A.next + 0.15); }
    if (k % 4 === 0) tone(60, A.next, 0.12, 0.6, "sine", A.music, 35);
    tone(mtof(root + 24 + ARP[k % 8]), A.next, st * 0.9, 0.09, "square", A.music);
    A.next += st; A.step++;
  }
}
$("#mute").textContent = A.muted ? "🔇" : "🔊";
$("#mute").onclick = e => { e.stopPropagation(); A.muted = !A.muted; store.set("muted", A.muted); $("#mute").textContent = A.muted ? "🔇" : "🔊"; if (A.out) A.out.gain.value = A.muted ? 0 : 0.5; };

// ---------------- עולם ----------------
let state = "menu", camX = 0, speed = 360, t = 0;
let cells = [], obs = [], coins = [], parts = [], trail = [];
let gen = null;
const P = { y: FLOOR - PS / 2, vy: 0, g: 1, rot: 0, rotT: 0, grounded: true, coyote: 0, buf: 0, dead: false };
let score = 0, coinCount = 0, shake = 0, flashT = 0, slow = 1, boostT = 0;

function cellAt(x) { const i = Math.floor(x / CELL); return cells[i] || { f: true, c: true }; }
function surfacesUnder(x0, x1) {
  let f = true, c = true;
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) { const cc = cells[i] || { f: true, c: true }; f = f && cc.f; c = c && cc.c; }
  return { f, c };
}
// מחולל שלבים: קטעים "שניהם" / "רק רצפה" / "רק תקרה", עם מספיק זמן להיפוך תמיד
function minBoth() { return Math.ceil((speed + 80) * 0.62 / CELL) + 2; }
function pushCells(n, f, c) { for (let i = 0; i < n; i++) cells.push({ f, c }); }
function generate() {
  while (cells.length * CELL < camX + LW + 600) {
    const start = cells.length, mb = minBoth(), diff = Math.min(1, (speed - 360) / 400);
    if (gen.last !== "B") {
      // קטע עם שני המשטחים, אולי עם קוצים ומסורים
      const len = mb * 2 + Math.floor(Math.random() * (8 + diff * 10));
      pushCells(len, true, true);
      if (start > 30) {
        let x = start + mb, side = Math.random() < 0.5 ? "f" : "c";
        while (x < start + len - mb - 2) {
          const k = 2 + Math.floor(Math.random() * (2 + diff * 3));
          if (Math.random() < 0.18 + diff * 0.25 && len - (x - start) > mb + 6 && diff > 0.15) {
            obs.push({ type: "saw", x: (x + 2) * CELL, r: 30, ph: Math.random() * 6, per: 2.2 - diff * 0.8 });
            x += mb + 3;
          } else {
            obs.push({ type: "spike", x: x * CELL, w: k * CELL, side });
            // מטבעות בצד הבטוח
            for (let j = 0; j < k; j++) coins.push({ x: (x + j + 0.5) * CELL, y: side === "f" ? CEIL + 22 : FLOOR - 22 });
            x += k + mb - 1 + Math.floor(Math.random() * 4);
            side = side === "f" ? "c" : "f";
          }
        }
      } else if (start === 0) for (let j = 8; j < len; j += 2) coins.push({ x: (j + 0.5) * CELL, y: FLOOR - 22 });
      gen.last = "B";
    } else {
      // קטע עם משטח אחד בלבד (הצד השני "פתוח" לנפילה)
      const side = Math.random() < 0.5 ? "f" : "c", len = 5 + Math.floor(Math.random() * (6 + diff * 8));
      pushCells(len, side === "f", side === "c");
      for (let j = 1; j < len - 1; j++) coins.push({ x: (start + j + 0.5) * CELL, y: side === "f" ? FLOOR - 22 : CEIL + 22 });
      if (Math.random() < 0.25) obs.push({ type: "pad", x: (start + 1) * CELL, side });
      gen.last = side;
    }
  }
  // ניקוי מה שמאחורי המצלמה
  const cut = camX - 200;
  obs = obs.filter(o => o.x + (o.w || 80) > cut); coins = coins.filter(c => c.x > cut && !c.taken);
}

function reset() {
  cells = []; obs = []; coins = []; parts = []; trail = [];
  camX = 0; speed = 360; t = 0; score = 0; coinCount = 0; shake = 0; slow = 1; boostT = 0;
  gen = { last: "start" }; gen.last = "C0"; // מתחילים בקטע "שניהם"
  Object.assign(P, { y: FLOOR - PS / 2, vy: 0, g: 1, rot: 0, rotT: 0, grounded: true, coyote: 0, buf: 0, dead: false, why: "" });
  generate();
}

// ---------------- קלט ----------------
function flipPress() {
  if (state === "menu" || state === "over") { if (state === "over" && performance.now() - overAt < 450) return; start(); return; }
  if (state !== "play") return;
  P.buf = 0.14;
}
addEventListener("keydown", e => {
  if (["Space", "ArrowUp", "ArrowDown", "KeyW", "KeyS"].includes(e.code)) { e.preventDefault(); if (!e.repeat) flipPress(); }
  if (e.code === "KeyP" || e.code === "Escape") togglePause();
});
cv.addEventListener("pointerdown", e => { e.preventDefault(); flipPress(); });
$("#menu").addEventListener("pointerdown", e => { if (e.target.closest("button")) return; });
addEventListener("blur", () => { if (state === "play") togglePause(); });
function togglePause() {
  if (state === "play") { state = "pause"; $("#pause").classList.remove("hidden"); Poki.stop(); }
  else if (state === "pause") { state = "play"; $("#pause").classList.add("hidden"); Poki.start(); if (A.ctx) A.next = A.ctx.currentTime + 0.05; }
}
$("#resume").onclick = togglePause; $("#pausebtn").onclick = e => { e.stopPropagation(); togglePause(); };

let adBusy = false;
function start() {
  if (adBusy) return;
  adBusy = true; audioInit(); Poki.stop();
  const mute = () => { if (A.out) A.out.gain.value = 0; }, unmute = () => { if (A.out) A.out.gain.value = A.muted ? 0 : 0.5; };
  Poki.breakThen(mute, unmute).then(() => { adBusy = false; begin(); });
}
function begin() {
  reset(); state = "play"; Poki.start();
  $("#menu").classList.add("hidden"); $("#over").classList.add("hidden"); $("#hud").classList.remove("hidden"); $("#pausebtn").classList.remove("hidden");
  if (A.ctx) { A.next = A.ctx.currentTime + 0.1; A.step = 0; }
}
let overAt = 0;
function die(why = "") {
  if (P.dead) return;
  P.why = why;
  P.dead = true; sfx.die(); Poki.stop(); shake = 22; flashT = 0.25; slow = 0.25;
  const px = camX + LW * 0.28;
  for (let i = 0; i < 40; i++) parts.push({ x: px, y: P.y, vx: (Math.random() - 0.5) * 700, vy: (Math.random() - 0.5) * 700, life: 0.9, max: 0.9, s: 4 + Math.random() * 7, c: ["#ffe14d", "#ff3d7f", "#3dfcff"][i % 3] });
  setTimeout(() => {
    state = "over"; overAt = performance.now();
    const total = Math.floor(score), best = store.get("best", 0), rec = total > best;
    if (rec) store.set("best", total);
    store.set("coins", store.get("coins", 0) + coinCount);
    $("#oScore").textContent = total; $("#oBest").textContent = Math.max(best, total);
    $("#new").classList.toggle("hidden", !rec);
    $("#over").classList.remove("hidden"); $("#hud").classList.add("hidden"); $("#pausebtn").classList.add("hidden");
  }, 900);
}

// ---------------- עדכון ----------------
function update(dt) {
  t += dt;
  const sdt = dt * slow;
  if (slow < 1) slow = Math.min(1, slow + dt * 0.6);
  for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; }
  parts = parts.filter(p => p.life > 0);
  shake *= Math.exp(-dt * 7); if (flashT > 0) flashT -= dt;
  if (P.dead) return;
  speed = Math.min(840, speed + 7 * sdt) ;
  const v = speed * (boostT > 0 ? 1.45 : 1);
  if (boostT > 0) boostT -= sdt;
  camX += v * sdt; score += v * sdt / CELL; generate();
  const px = camX + LW * 0.28, x0 = px - PS / 2 + 3, x1 = px + PS / 2 - 3;
  const sf = surfacesUnder(x0, x1);
  // היפוך
  if (P.buf > 0) P.buf -= sdt;
  if (P.coyote > 0) P.coyote -= sdt;
  if (P.buf > 0 && (P.grounded || P.coyote > 0)) {
    P.g *= -1; P.vy = P.g * 160; P.grounded = false; P.coyote = 0; P.buf = 0; P.rotT += Math.PI;
    sfx.flip(P.g < 0);
    for (let i = 0; i < 12; i++) parts.push({ x: px, y: P.y + (P.g > 0 ? -PS / 2 : PS / 2), vx: (Math.random() - 0.7) * 300, vy: -P.g * Math.random() * 200, life: 0.4, max: 0.4, s: 3, c: "#3dfcff" });
  }
  // פיזיקה אנכית
  const prevY = P.y;
  P.vy += P.g * 3100 * sdt;
  P.y += P.vy * sdt;
  const was = P.grounded; P.grounded = false;
  if (P.g > 0) {
    // נחיתה: חצינו את גובה הרצפה בפריים הזה (או עומדים עליה)
    if (sf.f && prevY + PS / 2 <= FLOOR + 1 && P.y + PS / 2 >= FLOOR) { P.y = FLOOR - PS / 2; P.vy = 0; P.grounded = true; }
    // נפלנו לחור והרצפה שמגיעה פוגעת בנו מהצד
    else if (cellAt(x1).f && prevY + PS / 2 > FLOOR + 2 && P.y - PS / 2 < LH) die("wall-floor");
  } else {
    if (sf.c && prevY - PS / 2 >= CEIL - 1 && P.y - PS / 2 <= CEIL) { P.y = CEIL + PS / 2; P.vy = 0; P.grounded = true; }
    else if (cellAt(x1).c && prevY - PS / 2 < CEIL - 2 && P.y + PS / 2 > 0) die("wall-ceil");
  }
  if (was && !P.grounded) P.coyote = 0.09;
  if (!was && P.grounded) { for (let i = 0; i < 6; i++) parts.push({ x: px + (Math.random() - 0.5) * PS, y: P.g > 0 ? FLOOR : CEIL, vx: (Math.random() - 0.5) * 150, vy: -P.g * 80, life: 0.3, max: 0.3, s: 3, c: "#ffffffaa" }); }
  if (P.y > LH + 80 || P.y < -80) die("fell");
  P.rot += (P.rotT - P.rot) * Math.min(1, sdt * 14);
  // מכשולים
  for (const o of obs) {
    if (o.type === "spike") {
      if (x1 > o.x + 6 && x0 < o.x + o.w - 6) {
        if (o.side === "f" && P.y + PS / 2 > FLOOR - 18) die("spike");
        if (o.side === "c" && P.y - PS / 2 < CEIL + 18) die("spike");
      }
    } else if (o.type === "saw") {
      const sy = sawY(o), dx = Math.max(x0 - 3, Math.min(o.x, x1 + 3)) - o.x, dy = Math.max(P.y - PS / 2, Math.min(sy, P.y + PS / 2)) - sy;
      if (dx * dx + dy * dy < (o.r - 4) ** 2) die("saw");
    } else if (o.type === "pad" && !o.used && Math.abs(px - o.x - 20) < 30 && P.grounded) { o.used = true; boostT = 1.3; sfx.boost(); shake = 6; }
  }
  for (const c of coins) if (!c.taken && Math.abs(c.x - px) < 24 && Math.abs(c.y - P.y) < 28) {
    c.taken = true; coinCount++; score += 5; sfx.coin();
    for (let i = 0; i < 8; i++) parts.push({ x: c.x, y: c.y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, life: 0.35, max: 0.35, s: 3, c: "#ffe14d" });
  }
  trail.push({ x: px, y: P.y, r: P.rot }); if (trail.length > 10) trail.shift();
}
const sawY = o => (CEIL + FLOOR) / 2 + Math.sin(t * (Math.PI * 2 / o.per) + o.ph) * ((FLOOR - CEIL) / 2 - o.r - 4);

// ---------------- ציור ----------------
const stars = Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random() * 0.6, s: Math.random() * 1.6 + 0.4, p: Math.random() * 6 }));
const mountains = Array.from({ length: 40 }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)));
const city = Array.from({ length: 60 }, (_, i) => ({ w: 30 + (i * 37) % 50, h: 50 + (i * 73) % 140 }));
function drawBG() {
  const g = ctx.createLinearGradient(0, 0, 0, LH);
  g.addColorStop(0, "#12051f"); g.addColorStop(0.45, "#3a0b5a"); g.addColorStop(0.75, "#a3195b"); g.addColorStop(1, "#ff7a3d");
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
  for (const s of stars) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + s.p)); ctx.fillStyle = "#fff"; ctx.fillRect(((s.x * LW - camX * 0.02) % LW + LW) % LW, s.y * LH, s.s, s.s); }
  ctx.globalAlpha = 1;
  // שמש עם פסים
  const sx = LW * 0.68, sy = LH * 0.58, sr = LH * 0.26;
  const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr); sg.addColorStop(0, "#ffe14d"); sg.addColorStop(1, "#ff3d7f");
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.fill();
  ctx.fillStyle = "#a3195b";
  for (let i = 0; i < 7; i++) { const y = sy + sr * (0.1 + i * 0.13); ctx.fillRect(sx - sr, y, sr * 2, 2 + i * 1.6); }
  // הרים (פרלקסה)
  ctx.fillStyle = "#2a0a3d"; ctx.strokeStyle = "#ff3d7f88"; ctx.lineWidth = 2;
  const off = (camX * 0.08) % 120;
  ctx.beginPath(); ctx.moveTo(-off - 120, LH);
  for (let i = 0; i < 40; i++) { const x = -off - 120 + i * 120 * 0.5; ctx.lineTo(x, LH * 0.82 - mountains[(i + Math.floor(camX * 0.08 / 60)) % 40] * LH * 0.3); }
  ctx.lineTo(LW + 200, LH); ctx.closePath(); ctx.fill(); ctx.stroke();
  // קו עירוני
  const co = (camX * 0.22) % 2400;
  let x = -co;
  for (let k = 0; x < LW; k++) {
    const b = city[k % city.length];
    ctx.fillStyle = "#16061f"; ctx.fillRect(x, LH - b.h - 20, b.w, b.h + 20);
    ctx.fillStyle = "#ffe14d55";
    for (let wy = LH - b.h - 10; wy < LH - 30; wy += 16) for (let wx = x + 5; wx < x + b.w - 6; wx += 10) if (((wx * 7 + wy * 3) | 0) % 5 === 0) ctx.fillRect(wx, wy, 4, 6);
    x += b.w + 6;
  }
}
function drawWorld() {
  const i0 = Math.floor((camX - 40) / CELL), i1 = Math.ceil((camX + LW + 40) / CELL);
  for (const side of ["f", "c"]) {
    let i = i0;
    while (i <= i1) {
      if (!(cells[i] || {})[side]) { i++; continue; }
      let j = i; while (j <= i1 && (cells[j] || {})[side]) j++;
      const x = i * CELL - camX, w = (j - i) * CELL;
      const y = side === "f" ? FLOOR : 0, h = side === "f" ? LH - FLOOR : CEIL;
      const g = ctx.createLinearGradient(0, side === "f" ? FLOOR : CEIL, 0, side === "f" ? LH : 0);
      g.addColorStop(0, "#3a1060"); g.addColorStop(1, "#12051f");
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      // רשת על המשטח
      ctx.strokeStyle = "#3dfcff22"; ctx.lineWidth = 1;
      for (let gx = Math.ceil((i * CELL) / 40) * 40; gx < j * CELL; gx += 40) { ctx.beginPath(); ctx.moveTo(gx - camX, y); ctx.lineTo(gx - camX, y + h); ctx.stroke(); }
      // שפה זוהרת
      ctx.shadowColor = "#3dfcff"; ctx.shadowBlur = 14; ctx.fillStyle = "#3dfcff";
      ctx.fillRect(x, side === "f" ? FLOOR - 2 : CEIL - 2, w, 4); ctx.shadowBlur = 0;
      i = j;
    }
  }
  for (const o of obs) {
    const x = o.x - camX; if (x > LW + 100 || x < -150) continue;
    if (o.type === "spike") {
      ctx.fillStyle = "#ff3d7f"; ctx.shadowColor = "#ff3d7f"; ctx.shadowBlur = 12;
      for (let sx = 0; sx < o.w; sx += 20) {
        ctx.beginPath();
        if (o.side === "f") { ctx.moveTo(x + sx, FLOOR); ctx.lineTo(x + sx + 10, FLOOR - 24); ctx.lineTo(x + sx + 20, FLOOR); }
        else { ctx.moveTo(x + sx, CEIL); ctx.lineTo(x + sx + 10, CEIL + 24); ctx.lineTo(x + sx + 20, CEIL); }
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    } else if (o.type === "saw") {
      const y = sawY(o);
      ctx.strokeStyle = "#ffffff33"; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(x, CEIL); ctx.lineTo(x, FLOOR); ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 12);
      ctx.shadowColor = "#ff3d3d"; ctx.shadowBlur = 18; ctx.fillStyle = "#e8e8f0";
      ctx.beginPath();
      for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, r = k % 2 ? o.r : o.r - 9; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff3d3d"; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
      ctx.restore();
    } else if (o.type === "pad") {
      const y = o.side === "f" ? FLOOR - 6 : CEIL; ctx.fillStyle = o.used ? "#ffffff33" : "#7dff5a"; ctx.shadowColor = "#7dff5a"; ctx.shadowBlur = o.used ? 0 : 16;
      ctx.fillRect(x, y, 60, 6); ctx.shadowBlur = 0;
      ctx.fillStyle = "#7dff5a"; ctx.font = "bold 16px Rubik"; ctx.textAlign = "center"; if (!o.used) ctx.fillText("»»", x + 30, o.side === "f" ? FLOOR - 12 : CEIL + 24);
    }
  }
  for (const c of coins) {
    const x = c.x - camX; if (c.taken || x < -20 || x > LW + 20) continue;
    const w = Math.abs(Math.cos(t * 4 + c.x * 0.01)) * 9 + 2;
    ctx.fillStyle = "#ffe14d"; ctx.shadowColor = "#ffe14d"; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.ellipse(x, c.y, w, 11, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  }
}
function drawPlayer() {
  const px = LW * 0.28;
  trail.forEach((tr, i) => {
    ctx.globalAlpha = i / trail.length * 0.35;
    ctx.fillStyle = boostT > 0 ? "#7dff5a" : "#3dfcff";
    ctx.save(); ctx.translate(tr.x - camX, tr.y); ctx.rotate(tr.r); ctx.fillRect(-PS / 2, -PS / 2, PS, PS); ctx.restore();
  });
  ctx.globalAlpha = 1;
  if (P.dead) return;
  ctx.save(); ctx.translate(px, P.y); ctx.rotate(P.rot);
  ctx.shadowColor = "#ffe14d"; ctx.shadowBlur = 20;
  ctx.fillStyle = "#ffe14d"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-PS / 2, -PS / 2, PS, PS, 6) : ctx.rect(-PS / 2, -PS / 2, PS, PS); ctx.fill();
  ctx.shadowBlur = 0;
  // פנים: עיניים מסתכלות קדימה
  ctx.fillStyle = "#2a0a3d"; ctx.fillRect(2, -6, 6, 8); ctx.fillRect(10, -6, 5, 8);
  ctx.fillStyle = "#fff"; ctx.fillRect(5, -5, 2, 3); ctx.fillRect(12, -5, 2, 3);
  ctx.fillStyle = "#ff3d7f"; ctx.fillRect(-PS / 2, PS / 2 - 6, PS, 6);
  ctx.restore();
}
function draw() {
  ctx.setTransform(DPR * S, 0, 0, DPR * S, (Math.random() - 0.5) * shake * DPR, (Math.random() - 0.5) * shake * DPR);
  drawBG();
  if (state !== "menu") { drawWorld(); drawPlayer(); }
  for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c; ctx.fillRect(p.x - camX - p.s / 2, p.y - p.s / 2, p.s, p.s); }
  ctx.globalAlpha = 1;
  if (flashT > 0) { ctx.fillStyle = `rgba(255,255,255,${flashT * 2})`; ctx.fillRect(0, 0, LW, LH); }
  if (state === "menu") {
    // בתפריט: קובייה שמתהפכת לבד
    const y = LH * 0.82 + Math.sin(t * 2) * 10;
    ctx.save(); ctx.translate(LW * 0.5, y); ctx.rotate(Math.floor(t) * Math.PI + Math.min(1, (t % 1) * 4) * Math.PI);
    ctx.fillStyle = "#ffe14d"; ctx.shadowColor = "#ffe14d"; ctx.shadowBlur = 20; ctx.fillRect(-PS / 2, -PS / 2, PS, PS); ctx.restore(); ctx.shadowBlur = 0;
  }
}
let lastHud = "";
function hud() {
  const s = Math.floor(score), m = (speed / 360 * (boostT > 0 ? 1.45 : 1)).toFixed(1), k = s + "|" + coinCount + "|" + m;
  if (k === lastHud) return; lastHud = k;
  $("#score").textContent = s; $("#coins").innerHTML = coinCount + "<small>coins</small>"; $("#spd").textContent = "x" + m;
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (state === "play") { update(dt); hud(); music(); }
  else if (state === "menu" || state === "over") { t += dt; for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; } parts = parts.filter(p => p.life > 0); shake *= 0.9; }
  draw();
}
requestAnimationFrame(loop);
Poki.loaded();
$("#mBest").textContent = store.get("best", 0); $("#mCoins").textContent = store.get("coins", 0);
$("#play").onclick = e => { e.stopPropagation(); start(); };
$("#again").onclick = e => { e.stopPropagation(); start(); };
window.__gf = { start, get t() { return t; }, get state() { return state; }, P, update, flipPress, get speed() { return speed; }, get score() { return score; }, cells: () => cells, obs: () => obs, get camX() { return camX; }, set camX(v) { camX = v; } };
}
