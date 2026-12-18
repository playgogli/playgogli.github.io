import * as THREE from "three";
import { WEAPONS } from "./weapons.js";

export const TEAM = {
  raiders: { name: "פושטים", color: 0xc8322a, css: "#ff5a4a" },
  wardens: { name: "שומרים", color: 0x2f6fd6, css: "#4f9dff" },
};
export const DIFF = {
  easy:   { react: [0.75, 1.15], err: 0.16, tau: 0.9, hs: 0.08, turn: 4.5, fov: 0.95 },
  normal: { react: [0.42, 0.75], err: 0.10, tau: 0.6, hs: 0.18, turn: 6.5, fov: 1.15 },
  hard:   { react: [0.22, 0.42], err: 0.055, tau: 0.35, hs: 0.32, turn: 9.0, fov: 1.3 },
};

const EYE = 1.62, EYE_CROUCH = 1.12;

// שחקן או בוט — כל מה שמשותף
export class Actor {
  constructor(name, team, isPlayer = false) {
    this.name = name; this.team = team; this.isPlayer = isPlayer;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.crouch = false; this.grounded = true;
    this.money = 800; this.kills = 0; this.deaths = 0; this.hs = 0; this.dmgDone = 0;
    this.primary = null; this.ammo = {};
    this.resetWeapons();
    this.alive = false; this.hp = 100; this.armor = 0;
  }
  resetWeapons() {
    this.primary = null; this.ammo = {};
    this.giveWeapon("pistol");
    this.current = "pistol";
  }
  giveWeapon(id) {
    const w = WEAPONS[id];
    this.ammo[id] = { mag: w.mag, reserve: w.reserve };
    if (id !== "pistol") this.primary = id;
    this.current = id;
  }
  refill() { for (const id in this.ammo) { const w = WEAPONS[id]; this.ammo[id] = { mag: w.mag, reserve: w.reserve }; } }
  eye(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + (this.crouch ? EYE_CROUCH : EYE), this.pos.z); }
  headY() { return this.pos.y + (this.crouch ? 1.16 : 1.68); }
  height() { return this.crouch ? 1.2 : 1.8; }
  // בדיקת פגיעה של קרן בשחקן: מחזיר {t, head, leg} או null
  hitTest(o, d, maxT) {
    if (!this.alive) return null;
    const hc = new THREE.Vector3(this.pos.x, this.headY(), this.pos.z);
    const oc = o.clone().sub(hc);
    const b = oc.dot(d), c = oc.lengthSq() - 0.17 * 0.17, disc = b * b - c;
    let best = null;
    if (disc > 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < maxT) best = { t, head: true, leg: false }; }
    const top = this.pos.y + (this.crouch ? 1.0 : 1.5), r = 0.27;
    const mn = [this.pos.x - r, this.pos.y, this.pos.z - r], mx = [this.pos.x + r, top, this.pos.z + r];
    const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
    let t0 = 0, t1 = best ? best.t : maxT, ok = true;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < mn[a] || oo[a] > mx[a]) { ok = false; break; } continue; }
      let ta = (mn[a] - oo[a]) / dd[a], tb = (mx[a] - oo[a]) / dd[a];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 > 0) { const y = o.y + d.y * t0; best = { t: t0, head: false, leg: y < this.pos.y + 0.85 }; }
    return best;
  }
}

