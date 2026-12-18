import * as THREE from "three";

// נתוני הנשקים (מקוריים למשחק הזה)
export const WEAPONS = {
  pistol: { id: "pistol", name: "VIPER-9", model: "Pistol", sound: "pistol", price: 200, dmg: 30, rpm: 380, auto: false, mag: 13, reserve: 52, reload: 2.0,
            spread: 0.010, moveSpread: 0.035, recoil: 0.022, hs: 3.6, pen: 0.5, falloff: 0.86, speed: 6.0, reward: 300,
            vm: [0.14, -0.155, -0.42] },
  smg:    { id: "smg", name: "HORNET", model: "SMG", sound: "smg", price: 1250, dmg: 24, rpm: 820, auto: true, mag: 30, reserve: 120, reload: 2.2,
            spread: 0.014, moveSpread: 0.022, recoil: 0.011, hs: 3.2, pen: 0.6, falloff: 0.84, speed: 5.9, reward: 600,
            vm: [0.16, -0.2, -0.56] },
  rifle:  { id: "rifle", name: "GR-7", model: "Rifle", sound: "rifle", price: 2700, dmg: 34, rpm: 620, auto: true, mag: 30, reserve: 90, reload: 2.5,
            spread: 0.004, moveSpread: 0.075, recoil: 0.019, hs: 4.0, pen: 0.78, falloff: 0.97, speed: 5.25, reward: 300,
            vm: [0.18, -0.215, -0.64] },
  sniper: { id: "sniper", name: "LONGSHOT", model: "Sniper", sound: "sniper", price: 4750, dmg: 112, rpm: 42, auto: false, mag: 5, reserve: 20, reload: 3.4,
            spread: 0.065, scopedSpread: 0.0008, moveSpread: 0.13, recoil: 0.075, hs: 2.6, pen: 0.97, falloff: 0.995, speed: 4.7, reward: 100, scope: true,
            vm: [0.18, -0.215, -0.66] },
};
export const ARMOR_PRICE = 650;

// חישוב נזק לפי מרחק, ראש/גוף ושריון
export function damage(w, dist, head, target) {
  let d = w.dmg * Math.pow(w.falloff, dist / 10) * (head ? w.hs : 1);
  if (!head && target.legHit) d *= 0.75;
  if (target.armor > 0) {
    const toHp = d * w.pen;
    target.armor = Math.max(0, target.armor - (d - toHp) * 0.5);
    d = toHp;
  }
  return Math.round(d);
}

// טקסטורת הבזק לוע מצוירת
function flashTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,230,1)"); grd.addColorStop(0.25, "rgba(255,200,90,0.9)"); grd.addColorStop(1, "rgba(255,120,20,0)");
  g.fillStyle = grd;
  g.translate(64, 64);
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-7, 0); g.lineTo(0, -62); g.lineTo(7, 0); g.fill(); }
  g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const FLASH_TEX = flashTexture();
export function makeFlash(size = 0.3) {
  const m = new THREE.SpriteMaterial({ map: FLASH_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.visible = false; return s;
}

// ---------- נשק בגוף ראשון ----------
export class Viewmodel {
  constructor(gltf) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    this.scene.add(new THREE.HemisphereLight(0xe8eeff, 0x554433, 0.7));
    const key = new THREE.DirectionalLight(0xffe0b0, 1.5); key.position.set(-1, 2, 1); this.scene.add(key);
    this.models = {};
    for (const w of Object.values(WEAPONS)) {
      const src = gltf.scene.getObjectByName(w.model);
      const m = src.clone(true);
      m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 1; } });
      const flash = makeFlash(w.id === "sniper" ? 0.35 : 0.22);
      const muz = m.getObjectByName(w.model + "_muzzle");
      (muz || m).add(flash);
      m.userData.flash = flash;
      m.visible = false;
      this.scene.add(m);
      this.models[w.id] = m;
    }
    this.cur = null;
    this.t = 0; this.kick = 0; this.kickRot = 0; this.swayX = 0; this.swayY = 0; this.equip = 0;
    this.reloadT = 0; this.reloadDur = 1; this.flashT = 0; this.hidden = false;
  }
  setWeapon(id) {
    for (const k in this.models) this.models[k].visible = false;
    this.cur = id; this.equip = 1;
    this.models[id].visible = !this.hidden;
  }
  setHidden(h) { this.hidden = h; if (this.cur) this.models[this.cur].visible = !h; }
  fire() { this.kick = 1; this.kickRot = 1; this.flashT = 0.05; const f = this.models[this.cur].userData.flash; f.visible = true; f.material.rotation = Math.random() * 6; }
  startReload(d) { this.reloadT = d; this.reloadDur = d; }
  update(dt, move, look, aspect) {
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
    if (!this.cur) return;
    const w = WEAPONS[this.cur], m = this.models[this.cur];
    this.t += dt * (move.speed > 0.5 && move.grounded ? 9 : 2);
    const bobA = Math.min(1, move.speed / 5) * (move.grounded ? 1 : 0.3);
    this.swayX += (-look.dx * 0.0009 - this.swayX) * Math.min(1, dt * 8);
    this.swayY += (look.dy * 0.0009 - this.swayY) * Math.min(1, dt * 8);
    this.kick += (0 - this.kick) * Math.min(1, dt * 14);
    this.kickRot += (0 - this.kickRot) * Math.min(1, dt * 10);
    this.equip = Math.max(0, this.equip - dt * 3.5);
    let rel = 0;
    if (this.reloadT > 0) { this.reloadT -= dt; const p = 1 - this.reloadT / this.reloadDur; rel = Math.sin(Math.min(1, p) * Math.PI); }
    const [x, y, z] = w.vm;
    m.position.set(
      x + Math.sin(this.t) * 0.012 * bobA + this.swayX,
      y - Math.abs(Math.cos(this.t)) * 0.012 * bobA + this.swayY - rel * 0.08 - this.equip * 0.25 + (move.crouch ? 0.01 : 0),
      z + this.kick * (w.id === "sniper" ? 0.09 : 0.035)
    );
    m.rotation.set(this.kickRot * w.recoil * 2.2 - rel * 0.7 + this.equip * 0.6, this.swayX * 1.5, rel * 0.35 + Math.sin(this.t * 0.5) * 0.01 * bobA);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) m.userData.flash.visible = false; }
  }
}

