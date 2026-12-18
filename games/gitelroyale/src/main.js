import * as THREE from "three";
import { GLTFLoader } from "../vendor/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "../vendor/jsm/environments/RoomEnvironment.js";
import { World } from "./world.js";
import { Audio } from "./audio.js";
import { WEAPONS, ARMOR_PRICE, damage, Viewmodel, Effects } from "./weapons.js";
import { Actor, Bot, RemoteActor, TEAM } from "./actors.js";
import { Net, newCode, cleanCode } from "./net.js";

const $ = s => document.querySelector(s);
const WIN_ROUNDS = 8, ROUND_TIME = 115, FREEZE = 7, END_TIME = 5;
const NAMES = { raiders: ["Falcon", "Ziv", "Rex", "Orion"], wardens: ["Kobra", "Atlas", "Nomad", "Ghost", "Bishop"] };

// ---------------- הגדרות ----------------
const settings = Object.assign({ sens: 1.6, fov: 85, vol: 0.7, difficulty: "normal", name: "", fill: true },
  (() => { try { return JSON.parse(localStorage.getItem("gitel:settings")) || {}; } catch { return {}; } })());
const saveSettings = () => { try { localStorage.setItem("gitel:settings", JSON.stringify(settings)); } catch {} };

// ---------------- רנדור וסצנה ----------------
const canvas = $("#c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.05, 900);
scene.fog = new THREE.Fog(0xd9b48a, 70, 420);

// שמיים: מעבר צבעים של שקיעה + זוהר שמש
const SUN_DIR = new THREE.Vector3(-0.75, 0.32, -0.45).normalize();
scene.add(new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sun: { value: SUN_DIR } },
  vertexShader: "varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
  fragmentShader: `varying vec3 v; uniform vec3 sun;
    void main(){ float h = clamp(v.y,0.,1.);
      vec3 c = mix(vec3(0.96,0.72,0.47), vec3(0.28,0.45,0.72), pow(h,0.55));
      c = mix(c, vec3(0.55,0.45,0.42), clamp(-v.y*4.,0.,1.));
      float s = max(dot(v, sun), 0.); c += vec3(1.,0.75,0.45)*pow(s,350.)*3. + vec3(1.,0.6,0.3)*pow(s,8.)*0.35;
      gl_FragColor = vec4(c,1.); }`
})));
scene.add(new THREE.HemisphereLight(0xcfdcff, 0x6b5443, 1.15));
const sun = new THREE.DirectionalLight(0xffd2a0, 3.0);
sun.position.copy(SUN_DIR).multiplyScalar(90);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 55, bottom: -55, near: 1, far: 260 });
scene.add(sun);
// סביבת השתקפויות (למתכת של הנשקים)
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex; scene.environmentIntensity = 0.35;
const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: 0x24434d, roughness: 0.25, metalness: 0.4 }));
water.rotation.x = -Math.PI / 2; water.position.y = -0.4; scene.add(water);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();

// ---------------- טעינה ----------------
const manager = new THREE.LoadingManager();
manager.onProgress = (url, a, b) => { $("#loadbar").style.width = (a / b * 100) + "%"; };
const loader = new GLTFLoader(manager);
const loadGLB = u => new Promise((res, rej) => loader.load(u, res, ev => {
  if (ev.total) $("#loadbar").style.width = Math.round(ev.loaded / ev.total * 100) + "%";
}, rej));

const audio = new Audio(); audio.setVolume(settings.vol);
const game = {
  scene, settings, actors: [], phase: "menu", round: 0, score: { raiders: 0, wardens: 0 }, lossStreak: { raiders: 0, wardens: 0 },
  timer: 0, assets: {}, paused: true, mode: "solo", byId: {}, net: null,
};
const online = () => game.mode !== "solo";

(async function load() {
  try {
    const [layout, map, soldier, weapons] = await Promise.all([
      fetch("assets/layout.json").then(r => r.json()),
      loadGLB("assets/map.glb"), loadGLB("assets/soldier.glb"), loadGLB("assets/weapons.glb"),
    ]);
    game.assets = { layout, soldier, weapons };
    const aniso = renderer.capabilities.getMaxAnisotropy();
    map.scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      for (const m of [].concat(o.material)) if (m.map) { m.map.anisotropy = aniso; }
    });
    scene.add(map.scene);
    game.world = new World(layout);
    game.fx = new Effects(scene);
    game.vm = new Viewmodel(weapons);
    game.vm.scene.environment = envTex; game.vm.scene.environmentIntensity = 0.35;
    setup();
    $("#loading").classList.add("hidden");
    $("#menu").classList.remove("hidden");
    requestAnimationFrame(loop);
  } catch (e) {
    $("#loadtxt").textContent = "שגיאה בטעינה: " + e.message;
    console.error(e);
  }
})();

// ---------------- שחקן ----------------
const player = new Actor("אתה", "raiders", true);
const input = { keys: {}, mouse: false, dx: 0, dy: 0, fireHeld: false };
const P = { fireCd: 0, shotIdx: 0, lastShot: 0, punchP: 0, punchY: 0, reloadT: 0, scope: 0, stepAcc: 0, wasGrounded: true, specIdx: 0, prevWeapon: "pistol" };

function setup() {
  game.player = player;
  game.actors = [player]; game.bots = [];
  drawMinimapBase();
  menuUI();
}
// בונה את רשימת השחקנים. roster: [{id, name, team, bot, peer}]
function buildRoster(roster, myId) {
  for (const a of game.actors) if (a.dispose) a.dispose();
  game.actors = []; game.byId = {};
  for (const r of roster) {
    let a;
    if (r.id === myId) { a = player; player.name = r.name; player.team = r.team; }
    else if (r.bot && game.mode !== "client") a = new Bot(r.name, r.team, game);
    else a = new RemoteActor(r.name, r.team, game, !!r.bot);
    a.netId = r.id; a.peer = r.peer; a.alive = false;
    if (a.view) a.view.root.visible = false;
    game.actors.push(a); game.byId[r.id] = a;
  }
  game.bots = game.actors.filter(a => a instanceof Bot);
}
function soloRoster() {
  return [{ id: "p0", name: settings.name || "אתה", team: "raiders" },
    ...NAMES.raiders.map((n, i) => ({ id: "b" + i, name: n, team: "raiders", bot: true })),
    ...NAMES.wardens.map((n, i) => ({ id: "b" + (i + 4), name: n, team: "wardens", bot: true }))];
}