// המודל התלת-ממדי של חייל (לבוטים)
export class SoldierView {
  constructor(soldierGltf, weaponsGltf, teamKey) {
    this.root = soldierGltf.scene.getObjectByName("Soldier").clone(true);
    this.root.rotation.order = "YXZ";
    const teamMat = new THREE.MeshStandardMaterial({ color: TEAM[teamKey].color, roughness: 0.6 });
    this.root.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        if (Array.isArray(o.material)) o.material = o.material.map(m => m.name === "Team" ? teamMat : m);
        else if (o.material.name === "Team") o.material = teamMat;
      }
    });
    this.legL = this.root.getObjectByName("LegL"); this.legR = this.root.getObjectByName("LegR");
    this.upper = this.root.getObjectByName("Upper"); this.head = this.root.getObjectByName("Head");
    this.socket = this.root.getObjectByName("GunSocket");
    this.guns = {};
    for (const w of Object.values(WEAPONS)) {
      const g = weaponsGltf.scene.getObjectByName(w.model).clone(true);
      g.getObjectByName(w.model + "_hands").visible = false;
      g.traverse(o => { if (o.isMesh) o.castShadow = true; });
      g.visible = false;
      this.socket.add(g);
      this.guns[w.id] = g;
    }
    this.phase = 0; this.fall = 0;
  }
  setGun(id) { for (const k in this.guns) this.guns[k].visible = k === id; this.gunId = id; }
  muzzleWorld(out) {
    const g = this.guns[this.gunId], m = g && g.getObjectByName(WEAPONS[this.gunId].model + "_muzzle");
    return m ? m.getWorldPosition(out) : out.copy(this.root.position).setY(1.4);
  }
  update(a, dt, speed) {
    this.root.position.copy(a.pos);
    this.root.rotation.y = a.yaw;
    if (!a.alive) {
      this.fall = Math.min(1, this.fall + dt * 3.2);
      const e = 1 - Math.pow(1 - this.fall, 3);
      this.root.rotation.x = e * Math.PI / 2 * 0.98;
      this.root.position.y = a.pos.y + 0.12 * e;
      return;
    }
    this.fall = 0; this.root.rotation.x = 0;
    this.phase += dt * speed * 2.1;
    const sw = Math.sin(this.phase) * Math.min(1, speed / 3) * 0.6;
    this.legL.rotation.x = sw; this.legR.rotation.x = -sw;
    this.upper.rotation.x = a.pitch * 0.8;
    this.upper.position.y = 1.05 + Math.abs(Math.cos(this.phase)) * 0.03 * Math.min(1, speed / 3);
  }
}

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