// ---------- אפקטים בעולם: נותבים, ניצוצות, סימני פגיעה, הבזקים ----------
export class Effects {
  constructor(scene) {
    this.scene = scene;
    // נותבים
    this.tracers = [];
    const tg = new THREE.BoxGeometry(0.015, 0.015, 1); tg.translate(0, 0, 0.5);
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; scene.add(m); this.tracers.push({ m, t: 0 });
    }
    // סימני פגיעה
    this.decals = [];
    const dg = new THREE.CircleGeometry(0.06, 8);
    const dm = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(dg, dm); m.visible = false; scene.add(m); this.decals.push(m); }
    this.di = 0;
    // חלקיקים
    this.N = 600;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 3); this.col = new Float32Array(this.N * 3);
    this.vel = new Float32Array(this.N * 3); this.life = new Float32Array(this.N);
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.06, vertexColors: true, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false; scene.add(this.points);
    this.pi = 0;
    for (let i = 0; i < this.N; i++) this.pos[i * 3 + 1] = -100;
    // הבזקי לוע בעולם
    this.flashes = [];
    for (let i = 0; i < 12; i++) { const f = makeFlash(0.45); scene.add(f); this.flashes.push({ f, t: 0 }); }
    this.fi = 0;
    this.light = new THREE.PointLight(0xffb060, 0, 9, 2); scene.add(this.light); this.lightT = 0;
  }
  tracer(from, to) {
    const tr = this.tracers.find(t => t.t <= 0) || this.tracers[0];
    const d = to.clone().sub(from), L = d.length();
    if (L < 1.5) return;
    tr.m.position.copy(from).addScaledVector(d, 0.08);
    tr.m.lookAt(to); tr.m.scale.set(1, 1, Math.min(L * 0.9, 18));
    tr.m.visible = true; tr.t = 0.07; tr.m.material.opacity = 0.9;
  }
  burst(p, n, color, speed, up = 1) {
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.N;
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.vel.set([(Math.random() - 0.5) * speed, Math.random() * speed * up, (Math.random() - 0.5) * speed], i * 3);
      const c = color.clone().multiplyScalar(0.7 + Math.random() * 0.5);
      this.col.set([c.r, c.g, c.b], i * 3);
      this.life[i] = 0.3 + Math.random() * 0.4;
    }
  }
  impact(p, n) {
    const m = this.decals[this.di = (this.di + 1) % this.decals.length];
    m.position.set(p.x + n[0] * 0.01, p.y + n[1] * 0.01, p.z + n[2] * 0.01);
    m.lookAt(p.x + n[0], p.y + n[1], p.z + n[2]);
    m.visible = true;
    this.burst(p, 6, new THREE.Color(1, 0.8, 0.4), 3);
    this.burst(p, 5, new THREE.Color(0.55, 0.52, 0.48), 1.6);
  }
  blood(p) { this.burst(p, 10, new THREE.Color(0.55, 0.05, 0.04), 2.2, 0.8); }
  muzzle(p) {
    const f = this.flashes[this.fi = (this.fi + 1) % this.flashes.length];
    f.f.position.copy(p); f.f.visible = true; f.t = 0.05; f.f.material.rotation = Math.random() * 6;
    this.light.position.copy(p); this.light.intensity = 6; this.lightT = 0.05;
  }
  update(dt) {
    for (const t of this.tracers) if (t.t > 0) { t.t -= dt; t.m.material.opacity = Math.max(0, t.t / 0.07) * 0.9; if (t.t <= 0) t.m.visible = false; }
    for (const f of this.flashes) if (f.t > 0) { f.t -= dt; if (f.t <= 0) f.f.visible = false; }
    if (this.lightT > 0) { this.lightT -= dt; if (this.lightT <= 0) this.light.intensity = 0; }
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] -= 9 * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.pos[k + 1] < 0.01) { this.pos[k + 1] = 0.01; this.vel[k] *= 0.5; this.vel[k + 2] *= 0.5; this.vel[k + 1] = 0; }
      if (this.life[i] <= 0) this.pos[k + 1] = -100;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
  clearDecals() { for (const d of this.decals) d.visible = false; }
}