// ---------------- ירי (משותף לשחקן ולבוטים) ----------------
const _v = new THREE.Vector3(), _m = new THREE.Vector3();
// מעקב קרן: מה הכדור פוגע בו
function trace(shooter, origin, dir) {
  const wall = game.world.ray(origin, dir, 260);
  let maxT = wall ? wall.t : 260, victim = null, hit = null;
  for (const a of game.actors) {
    if (a === shooter || !a.alive || a.team === shooter.team) continue;
    const h = a.hitTest(origin, dir, maxT);
    if (h && h.t < maxT) { maxT = h.t; victim = a; hit = h; }
  }
  return { end: origin.clone().addScaledVector(dir, maxT), wall: victim ? null : wall, victim, hit, t: maxT };
}
// אפקטים של ירייה (נותב, הבזק, סאונד, פגיעה בקיר/דם)
function shotFx(shooter, w, end, wallNormal, blood, origin, dir) {
  let muzzle;
  if (shooter.isPlayer) muzzle = camera.position.clone().add(_v.set(0.14, -0.12, -0.6).applyQuaternion(camera.quaternion));
  else { muzzle = shooter.view.muzzleWorld(new THREE.Vector3()); game.fx.muzzle(muzzle); }
  if (Math.random() < (w.auto ? 0.55 : 0.9)) game.fx.tracer(muzzle, end);
  if (shooter.isPlayer) audio.shot(w.sound, 0, 0); else sound3d("shot", shooter.pos, w.sound);
  shooter.lastFired = performance.now();
  if (blood) game.fx.blood(end);
  else if (wallNormal) {
    game.fx.impact(end, wallNormal);
    if (shooter.isPlayer || end.distanceTo(camera.position) < 20) audio.impact(end.distanceTo(camera.position), panOf(end));
  }
  // שריקת קליע ליד השחקן
  if (!shooter.isPlayer && player.alive && shooter.team !== player.team && origin) {
    const pe = player.eye(_m), t = pe.clone().sub(origin).dot(dir), maxT = origin.distanceTo(end);
    if (t > 0 && t < maxT - 0.5 && origin.clone().addScaledVector(dir, t).distanceTo(pe) < 1.4) audio.whiz(panOf(shooter.pos));
  }
}
const v3 = a => a.map(x => Math.round(x * 100) / 100);
game.fire = function (shooter, origin, dir, w) {
  const r = trace(shooter, origin, dir);
  shotFx(shooter, w, r.end, r.wall && r.wall.normal, !!r.victim, origin, dir);
  if (game.mode === "client") {
    // אצל אורח: מדווחים למארח על הירייה ועל הפגיעה (המארח מחליט על הנזק)
    game.net.send({ t: "f", o: v3(origin.toArray()), d: v3(dir.toArray()), e: v3(r.end.toArray()), w: w.id, n: r.wall ? r.wall.normal : null,
      v: r.victim ? r.victim.netId : null, hd: r.hit ? r.hit.head : false, lg: r.hit ? r.hit.leg : false });
    return;
  }
  for (const b of game.bots) if (b.alive) b.hearShot(origin, shooter);
  if (game.mode === "host") game.net.broadcast({ t: "fx", s: shooter.netId, e: v3(r.end.toArray()), n: r.wall ? r.wall.normal : null, b: r.victim ? 1 : 0, w: w.id, o: v3(origin.toArray()), d: v3(dir.toArray()) });
  if (r.victim) applyHit(shooter, r.victim, w, origin.distanceTo(r.end), r.hit.head, r.hit.leg);
};
// נזק (רק במצב יחיד או אצל המארח)
function applyHit(shooter, victim, w, dist, head, leg) {
  if (!victim.alive) return;
  victim.legHit = leg;
  const dmg = damage(w, dist, head, victim);
  victim.hp -= dmg; shooter.dmgDone += dmg;
  const killed = victim.hp <= 0;
  if (shooter.isPlayer) showHit(head, killed);
  else if (shooter.peer) game.net.sendTo(shooter.peer, { t: "hit", hd: head, k: killed });
  if (victim.isPlayer) playerHurt(shooter);
  else if (victim.peer) game.net.sendTo(victim.peer, { t: "hurt", s: shooter.netId });
  else if (victim.onHurt) victim.onHurt(shooter);
  if (killed) kill(shooter, victim, w, head);
}

function kill(killer, victim, w, head) {
  victim.hp = 0; victim.alive = false; victim.deaths++;
  if (victim.die) victim.die();
  if (killer) { killer.kills++; if (head) killer.hs++; killer.money = Math.min(16000, killer.money + w.reward); }
  if (game.mode === "host") game.net.broadcast({ t: "kill", k: killer && killer.netId, v: victim.netId, w: w.id, hd: head });
  onKilled(killer, victim, w, head);
}
function onKilled(killer, victim, w, head) {
  if (killer) addFeed(killer, victim, w, head);
  if (victim.isPlayer) {
    P.scope = 0; game.vm.setHidden(true); camera.fov = settings.fov; camera.updateProjectionMatrix();
    flashCenter("נהרגת — צופה בחבר לקבוצה", 2500);
    P.specIdx = 0;
  }
  if (killer && killer.isPlayer) audio.hitmark(true);
}

// ---------------- סאונד במרחב ----------------
function panOf(p) {
  const right = _v.set(1, 0, 0).applyQuaternion(camera.quaternion);
  const d = p.clone().sub(camera.position); d.y = 0; d.normalize();
  return d.dot(right) * 0.85;
}
function sound3d(kind, p, arg) {
  const dist = p.distanceTo(camera.position);
  if (kind === "shot") audio.shot(arg, Math.max(1, dist), panOf(p));
  else if (kind === "step" && dist < 22) audio.step(dist, panOf(p), 0.16);
}
game.sound3d = sound3d;