// בינה מלאכותית של בוט
export class Bot extends Actor {
  constructor(name, team, game) {
    super(name, team, false);
    this.game = game; this.isBot = true;
    this.view = new SoldierView(game.assets.soldier, game.assets.weapons, team);
    game.scene.add(this.view.root);
    this.path = null; this.pi = 0; this.goal = null; this.state = "move";
    this.target = null; this.seenT = 0; this.reactT = 0; this.senseT = Math.random() * 0.2;
    this.fireCd = 0; this.burst = 0; this.burstPause = 0; this.strafe = 0; this.strafeT = 0;
    this.holdT = 0; this.lastSeen = null; this.aimErr = new THREE.Vector3(); this.stuckT = 0; this.lastPos = new THREE.Vector3();
    this.reloadT = 0; this.investigate = null; this.lane = Math.floor(Math.random() * 3);
  }
  get diff() { return DIFF[this.game.settings.difficulty]; }
  spawn(x, z, yaw) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
    this.alive = true; this.hp = 100; this.view.root.visible = true; this.view.fall = 0;
    this.target = null; this.state = "move"; this.path = null; this.goal = null; this.investigate = null;
    this.reloadT = 0; this.holdT = 1 + Math.random() * 2;
    this.current = this.primary || "pistol";
    this.view.setGun(this.current);
  }
  // קנייה פשוטה בתחילת סיבוב
  buy() {
    const m = this.money;
    if (!this.primary) {
      const r = Math.random();
      if (m >= 4750 + 650 && r < 0.18) { this.giveWeapon("sniper"); this.money -= 4750; }
      else if (m >= 2700) { this.giveWeapon("rifle"); this.money -= 2700; }
      else if (m >= 1250 && r < 0.75) { this.giveWeapon("smg"); this.money -= 1250; }
    }
    if (this.armor < 50 && this.money >= 650) { this.armor = 100; this.money -= 650; }
    this.refill();
  }
  enemies() { return this.game.actors.filter(a => a.alive && a.team !== this.team); }

  pickGoal() {
    const g = this.game, L = g.world.layout;
    const side = this.team === "raiders" ? 1 : -1;               // לאיזה כיוון ב-x מתקדמים
    const lanes = [-24, 0, 24];
    const progress = Math.random();
    let x, z;
    if (Math.random() < 0.65) {
      x = side * (-30 + progress * 70) + (Math.random() - 0.5) * 6;
      z = lanes[this.lane] + (Math.random() - 0.5) * 8;
    } else {
      const p = L.points[Math.floor(Math.random() * L.points.length)];
      x = p[0]; z = p[1];
    }
    this.goal = g.world.nearestFree(x, z);
    this.path = g.world.path(this.pos, this.goal); this.pi = 1;
    if (Math.random() < 0.3) this.lane = Math.floor(Math.random() * 3);
  }
  hearShot(p, shooter) {
    if (shooter.team === this.team || this.target || !this.alive) return;
    if (this.pos.distanceTo(p) < 45) {
      this.investigate = p.clone();
      this.path = this.game.world.path(this.pos, p); this.pi = 1;
      this.holdT = 0;
    }
  }
  onHurt(attacker) {
    if (!this.target && attacker) {
      // מסתובב לכיוון היורה
      this.yaw = Math.atan2(-(attacker.pos.x - this.pos.x), -(attacker.pos.z - this.pos.z));
      this.senseT = 0;
      this.investigate = attacker.pos.clone();
    }
  }

  sense() {
    const g = this.game, d = this.diff, eye = this.eye(tmp);
    let best = null, bd = Infinity;
    for (const e of this.enemies()) {
      const dist = e.pos.distanceTo(this.pos);
      if (dist > 75) continue;
      const ang = Math.atan2(-(e.pos.x - this.pos.x), -(e.pos.z - this.pos.z));
      let da = Math.abs(((ang - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (da > d.fov && dist > 5 && e !== this.target) continue;
      const pts = [new THREE.Vector3(e.pos.x, e.headY(), e.pos.z), new THREE.Vector3(e.pos.x, e.pos.y + 1.1, e.pos.z)];
      if (pts.some(p => g.world.los(eye, p)) && dist < bd) { best = e; bd = dist; }
    }
    if (best && best !== this.target) {
      const fresh = !this.target;
      this.target = best;
      if (fresh) {
        this.reactT = d.react[0] + Math.random() * (d.react[1] - d.react[0]);
        this.seenT = 0;
        this.aimErr.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(d.err * (0.6 + Math.random() * 0.8));
      }
    }
    if (best) { this.lastSeen = best.pos.clone(); this.lostT = 0; }
    else if (this.target) {
      this.lostT = (this.lostT || 0) + 0.12;
      if (this.lostT > 1.2 || !this.target.alive) {
        if (this.lastSeen && this.target.alive) { this.investigate = this.lastSeen; this.path = g.world.path(this.pos, this.lastSeen); this.pi = 1; }
        this.target = null;
      }
    }
  }

  update(dt) {
    if (!this.alive) { this.view.update(this, dt, 0); return; }
    const g = this.game, d = this.diff, w = WEAPONS[this.current];
    this.senseT -= dt;
    if (this.senseT <= 0) { this.senseT = 0.12; this.sense(); }
    if (this.target && !this.target.alive) this.target = null;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { const a = this.ammo[this.current], n = Math.min(w.mag - a.mag, a.reserve); a.mag += n; a.reserve -= n; }
    }

    let wantX = 0, wantZ = 0, speed = w.speed * 0.92;
    if (this.target && g.phase === "live") {
      // ---- קרב ----
      this.seenT += dt;
      const t = this.target;
      const aimY = Math.random() < d.hs ? t.headY() : t.pos.y + (t.crouch ? 0.85 : 1.2);
      const aim = tmp2.set(t.pos.x, aimY, t.pos.z);
      const errScale = Math.exp(-this.seenT / d.tau) + 0.12;
      aim.addScaledVector(this.aimErr, errScale * this.pos.distanceTo(t.pos) * 0.6);
      const eye = this.eye(tmp);
      const dx = aim.x - eye.x, dy = aim.y - eye.y, dz = aim.z - eye.z;
      const yawT = Math.atan2(-dx, -dz), pitchT = Math.atan2(dy, Math.hypot(dx, dz));
      let dyaw = ((yawT - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.yaw += dyaw * Math.min(1, dt * d.turn);
      this.pitch += (pitchT - this.pitch) * Math.min(1, dt * d.turn);
      // תזוזה הצידה בזמן קרב
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = 0.35 + Math.random() * 0.7; this.strafe = Math.random() < 0.3 ? 0 : (Math.random() < 0.5 ? -1 : 1); }
      if (w.id !== "sniper" && !(this.burst > 0 && w.id === "rifle")) {
        wantX = Math.cos(this.yaw) * this.strafe; wantZ = -Math.sin(this.yaw) * this.strafe;
      }
      speed *= 0.8;
      // ירי
      this.fireCd -= dt; this.burstPause -= dt;
      const aligned = Math.abs(dyaw) < 0.12;
      if (this.seenT > this.reactT && aligned && this.fireCd <= 0 && this.burstPause <= 0 && this.reloadT <= 0) {
        const a = this.ammo[this.current];
        if (a.mag <= 0) { this.startReload(); }
        else {
          const dist = this.pos.distanceTo(t.pos);
          a.mag--;
          this.fireCd = 60 / w.rpm * (w.auto ? 1 : 1.6 + Math.random());
          const spread = (w.id === "sniper" ? w.scopedSpread * 3 : w.spread) + (this.vel.lengthSq() > 1 ? w.moveSpread * 0.4 : 0) + this.burst * 0.004;
          const dir = new THREE.Vector3(dx, dy, dz).normalize();
          dir.x += (Math.random() - 0.5) * spread * 2; dir.y += (Math.random() - 0.5) * spread * 2; dir.z += (Math.random() - 0.5) * spread * 2;
          dir.normalize();
          g.fire(this, eye.clone(), dir, w);
          this.burst++;
          const maxBurst = w.auto ? (dist > 25 ? 3 : 7) : 1;
          if (this.burst >= maxBurst) { this.burst = 0; this.burstPause = w.auto ? 0.18 + Math.random() * 0.35 : 0; }
        }
      }
    } else {
      // ---- תנועה / חקירה ----
      this.burst = 0;
      if (this.ammo[this.current].mag < WEAPONS[this.current].mag * 0.5 && this.reloadT <= 0 && this.ammo[this.current].reserve > 0) this.startReload();
      if (g.phase !== "live") { /* מחכים בזמן הקפאה */ }
      else if (this.holdT > 0) {
        this.holdT -= dt;
        // מסתכלים לכיוון האויב
        const look = this.team === "raiders" ? -Math.PI / 2 : Math.PI / 2;
        this.yaw += (((look + Math.sin(performance.now() / 900 + this.name.length) * 0.6 - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 2);
      } else {
        if (!this.path || this.pi >= this.path.length) {
          if (this.investigate) this.investigate = null;
          if (Math.random() < 0.35 && this.path) { this.holdT = 1 + Math.random() * 3; this.path = null; }
          else this.pickGoal();
        }
        if (this.path && this.pi < this.path.length) {
          const p = this.path[this.pi];
          const dx = p.x - this.pos.x, dz = p.z - this.pos.z, L = Math.hypot(dx, dz);
          if (L < 0.6) this.pi++;
          else {
            wantX = dx / L; wantZ = dz / L;
            const yawT = Math.atan2(-dx, -dz);
            this.yaw += ((((yawT - this.yaw) + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 6);
          }
          this.pitch *= 0.9;
        }
        // תקוע? בוחרים יעד חדש
        this.stuckT += dt;
        if (this.stuckT > 1) {
          if (this.pos.distanceTo(this.lastPos) < 0.3 && this.path) this.pickGoal();
          this.lastPos.copy(this.pos); this.stuckT = 0;
        }
      }
    }
    if (g.phase === "freeze") { wantX = wantZ = 0; }
    // הפרדה מחברים לקבוצה
    for (const o of g.actors) {
      if (o === this || !o.alive) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, L = Math.hypot(dx, dz);
      if (L < 0.8 && L > 1e-3) { wantX += dx / L * 0.8; wantZ += dz / L * 0.8; }
    }
    const wl = Math.hypot(wantX, wantZ);
    const tx = wl > 0 ? wantX / Math.max(1, wl) * speed : 0, tz = wl > 0 ? wantZ / Math.max(1, wl) * speed : 0;
    this.vel.x += (tx - this.vel.x) * Math.min(1, dt * 10);
    this.vel.z += (tz - this.vel.z) * Math.min(1, dt * 10);
    this.vel.y -= 20 * dt;
    this.grounded = g.world.move(this.pos, this.vel, dt, 0.35, 1.8);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    // צעדים
    this.stepAcc = (this.stepAcc || 0) + sp * dt;
    if (this.stepAcc > 2.2) { this.stepAcc = 0; g.sound3d("step", this.pos); }
    if (this.view.gunId !== this.current) this.view.setGun(this.current);
    this.view.update(this, dt, sp);
  }
  startReload() {
    const a = this.ammo[this.current];
    if (a.reserve <= 0) { if (this.current !== "pistol") { this.current = "pistol"; this.view.setGun("pistol"); } return; }
    this.reloadT = WEAPONS[this.current].reload;
  }
  die() { this.alive = false; this.target = null; }
  dispose() { this.game.scene.remove(this.view.root); }
}

// שחקן מרוחק (חבר ברשת, או בוט אצל מי שלא מארח): מקבל מצב מהרשת ומחליק אליו
export class RemoteActor extends Actor {
  constructor(name, team, game, isBot = false) {
    super(name, team, false);
    this.game = game; this.remote = true; this.isBot = isBot;
    this.view = new SoldierView(game.assets.soldier, game.assets.weapons, team);
    game.scene.add(this.view.root);
    this.tgt = new THREE.Vector3(); this.tYaw = 0; this.tPitch = 0; this.speed = 0;
    this.view.root.visible = false;
  }
  // s = [x, y, z, yaw, pitch, crouch, weapon]
  setNet(s, snap = false) {
    this.tgt.set(s[0], s[1], s[2]); this.tYaw = s[3]; this.tPitch = s[4]; this.crouch = !!s[5];
    if (s[6] && s[6] !== this.current && WEAPONS[s[6]]) { this.current = s[6]; this.view.setGun(s[6]); }
    if (snap) { this.pos.copy(this.tgt); this.yaw = this.tYaw; this.pitch = this.tPitch; }
  }
  update(dt) {
    if (this.alive) {
      const before = this.pos.clone();
      this.pos.lerp(this.tgt, Math.min(1, dt * 14));
      if (this.pos.distanceTo(this.tgt) > 4) this.pos.copy(this.tgt);
      this.yaw += ((((this.tYaw - this.yaw) + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 16);
      this.pitch += (this.tPitch - this.pitch) * Math.min(1, dt * 16);
      const sp = before.distanceTo(this.pos) / Math.max(dt, 1e-3);
      this.speed += (sp - this.speed) * Math.min(1, dt * 8);
      this.stepAcc = (this.stepAcc || 0) + this.speed * dt;
      if (this.stepAcc > 2.2) { this.stepAcc = 0; this.game.sound3d("step", this.pos); }
    }
    if (this.view.gunId !== this.current) this.view.setGun(this.current);
    this.view.root.visible = true;
    this.view.update(this, dt, this.alive ? this.speed : 0);
  }
  spawnAt(x, z, yaw) {
    this.alive = true; this.hp = 100; this.view.fall = 0;
    this.setNet([x, 0, z, yaw, 0, 0, this.current], true);
  }
  die() { this.alive = false; }
  dispose() { this.game.scene.remove(this.view.root); }
}