// ---------------- סיבובים ----------------
function startMatch() {
  if (game.mode === "solo") buildRoster(soloRoster(), "p0");
  game.round = 0; game.score = { raiders: 0, wardens: 0 }; game.lossStreak = { raiders: 0, wardens: 0 };
  for (const a of game.actors) { a.money = 800; a.kills = a.deaths = a.hs = a.dmgDone = 0; a.armor = 0; a.resetWeapons(); a.alive = false; }
  $("#feed").innerHTML = "";
  startRound();
}
function startRound() {
  game.round++;
  game.phase = "freeze"; game.timer = FREEZE;
  game.fx.clearDecals();
  const L = game.world.layout;
  const sp = { raiders: [...L.spawns.raiders].sort(() => Math.random() - 0.5), wardens: [...L.spawns.wardens].sort(() => Math.random() - 0.5) };
  for (const a of game.actors) {
    const s = sp[a.team].pop();
    const yaw = a.team === "raiders" ? -Math.PI / 2 : Math.PI / 2;
    if (!a.alive) a.resetWeapons(); else a.refill();
    a.current = a.primary || "pistol";
    a.armorKeep = a.alive;
    a.spawnInfo = [s[0], s[1], yaw];
    a.keep = a.alive;
    if (a.isPlayer) {
      a.pos.set(s[0], 0, s[1]); a.vel.set(0, 0, 0); a.yaw = yaw; a.pitch = 0; a.alive = true; a.hp = 100; a.crouch = false;
    } else if (a instanceof Bot) { a.spawn(s[0], s[1], yaw); a.buy(); a.current = a.primary || "pistol"; a.view.setGun(a.current); }
    else { a.spawnAt(s[0], s[1], yaw); a.hp = 100; }
  }
  if (game.mode === "host") {
    const sp2 = {}, keep = {}, money = {};
    for (const a of game.actors) { sp2[a.netId] = v3(a.spawnInfo); keep[a.netId] = a.keep; money[a.netId] = a.money; }
    game.net.broadcast({ t: "round", n: game.round, sp: sp2, keep, money, score: game.score });
  }
  P.reloadT = 0; P.scope = 0; P.shotIdx = 0; P.punchP = P.punchY = 0;
  game.vm.setHidden(false); game.vm.setWeapon(player.current);
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  banner(`סיבוב ${game.round}`, "B לקנייה · מתחילים בעוד רגע", FREEZE * 1000 - 600);
}
function endRound(winner, why) {
  if (game.phase !== "live") return;
  game.phase = "end"; game.timer = END_TIME;
  const loser = winner === "raiders" ? "wardens" : "raiders";
  game.score[winner]++;
  game.lossStreak[winner] = 0; game.lossStreak[loser] = Math.min(4, game.lossStreak[loser] + 1);
  for (const a of game.actors) {
    const bonus = a.team === winner ? 3250 : 1400 + 500 * (game.lossStreak[loser] - 1);
    a.money = Math.min(16000, a.money + bonus);
  }
  if (game.mode === "host") game.net.broadcast({ t: "phase", phase: "end", timer: END_TIME, score: game.score, winner, why });
  roundEndFx(winner, why);
}
function roundEndFx(winner, why) {
  const mine = winner === player.team;
  banner(mine ? "ניצחנו בסיבוב!" : "הפסדנו בסיבוב", why, END_TIME * 1000 - 500, TEAM[winner].css);
  mine ? audio.win() : audio.lose();
}
function checkRound() {
  if (game.phase !== "live") return;
  const alive = t => game.actors.filter(a => a.team === t && a.alive).length;
  const r = alive("raiders"), w = alive("wardens");
  if (!w) endRound("raiders", "כל השומרים חוסלו");
  else if (!r) endRound("wardens", "כל הפושטים חוסלו");
  else if (game.timer <= 0) {
    if (r > w) endRound("raiders", "הזמן נגמר — נשארו יותר פושטים");
    else endRound("wardens", "הזמן נגמר — השומרים החזיקו");
  }
}
function updateRound(dt) {
  game.timer -= dt;
  if (game.phase === "freeze" && game.timer <= 0) {
    game.phase = "live"; game.timer = ROUND_TIME; liveFx();
    if (game.mode === "host") game.net.broadcast({ t: "phase", phase: "live", timer: ROUND_TIME });
  } else if (game.phase === "live") checkRound();
  else if (game.phase === "end" && game.timer <= 0) {
    if (game.score.raiders >= WIN_ROUNDS || game.score.wardens >= WIN_ROUNDS) matchOver();
    else startRound();
  }
}
function liveFx() { audio.roundStart(); flashCenter("קדימה!", 1200); closeBuy(); bannerT = Math.min(bannerT, 0.01); }
function matchOver() {
  if (game.mode === "host") { sendState(); game.net.broadcast({ t: "over", score: game.score }); }
  game.phase = "over";
  document.exitPointerLock?.();
  const won = game.score[player.team] >= WIN_ROUNDS;
  $("#overTitle").textContent = won ? "ניצחון!" : "הפסד";
  $("#overTitle").style.color = won ? "#9cff8a" : "#ff6a5a";
  $("#overScore").textContent = `פושטים ${game.score.raiders} : ${game.score.wardens} שומרים`;
  $("#overBoard").innerHTML = boardHTML();
  $("#over").classList.remove("hidden");
  $("#hud").classList.add("hidden");
  $("#again").textContent = game.mode === "client" ? "חזרה לחדר" : game.mode === "host" ? "משחק חוזר עם החדר" : "משחק חדש";
}

// ---------------- שליטה ----------------
addEventListener("keydown", e => {
  if (game.phase === "menu" || game.phase === "over" || game.phase === "lobby") return;
  if (e.code === "Tab") { e.preventDefault(); $("#board").innerHTML = boardHTML(); $("#board").classList.remove("hidden"); }
  if (e.ctrlKey && e.code !== "ControlLeft" && e.code !== "ControlRight") e.preventDefault();
  if (input.keys[e.code]) return;
  input.keys[e.code] = true;
  if (!player.alive || game.paused) return;
  if (e.code === "KeyR") reload();
  if (e.code === "Digit1" && player.primary && !buyOpen) switchTo(player.primary);
  if (e.code === "Digit2" && !buyOpen) switchTo("pistol");
  if (e.code === "KeyQ") switchTo(P.prevWeapon);
  if (e.code === "KeyB") buyOpen ? closeBuy() : openBuy();
  if (buyOpen && /^Digit[1-5]$/.test(e.code)) buyItem(+e.code.slice(5) - 1);
  if (e.code === "Space" && player.grounded) { player.vel.y = 6.6; player.grounded = false; }
});
addEventListener("keyup", e => {
  input.keys[e.code] = false;
  if (e.code === "Tab") $("#board").classList.add("hidden");
});
addEventListener("blur", () => { input.keys = {}; input.mouse = false; });
addEventListener("mousemove", e => {
  if (document.pointerLockElement !== canvas) return;
  input.dx += e.movementX; input.dy += e.movementY;
});
addEventListener("mousedown", e => {
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) { input.mouse = true; input.fireHeld = false; if (!player.alive) P.specIdx++; }
  if (e.button === 2 && player.alive && WEAPONS[player.current].scope && P.reloadT <= 0) toggleScope();
});
addEventListener("mouseup", e => { if (e.button === 0) input.mouse = false; });
addEventListener("contextmenu", e => e.preventDefault());
addEventListener("wheel", e => { if (document.pointerLockElement === canvas && player.alive && player.primary) switchTo(player.current === "pistol" ? player.primary : "pistol"); }, { passive: true });

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) { game.paused = false; $("#pause").classList.add("hidden"); }
  else if (game.phase !== "menu" && game.phase !== "over" && game.phase !== "lobby") {
    game.paused = true; input.keys = {}; input.mouse = false;
    $("#pause").classList.remove("hidden"); $("#board").classList.add("hidden");
  }
});
function lock() { audio.init(); const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); }

function switchTo(id) {
  if (!id || id === player.current || !player.ammo[id]) return;
  P.prevWeapon = player.current; player.current = id;
  P.reloadT = 0; P.scope = 0; P.fireCd = 0.35; P.shotIdx = 0;
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  game.vm.setHidden(false); game.vm.setWeapon(id);
  audio.click(0.25, 1800);
}
function reload() {
  const w = WEAPONS[player.current], a = player.ammo[player.current];
  if (P.reloadT > 0 || a.mag >= w.mag || a.reserve <= 0) return;
  P.reloadT = w.reload; P.scope = 0; game.vm.setHidden(false);
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  game.vm.startReload(w.reload); audio.reload(w.reload);
}
function toggleScope() {
  P.scope = (P.scope + 1) % 3;
  camera.fov = [settings.fov, 32, 12][P.scope]; camera.updateProjectionMatrix();
  game.vm.setHidden(P.scope > 0); audio.click(0.2, 2600);
}

// ---------------- קנייה ----------------
let buyOpen = false;
const SHOP = [
  { id: "smg", label: "תת-מקלע" }, { id: "rifle", label: "רובה סער" }, { id: "sniper", label: "רובה צלפים" },
  { id: "armor", label: "שריון + קסדה" }, { id: "pistol", label: "תחמושת לאקדח" },
];
function canBuyNow() {
  const L = game.world.layout, sx = L.spawns[player.team][0][0];
  return player.alive && (game.phase === "freeze" || (game.phase === "live" && ROUND_TIME - game.timer < 20 && Math.abs(player.pos.x - sx) < 12));
}
function openBuy() {
  if (!canBuyNow()) { flashCenter("אפשר לקנות רק בתחילת הסיבוב ובאזור הספאון", 1500); return; }
  buyOpen = true; renderBuy(); $("#buy").classList.remove("hidden");
}
function closeBuy() { buyOpen = false; $("#buy").classList.add("hidden"); }
function renderBuy() {
  $("#buylist").innerHTML = SHOP.map((s, i) => {
    const w = WEAPONS[s.id], price = s.id === "armor" ? ARMOR_PRICE : w.price;
    const own = s.id === "armor" ? player.armor >= 100 : s.id !== "pistol" && player.primary === s.id;
    const stat = w ? `נזק ${w.dmg} · ${w.rpm} כד׳/דק׳ · ${w.mag} במחסנית` : "מפחית נזק לגוף ולראש";
    return `<div class="bi ${player.money < price ? "no" : ""} ${own ? "own" : ""}"><span class="k">${i + 1}</span>
      <b>${w ? w.name : "KEVLAR"}</b>${s.label}<div class="p">$${price}</div><div class="s">${stat}</div></div>`;
  }).join("");
}
function priceOf(id) { return id === "armor" ? ARMOR_PRICE : WEAPONS[id].price; }
function buyItem(i) {
  const s = SHOP[i]; if (!s || !canBuyNow()) return;
  if (s.id === "armor" ? player.armor >= 100 : s.id !== "pistol" && player.primary === s.id) return;
  if (player.money < priceOf(s.id)) return;
  if (game.mode === "client") { game.net.send({ t: "buy", i }); return; }   // המארח מאשר
  player.money -= priceOf(s.id);
  applyBuy(i);
}
function applyBuy(i) {
  const s = SHOP[i];
  if (s.id === "armor") player.armor = 100;
  else if (s.id === "pistol") { const w = WEAPONS.pistol; player.ammo.pistol = { mag: w.mag, reserve: w.reserve }; }
  else { player.giveWeapon(s.id); P.reloadT = 0; game.vm.setWeapon(s.id); P.prevWeapon = "pistol"; }
  audio.buy(); if (buyOpen) renderBuy();
}
// אצל המארח: אורח ביקש לקנות
function hostBuy(a, i) {
  const s = SHOP[i];
  if (!s || !a || !a.alive) return;
  if (!(game.phase === "freeze" || (game.phase === "live" && ROUND_TIME - game.timer < 22))) return;
  const price = priceOf(s.id);
  if (a.money < price) return;
  a.money -= price;
  if (s.id === "armor") a.armor = 100;
  game.net.sendTo(a.peer, { t: "bought", i });
}

// ---------------- עדכון השחקן ----------------
function updatePlayer(dt) {
  const w = WEAPONS[player.current], a = player.ammo[player.current];
  // מבט
  const sensK = 0.0022 * settings.sens * (P.scope ? camera.fov / settings.fov : 1);
  player.yaw -= input.dx * sensK; player.pitch -= input.dy * sensK;
  player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch));
  const look = { dx: input.dx, dy: input.dy };
  input.dx = input.dy = 0;
  // תנועה
  const k = input.keys, frozen = game.phase === "freeze" || game.phase === "end" && false;
  player.crouch = !!(k.ControlLeft || k.ControlRight || k.KeyC);
  let fx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), fz = (k.KeyS ? 1 : 0) - (k.KeyW ? 1 : 0);
  if (game.phase === "freeze") fx = fz = 0;
  const walk = k.ShiftLeft || k.ShiftRight;
  let speed = w.speed * (player.crouch ? 0.45 : walk ? 0.52 : 1) * (P.scope ? 0.6 : 1);
  const L = Math.hypot(fx, fz);
  const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  let wx = 0, wz = 0;
  if (L) { fx /= L; fz /= L; wx = fx * c + fz * s; wz = -fx * s + fz * c; }
  const acc = player.grounded ? 11 : 2.2;
  player.vel.x += (wx * speed - player.vel.x) * Math.min(1, dt * acc);
  player.vel.z += (wz * speed - player.vel.z) * Math.min(1, dt * acc);
  player.vel.y -= 20 * dt;
  const wasAir = !player.grounded, vy = player.vel.y;
  player.grounded = game.world.move(player.pos, player.vel, dt, 0.35, player.height());
  if (player.grounded && wasAir && vy < -4) audio.jumpLand();
  const sp = Math.hypot(player.vel.x, player.vel.z);
  P.stepAcc += sp * dt;
  if (P.stepAcc > 2.4 && player.grounded && !walk && !player.crouch) { P.stepAcc = 0; audio.step(0, 0, 0.12); }
  // נשק
  P.fireCd -= dt;
  if (P.reloadT > 0) {
    P.reloadT -= dt;
    if (P.reloadT <= 0) { const n = Math.min(w.mag - a.mag, a.reserve); a.mag += n; a.reserve -= n; }
  }
  const now = performance.now() / 1000;
  if (now - P.lastShot > 0.4) P.shotIdx = Math.max(0, P.shotIdx - dt * 20);
  const canFire = input.mouse && P.fireCd <= 0 && P.reloadT <= 0 && !buyOpen && game.phase !== "end" && (w.auto || !input.fireHeld);
  if (canFire && game.phase === "live") {
    if (a.mag <= 0) { if (!input.fireHeld) audio.dryFire(); input.fireHeld = true; if (a.reserve > 0) reload(); }
    else {
      a.mag--; P.fireCd = 60 / w.rpm; input.fireHeld = true; P.lastShot = now;
      const spread = currentSpread(w, sp);
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const r = Math.random() * spread, th = Math.random() * Math.PI * 2;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      dir.addScaledVector(right, Math.cos(th) * r).addScaledVector(up, Math.sin(th) * r).normalize();
      game.fire(player, camera.position.clone(), dir, w);
      game.vm.fire();
      // רתע: הקפצת המבט שמתגברת ברצף
      P.punchP += w.recoil * (0.7 + Math.min(P.shotIdx, 9) * 0.1);
      P.punchY += (Math.random() - 0.5) * w.recoil * (P.shotIdx > 3 ? 1.6 : 0.5);
      P.shotIdx++;
      if (w.id === "sniper") { P.scope = 0; camera.fov = settings.fov; camera.updateProjectionMatrix(); setTimeout(() => game.vm.setHidden(false), 0); }
      if (a.mag === 0 && a.reserve > 0) setTimeout(() => { if (player.alive && player.ammo[player.current]?.mag === 0) reload(); }, 250);
    }
  } else if (canFire && game.phase === "freeze") { input.fireHeld = true; }
  if (!input.mouse) input.fireHeld = false;
  // התאוששות מרתע
  const rec = Math.min(1, dt * (P.shotIdx > 0 && now - P.lastShot < 0.15 ? 2 : 9));
  P.punchP -= P.punchP * rec; P.punchY -= P.punchY * rec;
  game.vm.update(dt, { speed: sp, grounded: player.grounded, crouch: player.crouch }, look, innerWidth / innerHeight);
  P.spreadNow = currentSpread(w, sp);
}
function currentSpread(w, sp) {
  if (w.scope && P.scope) return w.scopedSpread + (sp > 1 ? w.moveSpread : 0);
  let s = w.spread + Math.min(1, sp / 5) * w.moveSpread + (player.grounded ? 0 : 0.12) + Math.min(P.shotIdx, 12) * 0.0025;
  return s * (player.crouch ? 0.75 : 1);
}

// מצלמה: גוף ראשון, או צפייה בחבר לקבוצה אחרי מוות
function updateCamera(dt) {
  if (player.alive) {
    player.eye(camera.position);
    camera.rotation.set(player.pitch + P.punchP, player.yaw + P.punchY, 0, "YXZ");
    $("#spec").style.display = "none";
  } else {
    const mates = game.actors.filter(a => a.alive && a.team === player.team && !a.isPlayer);
    const pool = mates.length ? mates : game.actors.filter(a => a.alive);
    if (pool.length) {
      const t = pool[P.specIdx % pool.length];
      const back = new THREE.Vector3(Math.sin(t.yaw), 0, Math.cos(t.yaw)).multiplyScalar(2.6);
      const want = t.pos.clone().add(back).setY(t.pos.y + 2.3);
      camera.position.lerp(want, Math.min(1, dt * 6));
      camera.lookAt(t.pos.x - Math.sin(t.yaw) * 4, t.pos.y + 1.5, t.pos.z - Math.cos(t.yaw) * 4);
      $("#spec").style.display = "block"; $("#spec").textContent = `צופה ב-${t.name} · קליק להחלפה`;
    }
  }
}

// ---------------- HUD ----------------
let hitT = 0, dmgT = 0, centerT = 0, bannerT = 0;
function showHit(head, killed) {
  const h = $("#hit"); h.classList.toggle("hs", head || killed); h.style.opacity = 1; hitT = 0.18;
  audio.hitmark(head);
}
function playerHurt(from) {
  audio.hurt(); dmgT = 0.9;
  const d = from.pos.clone().sub(player.pos); const ang = Math.atan2(-d.x, -d.z) - player.yaw;
  $("#dmgdir").style.transform = `rotate(${-ang}rad)`; $("#dmgdir").style.opacity = 1;
}
function flashCenter(t, ms) { $("#center").textContent = t; $("#center").style.opacity = 1; centerT = ms / 1000; }
function banner(t, sub, ms, color) {
  const b = $("#banner"); b.innerHTML = `${t}<small>${sub}</small>`; b.style.color = color || "#fff"; b.style.opacity = 1; bannerT = ms / 1000;
}
function addFeed(k, v, w, head) {
  const d = document.createElement("div");
  if (k.isPlayer || v.isPlayer) d.className = "me";
  const nm = a => `<span style="color:${TEAM[a.team].css}">${a.isPlayer ? "אתה" : a.name}</span>`;
  d.innerHTML = `${nm(k)}<span class="w">${w.name}${head ? " ◎" : ""}</span>${nm(v)}`;
  const f = $("#feed"); f.prepend(d);
  while (f.children.length > 6) f.lastChild.remove();
  setTimeout(() => d.remove(), 7000);
}
function boardHTML() {
  const rows = t => game.actors.filter(a => a.team === t).sort((a, b) => b.kills - a.kills).map(a =>
    `<tr class="${t === "raiders" ? "tr" : "tb"} ${a.isPlayer ? "me" : ""} ${a.alive ? "" : "dead"}"><td>${a.isPlayer ? "אתה" : a.name}</td><td>${a.kills}</td><td>${a.deaths}</td><td>${a.kills ? Math.round(a.hs / a.kills * 100) : 0}%</td><td>${a.dmgDone}</td><td>$${a.money}</td></tr>`).join("");
  return `<table><thead><tr><th>שחקן</th><th>חיסולים</th><th>מוות</th><th>ראש</th><th>נזק</th><th>כסף</th></tr></thead>
    <tbody>${rows("raiders")}${rows("wardens")}</tbody></table>`;
}
const mm = $("#minimap"), mctx = mm.getContext("2d"), mmBase = document.createElement("canvas");
function mmXY(x, z) { const L = game.world.layout; return [(x + L.width / 2) / L.width * mm.width, (z + L.depth / 2) / L.depth * mm.height]; }
function drawMinimapBase() {
  mmBase.width = mm.width; mmBase.height = mm.height;
  const g = mmBase.getContext("2d"), L = game.world.layout;
  g.fillStyle = "#2a2d30"; g.fillRect(0, 0, mm.width, mm.height);
  for (const it of L.items) {
    if (it.type === "roof") continue;
    const [x, y] = mmXY(it.x - it.w / 2, it.z - it.d / 2);
    g.fillStyle = it.type === "warehouse" ? "#6a6f78" : it.type === "container" ? "#8a5a40" : it.type === "wall" ? "#111" : "#77706a";
    g.fillRect(x, y, it.w / L.width * mm.width, it.d / L.depth * mm.height);
  }
}
function drawMinimap() {
  mctx.drawImage(mmBase, 0, 0);
  const now = performance.now();
  for (const a of game.actors) {
    if (!a.alive || a.isPlayer) continue;
    const ally = a.team === player.team;
    const seen = ally || (now - (a.lastFired || -1e9) < 1500) || game.bots.some(b => b.alive && b.team === player.team && b.target === a);
    if (!seen) continue;
    const [x, y] = mmXY(a.pos.x, a.pos.z);
    mctx.fillStyle = TEAM[a.team].css; mctx.beginPath(); mctx.arc(x, y, 3.2, 0, 7); mctx.fill();
  }
  if (player.alive) {
    const [x, y] = mmXY(player.pos.x, player.pos.z);
    mctx.save(); mctx.translate(x, y); mctx.rotate(-player.yaw);
    mctx.fillStyle = "#fff"; mctx.beginPath(); mctx.moveTo(0, -6); mctx.lineTo(4, 4); mctx.lineTo(-4, 4); mctx.fill(); mctx.restore();
  }
}
let hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHUD(dt) {
  const w = WEAPONS[player.current], a = player.ammo[player.current];
  setText("#hp", Math.max(0, Math.ceil(player.hp))); setText("#armor", Math.ceil(player.armor));
  setText("#money", "$" + player.money); setText("#wname", w.name);
  setText("#mag", a.mag); setText("#res", a.reserve);
  $("#mag").classList.toggle("low", a.mag <= Math.ceil(w.mag * 0.2));
  const t = Math.max(0, Math.ceil(game.timer));
  setText("#timer", game.phase === "freeze" ? "0:" + String(t).padStart(2, "0") : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`);
  $("#timer").classList.toggle("low", game.phase === "live" && t <= 15);
  setText("#scoreR", game.score.raiders); setText("#scoreB", game.score.wardens);
  const dots = tm => game.actors.filter(x => x.team === tm).map(x => `<i class="${x.alive ? "" : "d"}"></i>`).join("");
  const dr = dots("raiders"), db = dots("wardens");
  if (hudCache.dr !== dr) { hudCache.dr = dr; $("#aliveR").innerHTML = dr; }
  if (hudCache.db !== db) { hudCache.db = db; $("#aliveB").innerHTML = db; }
  // כוונת דינמית
  const gap = 4 + Math.min(40, (P.spreadNow || 0) * innerHeight * 0.9);
  const cr = $("#cross"); cr.style.display = player.alive && !P.scope ? "block" : "none";
  cr.children[0].style.top = `${-gap - 9}px`; cr.children[1].style.top = `${gap}px`;
  cr.children[2].style.left = `${-gap - 9}px`; cr.children[3].style.left = `${gap}px`;
  $("#scope").style.opacity = P.scope ? 1 : 0;
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $("#hit").style.opacity = 0; }
  if (dmgT > 0) { dmgT -= dt; $("#dmgdir").style.opacity = Math.max(0, dmgT); }
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $("#center").style.opacity = 0; }
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $("#banner").style.opacity = 0; }
  $("#vign").style.opacity = player.alive ? Math.max(0, (40 - player.hp) / 40) * 0.9 : 0;
  drawMinimap();
}

// ---------------- לולאה ----------------
let last = performance.now(), menuT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (game.phase === "menu" || game.phase === "over" || game.phase === "lobby") {
    // מצלמה מסתובבת מעל הנמל ברקע התפריט
    menuT += dt * 0.05;
    camera.position.set(Math.sin(menuT) * 58, 26, Math.cos(menuT) * 46);
    camera.lookAt(0, 2, 0);
    renderer.clear(); renderer.render(scene, camera);
    return;
  }
  if (!game.paused || online()) simulate(dt);
  updateCamera(dt);
  renderer.clear();
  renderer.render(scene, camera);
  if (player.alive && !P.scope) { renderer.clearDepth(); renderer.render(game.vm.scene, game.vm.camera); }
  updateHUD(dt);
}

let netAcc = 0;
function simulate(dt) {
  if (game.mode === "client") game.timer -= dt;
  else updateRound(dt);
  if (player.alive) updatePlayer(dt);
  for (const a of game.actors) if (!a.isPlayer) a.update(dt);
  game.fx.update(dt);
  if (buyOpen && !canBuyNow()) closeBuy();
  if (online()) {
    // דופק: מי שלא נשמע 6 שניות נחשב כמי שעזב
    const now = performance.now();
    if (game.mode === "host") {
      for (const a of game.actors) if (a.peer && now - (lastHeard[a.peer] ?? now) > 6000) { hostLeave(a.peer); game.net.conns.get(a.peer)?.close(); }
    } else if (now - (lastHeard.host ?? now) > 6000) { netError("החיבור למארח נותק."); return; }
    netAcc += dt;
    if (netAcc >= 0.05) {
      netAcc = 0;
      if (game.mode === "host") sendState();
      else game.net.send({ t: "me", s: [...v3([player.pos.x, player.pos.y, player.pos.z, player.yaw, player.pitch]), player.crouch ? 1 : 0, player.current] });
    }
  }
}

// ---------------- רשת ----------------
function sendState() {
  const a = game.actors.map(x => [x.netId, ...v3([x.pos.x, x.pos.y, x.pos.z, x.yaw, x.pitch]), x.crouch ? 1 : 0, x.current,
    x.alive ? 1 : 0, Math.max(0, Math.round(x.hp)), Math.round(x.armor), x.money, x.kills, x.deaths, x.hs, x.dmgDone]);
  game.net.broadcast({ t: "st", tm: Math.round(game.timer * 10) / 10, ph: game.phase, a });
}
let lobby = { players: [], code: "", fill: true, myId: null };
const actorByPeer = peer => game.actors.find(a => a.peer === peer);

const lastHeard = {};          // מתי שמענו לאחרונה מכל שחקן (או מהמארח)
function hostMessage(peer, m) {
  lastHeard[peer] = performance.now();
  const a = actorByPeer(peer);
  switch (m.t) {
    case "hello": {
      if (game.phase !== "lobby") { game.net.sendTo(peer, { t: "busy" }); return; }
      const nR = lobby.players.filter(p => p.team === "raiders").length, nW = lobby.players.length - nR;
      const id = "p" + (lobby.next = (lobby.next || 0) + 1);
      lobby.players.push({ id, peer, name: String(m.name || "שחקן").slice(0, 16), team: nR > nW ? "wardens" : "raiders" });
      game.net.sendTo(peer, { t: "welcome", you: id });
      pushLobby(); break;
    }
    case "team": { const p = lobby.players.find(x => x.peer === peer); if (p && game.phase === "lobby") { p.team = p.team === "raiders" ? "wardens" : "raiders"; pushLobby(); } break; }
    case "me": if (a && a.alive) a.setNet(m.s); break;
    case "buy": hostBuy(a, m.i); break;
    case "f": {
      if (!a || !a.alive || game.phase === "freeze") return;
      const w = WEAPONS[m.w]; if (!w) return;
      const o = new THREE.Vector3(...m.o), d = new THREE.Vector3(...m.d).normalize(), e = new THREE.Vector3(...m.e);
      a.current = m.w;
      shotFx(a, w, e, m.n, !!m.v, o, d);
      game.net.broadcast({ t: "fx", s: a.netId, e: m.e, n: m.n, b: m.v ? 1 : 0, w: m.w, o: m.o, d: m.d }, peer);
      for (const b of game.bots) if (b.alive) b.hearShot(o, a);
      const v = game.byId[m.v];
      if (v && v.alive && v.team !== a.team) {
        // בדיקת סבירות: הקרן עוברת קרוב לקורבן (סובלנות לעיכוב ברשת)
        const t = v.pos.clone().setY(v.pos.y + 1).sub(o).dot(d);
        const near = o.clone().addScaledVector(d, Math.max(0, t)).distanceTo(v.pos.clone().setY(v.pos.y + 1));
        if (near < 2.2) applyHit(a, v, w, o.distanceTo(e), !!m.hd, !!m.lg);
      }
      break;
    }
  }
}
function clientMessage(m) {
  lastHeard.host = performance.now();
  switch (m.t) {
    case "welcome": lobby.myId = m.you; break;
    case "busy": netError("המשחק בחדר כבר התחיל. חכו לסיום ונסו שוב."); break;
    case "full": netError("החדר מלא (עד 10 שחקנים)."); break;
    case "lobby": lobby = { ...lobby, ...m }; renderLobby(); break;
    case "start":
      lastHeard.host = performance.now();
      buildRoster(m.roster, lobby.myId);
      for (const a of game.actors) { a.money = 800; a.kills = a.deaths = a.hs = a.dmgDone = 0; a.armor = 0; a.resetWeapons(); }
      enterGame(); break;
    case "round": {
      game.round = m.n; game.phase = "freeze"; game.timer = FREEZE; game.score = m.score;
      game.fx.clearDecals();
      for (const id in m.sp) {
        const a = game.byId[id], s = m.sp[id]; if (!a) continue;
        if (a.isPlayer) {
          if (!m.keep[id]) a.resetWeapons(); else a.refill();
          a.current = a.primary || "pistol";
          a.pos.set(s[0], 0, s[1]); a.vel.set(0, 0, 0); a.yaw = s[2]; a.pitch = 0; a.alive = true; a.hp = 100; a.crouch = false;
        } else a.spawnAt(s[0], s[1], s[2]);
      }
      P.reloadT = 0; P.scope = 0; P.shotIdx = 0; P.punchP = P.punchY = 0;
      game.vm.setHidden(false); game.vm.setWeapon(player.current);
      camera.fov = settings.fov; camera.updateProjectionMatrix();
      banner(`סיבוב ${game.round}`, "B לקנייה · מתחילים בעוד רגע", FREEZE * 1000 - 600);
      break;
    }
    case "phase":
      game.phase = m.phase; game.timer = m.timer;
      if (m.phase === "live") liveFx();
      if (m.phase === "end") { game.score = m.score; roundEndFx(m.winner, m.why); }
      break;
    case "st":
      game.timer = m.tm;
      for (const r of m.a) {
        const a = game.byId[r[0]]; if (!a) continue;
        const [, x, y, z, yaw, pitch, c, cur, alive, hp, armor, money, k, d, hs, dmg] = r;
        a.hp = hp; a.armor = armor; a.money = money; a.kills = k; a.deaths = d; a.hs = hs; a.dmgDone = dmg;
        if (a.isPlayer) { if (!alive && a.alive) { a.alive = false; onKilled(null, a, WEAPONS.pistol, false); } continue; }
        if (alive && !a.alive) a.spawnAt(x, z, yaw);
        a.alive = !!alive;
        if (alive) a.setNet([x, y, z, yaw, pitch, c, cur]);
      }
      break;
    case "fx": {
      const a = game.byId[m.s]; if (!a || a.isPlayer) return;
      const w = WEAPONS[m.w]; a.current = m.w;
      shotFx(a, w, new THREE.Vector3(...m.e), m.n, !!m.b, m.o && new THREE.Vector3(...m.o), m.d && new THREE.Vector3(...m.d));
      break;
    }
    case "hit": showHit(m.hd, m.k); break;
    case "hurt": { const s = game.byId[m.s]; if (s) playerHurt(s); break; }
    case "kill": {
      const k = game.byId[m.k], v = game.byId[m.v]; if (!v) return;
      v.alive = false; v.hp = 0; if (v.die) v.die();
      onKilled(k, v, WEAPONS[m.w], m.hd);
      break;
    }
    case "bought": applyBuy(m.i); break;
    case "left": {
      const a = game.byId[m.id];
      if (a) { a.alive = false; a.dispose?.(); game.actors = game.actors.filter(x => x !== a); delete game.byId[m.id]; flashCenter(`${a.name} עזב את המשחק`, 2500); }
      break;
    }
    case "over": game.score = m.score; matchOver(); break;
    case "backToLobby": backToLobby(); break;
  }
}
function pushLobby() {
  game.net.broadcast({ t: "lobby", players: lobby.players.map(({ id, name, team }) => ({ id, name, team })), code: lobby.code, fill: lobby.fill });
  renderLobby();
}
function hostLeave(peer) {
  if (game.phase === "lobby") { lobby.players = lobby.players.filter(p => p.peer !== peer); pushLobby(); return; }
  const a = actorByPeer(peer); if (!a) return;
  a.alive = false; a.dispose?.();
  game.actors = game.actors.filter(x => x !== a); delete game.byId[a.netId];
  lobby.players = lobby.players.filter(p => p.peer !== peer);
  game.net.broadcast({ t: "left", id: a.netId });
  flashCenter(`${a.name} עזב את המשחק`, 2500);
}
function netError(text) {
  if (game.phase !== "lobby" && game.phase !== "menu") {
    // באמצע משחק: סוגרים את החיבור וחוזרים למסך האונליין עם הסבר
    leaveOnline(); openOnline();
  } else if (game.phase === "lobby" && game.net) {
    game.net.close(); game.net = null; game.mode = "solo"; game.phase = "menu";
    $("#onlineStart").classList.remove("hidden"); $("#lobbyBox").classList.add("hidden");
  }
  $("#lobbyErr").textContent = text; $("#lobbyErr").hidden = false;
}
function openOnline(code) {
  $("#menu").classList.add("hidden"); $("#online").classList.remove("hidden");
  $("#lobbyErr").hidden = true; $("#joinCode").value = code || "";
  $("#onlineStart").classList.remove("hidden"); $("#lobbyBox").classList.add("hidden");
}
function createRoom() {
  audio.init();
  game.mode = "host"; game.phase = "lobby";
  lobby = { players: [{ id: "p0", peer: null, name: settings.name || "מארח", team: "raiders" }], code: "", fill: settings.fill, myId: "p0", next: 0 };
  $("#lobbyStatus").textContent = "יוצר חדר…";
  showLobbyBox();
  game.net = new Net({
    onOpen: code => { lobby.code = code; renderLobby(); },
    onJoin: () => {}, onLeave: hostLeave, onError: netError,
    onMessage: hostMessage,
  });
  game.net.create();
}
function joinRoom(code) {
  code = cleanCode(code);
  if (code.length !== 5) { $("#lobbyErr").textContent = "קוד חדר הוא 5 תווים"; $("#lobbyErr").hidden = false; return; }
  audio.init();
  game.mode = "client"; game.phase = "lobby";
  lobby = { players: [], code, fill: true, myId: null };
  $("#lobbyStatus").textContent = "מתחבר לחדר " + code + "…";
  showLobbyBox();
  game.net = new Net({
    onOpen: () => { game.net.send({ t: "hello", name: settings.name || "שחקן" }); $("#lobbyStatus").textContent = "מחובר!"; },
    onLeave: () => netError("המארח עזב — החדר נסגר."), onError: netError,
    onMessage: (_, m) => clientMessage(m),
  });
  game.net.join(code);
}
function showLobbyBox() {
  $("#lobbyErr").hidden = true;
  $("#onlineStart").classList.add("hidden"); $("#lobbyBox").classList.remove("hidden");
  renderLobby();
}
function inviteLink() { return location.origin + location.pathname + "?room=" + lobby.code; }
function renderLobby() {
  const host = game.mode === "host";
  $("#roomCode").textContent = lobby.code || "…";
  $("#roomLink").textContent = lobby.code ? inviteLink() : "";
  const col = t => lobby.players.filter(p => p.team === t).map(p =>
    `<li>${escapeHTML(p.name)}${p.id === lobby.myId ? " <em>(אתה)</em>" : ""}${p.id === "p0" ? " <em>★ מארח</em>" : ""}</li>`).join("") || "<li class=e>—</li>";
  $("#lobbyR").innerHTML = col("raiders"); $("#lobbyW").innerHTML = col("wardens");
  $("#fill").checked = !!lobby.fill; $("#fill").disabled = !host;
  $("#startOnline").classList.toggle("hidden", !host);
  $("#waitHost").classList.toggle("hidden", host);
  if (lobby.code) $("#lobbyStatus").textContent = host ? `${lobby.players.length} שחקנים בחדר. שלחו לחברים את הקוד או את הקישור.` : "מחכים שהמארח יתחיל…";
}
function escapeHTML(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function hostStart() {
  const roster = lobby.players.map(p => ({ id: p.id, name: p.name, team: p.team, peer: p.peer }));
  if (lobby.fill) {
    let bi = 0;
    for (const t of ["raiders", "wardens"]) {
      const names = NAMES[t].concat(NAMES[t === "raiders" ? "wardens" : "raiders"]);
      let n = roster.filter(r => r.team === t).length;
      for (let k = 0; n < 5; k++, n++) roster.push({ id: "b" + bi++, name: names[k % names.length], team: t, bot: true });
    }
  }
  if (!roster.some(r => r.team === "raiders") || !roster.some(r => r.team === "wardens")) {
    $("#lobbyErr").textContent = "צריך לפחות שחקן אחד בכל קבוצה (או להפעיל מילוי בבוטים)."; $("#lobbyErr").hidden = false; return;
  }
  game.net.broadcast({ t: "start", roster: roster.map(({ peer, ...r }) => r) });
  for (const p of lobby.players) if (p.peer) lastHeard[p.peer] = performance.now();
  buildRoster(roster, "p0");
  enterGame();
  startMatch();
}
function enterGame() {
  $("#online").classList.add("hidden"); $("#menu").classList.add("hidden"); $("#over").classList.add("hidden");
  $("#hud").classList.remove("hidden"); $("#feed").innerHTML = "";
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  if (game.mode === "client") { game.phase = "freeze"; game.timer = FREEZE; flashCenter("לחצו על המסך כדי לשחק", 5000); }
  game.paused = false; lock();
}
function backToLobby() {
  game.phase = "lobby";
  for (const a of game.actors) { a.alive = false; if (a.view) a.view.root.visible = false; }
  ["#over", "#hud", "#pause", "#board"].forEach(s => $(s).classList.add("hidden"));
  $("#online").classList.remove("hidden"); showLobbyBox();
  document.exitPointerLock?.();
}
function leaveOnline() {
  game.net?.close(); game.net = null; game.mode = "solo";
  toMenu();
}

// ---------------- תפריטים ----------------
function menuUI() {
  if (matchMedia("(pointer: coarse)").matches) $("#mobileNote").hidden = false;
  const diff = $("#diff");
  const setDiff = v => { settings.difficulty = v; saveSettings(); diff.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v)); };
  diff.querySelectorAll("button").forEach(b => b.onclick = () => setDiff(b.dataset.v));
  setDiff(settings.difficulty);
  const bind = (id, key, fmt, apply) => {
    const el = $(id), out = $(id + "v");
    el.value = settings[key]; out.textContent = fmt(settings[key]);
    el.oninput = () => { settings[key] = +el.value; out.textContent = fmt(+el.value); apply?.(+el.value); saveSettings(); };
  };
  bind("#sens", "sens", v => v.toFixed(2));
  bind("#fov", "fov", v => v + "°", v => { camera.fov = v; camera.updateProjectionMatrix(); });
  bind("#vol", "vol", v => Math.round(v * 100) + "%", v => audio.setVolume(v));
  const nm = $("#pname"); nm.value = settings.name || "";
  nm.oninput = () => { settings.name = nm.value.trim().slice(0, 16); saveSettings(); };
  $("#onlineBtn").onclick = () => openOnline();
  $("#create").onclick = createRoom;
  $("#join").onclick = () => joinRoom($("#joinCode").value);
  $("#joinCode").addEventListener("keydown", e => { if (e.key === "Enter") joinRoom($("#joinCode").value); });
  $("#onlineBack").onclick = leaveOnline;
  $("#leaveLobby").onclick = leaveOnline;
  $("#switchTeam").onclick = () => {
    if (game.mode === "client") game.net.send({ t: "team" });
    else { const me = lobby.players[0]; me.team = me.team === "raiders" ? "wardens" : "raiders"; pushLobby(); }
  };
  $("#fill").onchange = () => { lobby.fill = $("#fill").checked; settings.fill = lobby.fill; saveSettings(); pushLobby(); };
  $("#startOnline").onclick = hostStart;
  $("#copyLink").onclick = async () => {
    try { await navigator.clipboard.writeText(inviteLink()); $("#copyLink").textContent = "הועתק ✓"; }
    catch { $("#copyLink").textContent = "העתיקו מהשורה למטה"; }
    setTimeout(() => $("#copyLink").textContent = "העתקת קישור", 2000);
  };
  const room = new URLSearchParams(location.search).get("room");
  if (room) { openOnline(cleanCode(room)); }
  $("#play").onclick = () => {
    $("#menu").classList.add("hidden"); $("#hud").classList.remove("hidden");
    game.phase = "starting"; camera.fov = settings.fov; camera.updateProjectionMatrix();
    startMatch(); lock();
  };
  $("#resume").onclick = lock;
  $("#quit").onclick = () => online() ? leaveOnline() : toMenu();
  $("#again").onclick = () => {
    if (game.mode === "client") { backToLobby(); return; }
    if (game.mode === "host") { game.net.broadcast({ t: "backToLobby" }); backToLobby(); return; }
    $("#over").classList.add("hidden"); $("#hud").classList.remove("hidden"); startMatch(); lock();
  };
  $("#toMenu").onclick = () => online() ? leaveOnline() : toMenu();
  canvas.addEventListener("click", () => { if (!["menu", "over", "lobby"].includes(game.phase) && document.pointerLockElement !== canvas) lock(); });
}
function toMenu() {
  game.phase = "menu"; game.paused = true;
  for (const a of game.actors) { a.alive = false; if (a.view) a.view.root.visible = false; }
  player.alive = false; closeBuy();
  ["#pause", "#over", "#hud", "#board", "#online"].forEach(s => $(s).classList.add("hidden"));
  $("#menu").classList.remove("hidden");
}

// גישה לבדיקות אוטומטיות
window.__gitel = { game, player, P, input, camera, startMatch, lock, simulate, updateCamera, createRoom, joinRoom, hostStart, lobby: () => lobby };
