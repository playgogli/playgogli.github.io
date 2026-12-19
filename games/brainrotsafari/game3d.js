{
/* Brainrot Safari 3D: three.js world, models from Blender (models/brainrots.glb, shipped as models/brainrots.js). */
const $ = id => document.getElementById(id);
const TOUCH = matchMedia('(pointer:coarse)').matches;
const cv = $('c');
let W = innerWidth, H = innerHeight;

/* ---------------- data (same numbers as the Roblox Config) ---------------- */
const RAR = {
  Common:    { w: 60,  inc: 1,   need: 2,  col: '#c8c8d2', sz: 1,    spd: 6.5 },
  Uncommon:  { w: 26,  inc: 3,   need: 3,  col: '#6edc78', sz: 1.08, spd: 7.2 },
  Rare:      { w: 10,  inc: 10,  need: 5,  col: '#5aaaff', sz: 1.16, spd: 7.8 },
  Epic:      { w: 3.4, inc: 35,  need: 8,  col: '#be6eff', sz: 1.28, spd: 8.4 },
  Legendary: { w: .6,  inc: 150, need: 14, col: '#ffc83c', sz: 1.45, spd: 9 },
  Secret:    { w: 0,   inc: 600, need: 30, col: '#ff5a96', sz: 1.6,  spd: 2.6 },
};
const RNAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const ZONES = [
  { id: 1, name: 'Candy Jungle',  cost: 0,      mult: 1,   sleep: 1,   dx: 0,  dz: -1, top: '#ffc6de', top2: '#ffb3d1', cliff: '#d9558f', sky: '#ffd6ea' },
  { id: 2, name: 'Toaster Dunes', cost: 1000,   mult: 5,   sleep: 1.6, dx: 1,  dz: 0,  top: '#f7d690', top2: '#efc674', cliff: '#c2803a', sky: '#ffe9b8' },
  { id: 3, name: 'Neon Swamp',    cost: 25000,  mult: 25,  sleep: 2.5, dx: 0,  dz: 1,  top: '#4a3a7a', top2: '#3f3170', cliff: '#251a45', sky: '#5a4a96' },
  { id: 4, name: 'Cloud Reef',    cost: 400000, mult: 120, sleep: 4,   dx: -1, dz: 0,  top: '#d6f1ff', top2: '#c2e6fa', cliff: '#6fa8cf', sky: '#dff4ff' },
];
const ROTS = [
  ['mole', 'Marshmallow Mole', 1, 'Common'], ['gumbat', 'Gum Bat', 1, 'Uncommon'], ['lolli', 'Lollipopotamus', 1, 'Rare'], ['pickle', 'Sir Pickle the Third', 1, 'Epic'], ['jelly', 'Jelly King', 1, 'Legendary'],
  ['bagel', 'Burnt Bagel Beetle', 2, 'Common'], ['waffle', 'Waffle Camel', 2, 'Uncommon'], ['butter', 'Butterpillar', 2, 'Rare'], ['toastro', 'Toastronaut', 2, 'Epic'], ['pharaoh', 'Toaster Pharaoh', 2, 'Legendary'],
  ['lamp', 'Lamp Fish', 3, 'Common'], ['frog', 'Disco Frog', 3, 'Uncommon'], ['gecko', 'Glowstick Gecko', 3, 'Rare'], ['croc', 'DJ Crocodile', 3, 'Epic'], ['synth', 'Synth Queen', 3, 'Legendary'],
  ['cjelly', 'Cloud Jelly', 4, 'Common'], ['pwhale', 'Pillow Whale', 4, 'Uncommon'], ['kowl', 'Kite Owl', 4, 'Rare'], ['banana', 'Bananacopter', 4, 'Epic'], ['pudding', 'Sky Pudding Giant', 4, 'Legendary'],
  ['megarot', 'Megarot the Indifferent', 1, 'Secret'],
].map(([id, name, zone, rar]) => ({ id, name, zone, rar }));
const ROT = Object.fromEntries(ROTS.map(r => [r.id, r]));
const FLY = new Set(['gumbat', 'lamp', 'cjelly', 'pwhale', 'kowl', 'banana']);
const UP = {
  blaster: { name: 'Snooze Blaster', base: 15,  grow: 1.9,  max: 25, icon: 'ph-crosshair', col: '#ff7ab3' },
  boots:   { name: 'Boots',          base: 50,  grow: 1.85, max: 15, icon: 'ph-sneaker-move', col: '#5fd8ff' },
  slots:   { name: 'Zoo Slot',       base: 150, grow: 1.7,  max: 15, icon: 'ph-plus-square', col: '#9dff7a' },
};
const upCost = (k, lv) => Math.round(UP[k].base * UP[k].grow ** (lv - 1));
const dartPower = lv => 1 + .25 * (lv - 1);
const REBIRTH = 2e6;
const fmt = n => { n = Math.floor(n); for (const [v, s] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (n >= v) return (n / v).toFixed(1).replace(/\.0$/, '') + s; return String(n); };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------------- save ---------------- */
const KEY = 'brainrot-safari-web-v1';
const fresh = () => ({ coins: 0, blaster: 1, boots: 1, slots: 0, zones: [1], zoo: [], album: {}, gold: {}, reb: 0, catches: 0, snd: true });
let S = fresh();
function load(d) {
  let s = d && d.S;
  if (!s) try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
  if (s && typeof s === 'object') S = Object.assign(fresh(), s);
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
setInterval(save, 5000);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });

/* ---------------- world geometry (metres; x east, z south, y up) ---------------- */
const HALF = 28, BAND = 9.5, STEP = HALF * 2 + BAND, GW = 6.5;
const hub = { x0: -HALF, z0: -HALF, x1: HALF, z1: HALF };
for (const z of ZONES) {
  const cx = z.dx * STEP, cz = z.dz * STEP;
  z.r = { x0: cx - HALF, z0: cz - HALF, x1: cx + HALF, z1: cz + HALF };
  if (z.dx === 0) z.gate = { x0: -GW, x1: GW, z0: z.dz < 0 ? -HALF - BAND : HALF, z1: z.dz < 0 ? -HALF : HALF + BAND };
  else z.gate = { z0: -GW, z1: GW, x0: z.dx < 0 ? -HALF - BAND : HALF, x1: z.dx < 0 ? -HALF : HALF + BAND };
}
const inR = (r, x, z, m = 0) => x >= r.x0 + m && x <= r.x1 - m && z >= r.z0 + m && z <= r.z1 - m;
const isOpen = z => S.zones.includes(z.id);
const COLL = []; // round colliders [x, z, r]
function walkable(x, z, rad) {
  let ok = inR(hub, x, z, rad);
  if (!ok) for (const q of ZONES) {
    if (inR(q.r, x, z, rad)) { ok = true; break; }
    if (!isOpen(q)) continue;
    const g = q.gate;
    if (q.dx === 0 ? (x > g.x0 + rad && x < g.x1 - rad && z > g.z0 - rad - .2 && z < g.z1 + rad + .2) : (z > g.z0 + rad && z < g.z1 - rad && x > g.x0 - rad - .2 && x < g.x1 + rad + .2)) { ok = true; break; }
  }
  if (!ok) return false;
  for (const [cx, cz, r] of COLL) if ((x - cx) ** 2 + (z - cz) ** 2 < (r + rad) ** 2) return false;
  return true;
}
const zoneAt = (x, z) => ZONES.find(q => inR(q.r, x, z)) || null;
const PENS = []; { const cw = 5.9, ch = 4.6, gx = .5; for (let i = 0; i < 20; i++) { const j = i % 10, bx = i < 10 ? -25.2 : 6.5; PENS.push({ x: bx + (j % 3) * (cw + gx), z: -26 + Math.floor(j / 3) * (ch + gx), w: cw, h: ch }); } }
const PADS = [{ id: 'shop', x: -16.5, z: 16.5, label: 'Shop', col: '#ff73ad' }, { id: 'album', x: 16.5, z: 16.5, label: 'Album', col: '#ffd23a' }];
const SPAWN = { x: 0, z: 10 };

/* ---------------- three.js setup ---------------- */
const R3 = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
R3.setPixelRatio(Math.min(TOUCH ? 1.5 : 2, devicePixelRatio || 1));
R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SKY = new THREE.Color('#8fdcff');
scene.background = SKY.clone(); scene.fog = new THREE.Fog(SKY.clone(), 70, 190);
const camera = new THREE.PerspectiveCamera(62, W / H, .1, 400);
scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a8d0, .62));
const sun = new THREE.DirectionalLight(0xffffff, .55);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 140 });
sun.shadow.bias = -.0006;
scene.add(sun, sun.target);
function resize() {
  W = innerWidth; H = innerHeight; R3.setSize(W, H, false); camera.aspect = W / H;
  // keep at least ~78 degrees across on narrow (portrait) screens
  const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(31)) * camera.aspect), minH = THREE.MathUtils.degToRad(78);
  camera.fov = hf < minH ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(minH / 2) / camera.aspect)) : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// square stud texture (drawn here, no image files): multiplied with each brick's colour
const studTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d');
  q.fillStyle = '#d4d4d4'; q.fillRect(0, 0, 64, 64);
  q.fillStyle = '#bcbcbc'; q.fillRect(0, 62, 64, 2); q.fillRect(62, 0, 2, 64);
  q.fillStyle = '#ffffff'; q.fillRect(14, 12, 36, 4); q.fillRect(14, 12, 4, 36);
  q.fillStyle = '#a8a8a8'; q.fillRect(14, 46, 36, 4); q.fillRect(46, 14, 4, 36);
  q.fillStyle = '#e4e4e4'; q.fillRect(18, 16, 28, 30);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = R3.capabilities.getMaxAnisotropy();
  return t;
})();
const MAT = new THREE.MeshLambertMaterial({ map: studTex, vertexColors: true, color: new THREE.Color(1.14, 1.14, 1.14) });
const GOLDM = new THREE.MeshLambertMaterial({ map: studTex, vertexColors: true, color: new THREE.Color(1.55, 1.22, .42) });
const SILM = new THREE.MeshBasicMaterial({ color: '#2c2742' });

/* geometry builder: boxes with vertex colours and world-planar stud UVs (2.5 studs per metre) */
const STUD = 2.5;
class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  box(x0, x1, y0, y1, z0, z1, hex) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    const c = new THREE.Color(hex);
    const F = [
      [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
      [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
      [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
      [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    ];
    for (const [nn, q] of F) {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const v = q[i]; this.p.push(v[0], v[1], v[2]); this.n.push(nn[0], nn[1], nn[2]); this.c.push(c.r, c.g, c.b);
        const [a, b] = nn[1] ? [v[0], v[2]] : nn[0] ? [v[2], v[1]] : [v[0], v[1]];
        this.u.push(a * STUD + .5, b * STUD + .5);
      }
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
  mesh(cast = true) { const m = new THREE.Mesh(this.geo(), MAT); m.castShadow = cast; m.receiveShadow = true; return m; }
}

/* ---------------- static world ---------------- */
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function island(gb, r, top, top2, cliff) {
  gb.box(r.x0 - .4, r.x1 + .4, -7, -.55, r.z0 - .4, r.z1 + .4, cliff);
  const T = 4;
  for (let x = r.x0; x < r.x1 - .01; x += T) for (let z = r.z0; z < r.z1 - .01; z += T)
    gb.box(x, Math.min(x + T, r.x1), -.6, 0, z, Math.min(z + T, r.z1), ((Math.round((x - r.x0) / T) + Math.round((z - r.z0) / T)) % 2) ? top2 : top);
}
function decor(gb, k, x, z, s, h) {
  const B = (x0, x1, y0, y1, z0, z1, c) => gb.box(x + x0 * s, x + x1 * s, y0 * s, y1 * s, z + z0 * s, z + z1 * s, c);
  switch (k) {
    case 'tree': B(-.35, .35, 0, 2.4, -.35, .35, '#8a5a32'); B(-1.6, 1.6, 2.2, 4.2, -1.6, 1.6, h > .5 ? '#5fcf4a' : '#4cbd3c'); B(-1.05, 1.05, 4.2, 5.3, -1.05, 1.05, h > .5 ? '#7ee05e' : '#66d650'); COLL.push([x, z, .7 * s]); break;
    case 'flower': B(-.06, .06, 0, .6, -.06, .06, '#3fa83a'); B(-.32, .32, .6, .74, -.12, .12, h > .5 ? '#ff7ab3' : '#ffd23a'); B(-.12, .12, .6, .74, -.32, .32, h > .5 ? '#ff7ab3' : '#ffd23a'); B(-.1, .1, .62, .78, -.1, .1, '#fff3a0'); break;
    case 'bush': B(-1.2, 1.2, 0, 1.1, -1, 1, '#4cbd3c'); B(-.7, .7, 1.1, 1.6, -.6, .6, '#66d650'); break;
    case 'ctree': for (let i = 0; i < 5; i++) B(-.32, .32, i * .55, i * .55 + .55, -.32, .32, i % 2 ? '#ffffff' : '#ff5a8a'); B(-1.8, 1.8, 2.7, 4.7, -1.8, 1.8, h > .5 ? '#7ff0d0' : '#ff9ccf'); B(-1.15, 1.15, 4.7, 5.8, -1.15, 1.15, h > .5 ? '#a8ffe6' : '#ffc0e0'); COLL.push([x, z, .7 * s]); break;
    case 'lolly': B(-.1, .1, 0, 2.6, -.1, .1, '#ffffff'); B(-.95, .95, 2.4, 4.2, -.15, .15, h > .5 ? '#7a4dff' : '#ff4f97'); B(-.8, .8, 3.25, 3.35, -.17, .17, '#ffffff'); B(-.05, .05, 2.5, 4.1, -.17, .17, '#ffffff'); COLL.push([x, z, .3 * s]); break;
    case 'gumdrop': { const c = h > .5 ? '#3fdcc0' : '#ffd23a'; B(-1.1, 1.1, 0, .9, -1.1, 1.1, c); B(-.75, .75, .9, 1.5, -.75, .75, c); B(-.4, .4, 1.5, 1.8, -.4, .4, '#ffffff'); break; }
    case 'cane': for (let i = 0; i < 6; i++) B(-.22, .22, i * .55, i * .55 + .55, -.22, .22, i % 2 ? '#ffffff' : '#ff3a6a'); B(-1.1, .22, 3.3, 3.75, -.22, .22, '#ff3a6a'); B(-1.1, -.66, 2.7, 3.3, -.22, .22, '#ffffff'); COLL.push([x, z, .3 * s]); break;
    case 'cactus': B(-.5, .5, 0, 3.6, -.5, .5, '#3fae4a'); B(-1.4, -.5, 1.2, 1.6, -.3, .3, '#3fae4a'); B(-1.4, -1, 1.6, 2.8, -.3, .3, '#3fae4a'); B(.5, 1.3, 1.7, 2.1, -.3, .3, '#3fae4a'); B(.9, 1.3, 2.1, 3.1, -.3, .3, '#3fae4a'); if (h > .6) B(-.25, .25, 3.6, 3.9, -.25, .25, '#ff73ad'); COLL.push([x, z, .6 * s]); break;
    case 'rock': B(-1.3, 1.3, 0, .9, -1, 1, '#d9a05a'); B(-.8, .6, .9, 1.5, -.6, .6, '#e8b874'); COLL.push([x, z, 1.1 * s]); break;
    case 'toastsign': B(-.15, .15, 0, 1.8, -.15, .15, '#8a5a32'); B(-1.3, 1.3, 1.6, 3.6, -.18, .18, '#e0a050'); B(-1, 1, 1.85, 3.35, -.2, .2, '#fff0c8'); break;
    case 'mush': { const c = h > .5 ? '#3ff0ff' : '#ff5af0'; B(-.3, .3, 0, 1.5, -.3, .3, '#e8e0ff'); B(-1.3, 1.3, 1.5, 2.3, -1.3, 1.3, c); B(-.75, .75, 2.3, 2.7, -.75, .75, c); B(-.9, -.5, 2.31, 2.36, -.3, .1, '#ffffff'); COLL.push([x, z, .5 * s]); break; }
    case 'reed': for (const k2 of [-.4, 0, .4]) { B(k2 - .06, k2 + .06, 0, 2.2 + Math.abs(k2), -.06, .06, '#2f8a6a'); B(k2 - .16, k2 + .16, 1.7 + Math.abs(k2), 2.4 + Math.abs(k2), -.16, .16, '#7a4a2a'); } break;
    case 'lamp': B(-.15, .15, 0, 4, -.15, .15, '#222238'); B(-.4, .4, 4, 4.8, -.4, .4, '#fff59a'); B(-.5, .5, 4.8, 4.95, -.5, .5, '#222238'); COLL.push([x, z, .3 * s]); break;
    case 'puff': B(-1.4, 0, 0, 1.2, -1, 1, '#ffffff'); B(0, 1.4, 0, 1.1, -.9, .9, '#ffffff'); B(-.8, .8, 1, 2, -.8, .8, '#f4faff'); break;
    case 'coral': { const c = h > .5 ? '#ff8a7a' : '#c07aff'; B(-.25, .25, 0, 2.2, -.25, .25, c); B(-1, -.25, 1, 1.4, -.2, .2, c); B(-1, -.6, 1.4, 2.6, -.2, .2, c); B(.25, .9, 1.5, 1.9, -.2, .2, c); B(.5, .9, 1.9, 3, -.2, .2, c); break; }
    case 'shell': B(-.9, .9, 0, .4, -.6, .6, '#ffd0e0'); B(-.6, .6, .4, .75, -.45, .45, '#ffb8d0'); B(-.3, .3, .75, 1, -.3, .3, '#ffd0e0'); break;
    case 'bigtoaster':
      B(-6, 6, 0, 8, -4, 4, '#c9d3dc'); B(-5.5, 5.5, 8, 8.5, -3.5, 3.5, '#dde5ec');
      B(-4, -1, 8.5, 12, -1.6, 1.6, '#e0a050'); B(1, 4, 8.5, 12.8, -1.6, 1.6, '#d89040'); B(-4, -1, 11.6, 12.1, -1.6, 1.6, '#a8662c'); B(1, 4, 12.4, 12.9, -1.6, 1.6, '#a8662c');
      B(6, 7, 3, 5, -.6, .6, '#ff5a5a'); B(-6.1, 6.1, .2, .7, -4.1, 4.1, '#8a96a2');
      COLL.push([x - 3 * s, z, 4.2 * s], [x + 3 * s, z, 4.2 * s]); break;
  }
}
const DECOR = [];
const world = new THREE.Group(); scene.add(world);
(function buildWorld() {
  const gb = new GB();
  gb.box(-260, 260, -9, -3, -260, 260, '#3bb4e6');                       // sea
  island(gb, hub, '#86dd5e', '#7bd354', '#3f9a3a');
  for (const q of ZONES) island(gb, q.r, q.top, q.top2, q.cliff);
  // hub paths
  gb.box(-5.5, 5.5, 0, .04, -HALF, HALF, '#f0d6a8'); gb.box(-HALF, HALF, .005, .045, -5.5, 5.5, '#f0d6a8');
  // bridges
  for (const q of ZONES) {
    const g = q.gate, along = q.dx === 0;
    const len0 = along ? g.z0 : g.x0, len1 = along ? g.z1 : g.x1;
    for (let t = len0, i = 0; t < len1 - .01; t += 1, i++) {
      const c = i % 2 ? '#c8945a' : '#b8844a';
      if (along) gb.box(g.x0, g.x1, -.45, 0, t, t + 1, c); else gb.box(t, t + 1, -.45, 0, g.z0, g.z1, c);
    }
    for (const side of [0, 1]) for (let t = len0; t <= len1; t += BAND / 2) {
      const sx = along ? (side ? g.x1 - .2 : g.x0 + .2) : t, sz = along ? t : (side ? g.z1 - .2 : g.z0 + .2);
      gb.box(sx - .25, sx + .25, 0, 1.4, sz - .25, sz + .25, '#7a5a3a');
    }
    if (along) for (const sx of [g.x0 + .2, g.x1 - .2]) gb.box(sx - .12, sx + .12, 1.1, 1.3, len0, len1, '#8a6a4a');
    else for (const sz of [g.z0 + .2, g.z1 - .2]) gb.box(len0, len1, 1.1, 1.3, sz - .12, sz + .12, '#8a6a4a');
  }
  // pads
  for (const p of PADS) { gb.box(p.x - 3, p.x + 3, 0, .25, p.z - 3, p.z + 3, '#ffffff'); gb.box(p.x - 2.6, p.x + 2.6, .25, .4, p.z - 2.6, p.z + 2.6, p.col); }
  // decor
  const kinds = { 0: ['tree', 'tree', 'flower', 'flower', 'bush'], 1: ['ctree', 'ctree', 'lolly', 'gumdrop', 'cane'], 2: ['cactus', 'cactus', 'rock', 'toastsign', 'cactus'], 3: ['mush', 'mush', 'reed', 'lamp', 'reed'], 4: ['puff', 'puff', 'coral', 'shell', 'coral'] };
  const place = (r, zid, n, avoid) => {
    for (let i = 0; i < n; i++) {
      const x = r.x0 + 2.5 + rnd() * (r.x1 - r.x0 - 5), z = r.z0 + 2.5 + rnd() * (r.z1 - r.z0 - 5);
      const k = kinds[zid][Math.floor(rnd() * 5)], s = .8 + rnd() * .45, h = rnd();
      if (avoid && avoid(x, z)) continue;
      if (Math.abs(x - (r.x0 + r.x1) / 2) < 6.5 || Math.abs(z - (r.z0 + r.z1) / 2) < 6.5) continue;
      decor(gb, k, x, z, s, h);
    }
  };
  place(hub, 0, 40, (x, z) => z < -3 || PADS.some(p => Math.hypot(x - p.x, z - p.z) < 5.5));
  for (const q of ZONES) place(q.r, q.id, 75);
  decor(gb, 'bigtoaster', ZONES[1].r.x0 + 41, ZONES[1].r.z0 + 15, 1, 0);
  world.add(gb.mesh());
})();
// locked gate barriers (one mesh per island, hidden once open)
for (const q of ZONES) {
  const gb = new GB(), g = q.gate, along = q.dx === 0;
  const mid = along ? (q.dz < 0 ? g.z0 + 1.5 : g.z1 - 1.5) : (q.dx < 0 ? g.x0 + 1.5 : g.x1 - 1.5);
  for (let i = 0; i < 7; i++) {
    const t = -GW + .9 + i * 1.95, c = i % 2 ? '#ffd23a' : '#222230';
    if (along) gb.box(t - .45, t + .45, 0, 3.2, mid - .45, mid + .45, c); else gb.box(mid - .45, mid + .45, 0, 3.2, t - .45, t + .45, c);
  }
  if (along) gb.box(-GW, GW, 3.2, 3.7, mid - .5, mid + .5, '#ff73ad'); else gb.box(mid - .5, mid + .5, 3.2, 3.7, -GW, GW, '#ff73ad');
  q.barrier = gb.mesh(); q.mid = mid; world.add(q.barrier);
}
// zoo pens (rebuilt when slots change)
let pensMesh = null, pensSig = '';
function buildPens() {
  const sig = String(S.slots); if (sig === pensSig) return; pensSig = sig;
  if (pensMesh) { world.remove(pensMesh); pensMesh.geometry.dispose(); }
  const gb = new GB();
  PENS.forEach((p, i) => {
    const own = i < 5 + S.slots;
    gb.box(p.x, p.x + p.w, 0, .2, p.z, p.z + p.h, own ? '#6fcf52' : '#7a8a78');
    const post = own ? '#fff0c8' : '#9a9a9a';
    for (const [x0, x1, z0, z1] of [[p.x, p.x + p.w, p.z, p.z + .2], [p.x, p.x + .2, p.z, p.z + p.h], [p.x + p.w - .2, p.x + p.w, p.z, p.z + p.h]]) gb.box(x0, x1, .2, 1.1, z0, z1, post);
    gb.box(p.x, p.x + 1.6, .2, 1.1, p.z + p.h - .2, p.z + p.h, post); gb.box(p.x + p.w - 1.6, p.x + p.w, .2, 1.1, p.z + p.h - .2, p.z + p.h, post);
  });
  pensMesh = gb.mesh(false); world.add(pensMesh);
}

/* ---------------- models ---------------- */
const GEO = {}; // id -> {geo, h, r}
let modelsReady = false;
function makeModel(id, mat) {
  const m = new THREE.Mesh(GEO[id].geo, mat || MAT); m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m); g.userData.m = m; return g;
}

/* ---------------- state ---------------- */
const P = { x: SPAWN.x, z: SPAWN.z, y: 0, vy: 0, r: .6, face: Math.PI, walk: false };
let yaw = 0, pitch = .32, equipped = false, openName = null, lastShot = 0, now = 0, playing = false;
let wilds = [], darts = [], parts = [], floaters = [], keys = {}, mouseDown = false, fireHeld = false, hitFlash = 0;
let joy = null, look = null, aimInfo = null, gateShown = null, padShown = null;
let ev = null, nextEv = 150;
let playerG = null, blasterM = null;
const penPets = [];

/* ---------------- audio ---------------- */
let AC = null;
function au() { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} if (AC && AC.state === 'suspended') AC.resume(); }
function tone(f, d, type = 'square', vol = .08, slide = 0, delay = 0) {
  if (!AC || !S.snd) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), v = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + d);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(v); v.connect(AC.destination); o.start(t); o.stop(t + d + .02);
}
const sfx = {
  shoot: () => tone(900, .08, 'square', .05, -500), hit: () => tone(520, .06, 'triangle', .1, 300), sleep: () => tone(600, .35, 'sine', .1, -380),
  catch: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .14, 'triangle', .1, 0, i * .07)),
  buy: () => { tone(988, .08, 'square', .06); tone(1319, .18, 'square', .06, 0, .08); }, no: () => tone(180, .18, 'sawtooth', .06, -60),
  click: () => tone(700, .04, 'triangle', .06), ev: () => [392, 523, 659, 784].forEach((f, i) => tone(f, .2, 'square', .05, 0, i * .1)),
  jump: () => tone(420, .12, 'triangle', .06, 300),
};

/* ---------------- labels (DOM, projected each frame) ---------------- */
const LBL = $('labels'), lpool = []; let lused = 0;
const V3 = new THREE.Vector3();
function label(html, x, y, z, cls, maxD = 46) {
  const dx = x - camera.position.x, dz = z - camera.position.z;
  if (dx * dx + dz * dz > maxD * maxD) return;
  V3.set(x, y, z).project(camera);
  if (V3.z > 1 || V3.x < -1.2 || V3.x > 1.2 || V3.y < -1.2 || V3.y > 1.2) return;
  let el = lpool[lused]; if (!el) { el = document.createElement('div'); LBL.appendChild(el); lpool.push(el); }
  lused++;
  if (el._c !== cls) { el.className = 'lbl ' + cls; el._c = cls; }
  if (el._h !== html) { el.innerHTML = html; el._h = html; }
  el.style.transform = `translate(${((V3.x + 1) / 2 * W).toFixed(1)}px,${((1 - V3.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%)`;
  el.style.display = '';
}
function labelsEnd() { for (let i = lused; i < lpool.length; i++) if (lpool[i].style.display !== 'none') lpool[i].style.display = 'none'; lused = 0; }
function float(x, y, z, t, c, size = 20) { floaters.push({ x, y, z, t, c, size, life: 1.3 }); }
function toast(t, c) {
  const el = document.createElement('div'); el.className = 'toast t'; el.textContent = t; if (c) el.style.borderColor = c;
  $('toasts').prepend(el); setTimeout(() => el.remove(), 3600);
  while ($('toasts').children.length > 4) $('toasts').lastChild.remove();
}

/* ---------------- wilds ---------------- */
function rollRar() { let t = 0; for (const r of RNAMES) t += RAR[r].w; let v = Math.random() * t; for (const r of RNAMES) { v -= RAR[r].w; if (v <= 0) return r; } return 'Common'; }
function spawnWild(z, id) {
  const rar = id ? ROT[id].rar : rollRar();
  const def = id ? ROT[id] : ROTS.find(r => r.zone === z.id && r.rar === rar);
  let x, q, tries = 0;
  do { x = z.r.x0 + 5 + Math.random() * (z.r.x1 - z.r.x0 - 10); q = z.r.z0 + 5 + Math.random() * (z.r.z1 - z.r.z0 - 10); } while (Math.hypot(x - P.x, q - P.z) < 19 && ++tries < 20);
  const tut = S.catches < 2 && z.id === 1;
  const sc = RAR[rar].sz, gold = Math.random() < .01;
  const g = makeModel(def.id, gold ? GOLDM : MAT); g.scale.setScalar(sc); g.position.set(x, 0, q); scene.add(g);
  const info = GEO[def.id];
  wilds.push({ id: def.id, rar, z, x, q, vx: 0, vz: 0, tw: 0, meter: 0, need: tut ? 1 : RAR[rar].need * z.sleep, lastHit: -9, asleep: false, sleepT: 0, gold, sc, g, ch: info.cy * sc, r: info.r * sc, top: info.h * sc, walk: false, rot: Math.random() * 6 });
}
function removeWild(w) { scene.remove(w.g); wilds.splice(wilds.indexOf(w), 1); }
function ensureWilds(dt) {
  for (const z of ZONES) {
    if (!isOpen(z)) continue;
    const n = wilds.filter(w => w.z === z && w.rar !== 'Secret').length;
    z.cd = (z.cd || 0) - dt;
    if (n < 9 && z.cd <= 0) { spawnWild(z); z.cd = n < 5 ? .1 : 3; }
  }
}
function updWild(w, dt) {
  const d = Math.hypot(w.x - P.x, w.q - P.z);
  if (w.asleep) {
    w.sleepT += dt; w.walk = false;
    if (w.sleepT > 14) { w.asleep = false; w.meter = w.need * .4; float(w.x, w.top + 1, w.q, 'Woke up!', '#fff'); }
    else if (playing && d < P.r + w.r * .75 + .4) { catchRot(w); return; }
  } else {
    if (now - w.lastHit > 3) w.meter = Math.max(0, w.meter - w.need * .25 * dt);
    const spd = RAR[w.rar].spd * (w.meter > 0 ? 1 - .5 * w.meter / w.need : 1);
    if (playing && w.rar !== 'Secret' && d < 14) {
      const ux = (w.x - P.x) / (d || 1), uz = (w.q - P.z) / (d || 1);
      w.vx = ux * spd + Math.sin(now * 4 + w.rot) * 3; w.vz = uz * spd;
    } else if ((w.tw -= dt) <= 0) {
      w.tw = 1.5 + Math.random() * 2.5;
      const a = Math.random() * 7, m = Math.random() < .3 ? 0 : spd * .35;
      w.vx = Math.cos(a) * m; w.vz = Math.sin(a) * m;
    }
    let nx = w.x + w.vx * dt, nz = w.q + w.vz * dt;
    const m = 3;
    if (nx < w.z.r.x0 + m || nx > w.z.r.x1 - m) { w.vx *= -1; nx = w.x; }
    if (nz < w.z.r.z0 + m || nz > w.z.r.z1 - m) { w.vz *= -1; nz = w.q; }
    w.x = nx; w.q = nz; w.walk = Math.hypot(w.vx, w.vz) > .5;
    if (w.walk) w.rot = Math.atan2(w.vx, w.vz);
  }
  // pose
  const g = w.g;
  let y = 0;
  if (FLY.has(w.id)) y = Math.sin(now * 3 + w.x) * .25;
  else if (w.walk) y = Math.abs(Math.sin(now * 11 + w.x)) * .28;
  g.position.set(w.x, w.asleep ? 0 : y, w.q);
  g.rotation.set(0, w.rot, w.asleep ? .35 : 0);
  if (!w.asleep && !w.walk) g.scale.set(w.sc, w.sc * (1 + Math.sin(now * 2.4 + w.x) * .025), w.sc); else g.scale.setScalar(w.sc);
}
function hitWild(w) {
  w.meter += dartPower(S.blaster); w.lastHit = now; hitFlash = .15; sfx.hit();
  float(w.x + (Math.random() - .5), w.top + .4, w.q, 'z', '#bfe6ff', 26);
  if (w.meter >= w.need) { w.asleep = true; w.sleepT = 0; w.meter = w.need; sfx.sleep(); float(w.x, w.top + 1.2, w.q, 'Asleep! Walk into it', '#fff59a', 20); }
}
const incMult = () => (1 + .5 * S.reb) * (ev && ev.k === 'gold' ? 3 : 1);
const totalInc = () => S.zoo.reduce((a, e) => a + e.inc, 0) * incMult();
function catchRot(w) {
  removeWild(w);
  const z = ZONES.find(q => q.id === (w.rar === 'Secret' ? 1 : w.z.id));
  const e = { id: w.id, rar: w.rar, inc: RAR[w.rar].inc * z.mult * (w.gold ? 3 : 1), gold: w.gold };
  const first = !S.album[w.id];
  S.album[w.id] = true; if (w.gold) S.gold[w.id] = true; S.catches++;
  let msg = `Caught ${ROT[w.id].name}!`;
  if (S.zoo.length < 5 + S.slots) S.zoo.push(e);
  else {
    let wi = 0; S.zoo.forEach((q, i) => { if (q.inc < S.zoo[wi].inc) wi = i; });
    const weak = S.zoo[wi];
    if (e.inc > weak.inc) { S.zoo[wi] = e; S.coins += weak.inc * 20; msg += ` Zoo full: sold ${ROT[weak.id].name} for $${fmt(weak.inc * 20)}`; }
    else { S.coins += e.inc * 20; msg += ` Zoo full: sold for $${fmt(e.inc * 20)}`; }
  }
  sfx.catch(); toast(msg + (first ? ' New in your album!' : ''), RAR[w.rar].col);
  burst(w.x, w.ch, w.q);
  if (openName === 'inv') renderInv(); if (openName === 'album') renderAlbum();
  save();
}
const partGeo = new THREE.BoxGeometry(.25, .25, .25);
const partMats = ['#ff73ad', '#ffd23a', '#3fdcc0', '#ffffff'].map(c => new THREE.MeshBasicMaterial({ color: c }));
function burst(x, y, z) {
  for (let i = 0; i < 22; i++) {
    const m = new THREE.Mesh(partGeo, partMats[i % 4]); m.position.set(x, y, z); scene.add(m);
    parts.push({ m, vx: (Math.random() - .5) * 12, vy: 4 + Math.random() * 9, vz: (Math.random() - .5) * 12, life: 1 });
  }
}

/* ---------------- zoo pets in the pens ---------------- */
let petSig = '';
function syncPets() {
  const sig = S.zoo.map(e => e.id + (e.gold ? 'g' : '')).join(',');
  if (sig === petSig) return; petSig = sig;
  for (const p of penPets) scene.remove(p); penPets.length = 0;
  S.zoo.forEach((e, i) => {
    if (i >= 20) return;
    const p = PENS[i], g = makeModel(e.id, e.gold ? GOLDM : MAT);
    const s = Math.min(1.25, 3.2 / Math.max(GEO[e.id].w, GEO[e.id].d, GEO[e.id].h * .8));
    g.scale.setScalar(s); g.position.set(p.x + p.w / 2, .2, p.z + p.h / 2 + .3); g.userData.s = s;
    scene.add(g); penPets.push(g);
  });
}

/* ---------------- aiming + darts ---------------- */
const RAY_O = new THREE.Vector3(), RAY_D = new THREE.Vector3(), TMP = new THREE.Vector3();
function aim() {
  camera.getWorldPosition(RAY_O); camera.getWorldDirection(RAY_D);
  const assist = TOUCH ? .1 : .035;
  let best = null, bt = 1e9, bs = 1e9;
  for (const w of wilds) {
    if (w.asleep) continue;
    TMP.set(w.x, w.g.position.y + w.ch, w.q).sub(RAY_O);
    const t = TMP.dot(RAY_D); if (t < 1 || t > 75) continue;
    const perp = Math.sqrt(Math.max(0, TMP.lengthSq() - t * t));
    const score = perp / t;
    if (perp < w.r + .2 || score < assist) { if (perp < w.r + .2 ? t < bt : (bt === 1e9 && score < bs)) { best = w; bt = perp < w.r + .2 ? t : bt; bs = score; } }
  }
  let point;
  if (best) point = new THREE.Vector3(best.x, best.g.position.y + best.ch, best.q);
  else { let t = 60; if (RAY_D.y < -.01) t = Math.min(t, (0 - RAY_O.y) / RAY_D.y); point = RAY_O.clone().addScaledVector(RAY_D, t); }
  return { target: best, point };
}
const dartGeo = new THREE.BoxGeometry(.14, .14, .8);
const dartMat = new THREE.MeshBasicMaterial({ color: '#7ff0ff' }), tipMat = new THREE.MeshBasicMaterial({ color: '#ff73ad' });
function shoot() {
  if (!equipped || openName || now - lastShot < .38 || !playerG) return;
  lastShot = now;
  const a = aimInfo || aim();
  const from = blasterM.localToWorld(new THREE.Vector3(0, .09, .95));
  const dir = a.point.clone().sub(from).normalize();
  const m = new THREE.Mesh(dartGeo, dartMat); const tip = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .2), tipMat); tip.position.z = .45; m.add(tip);
  m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
  darts.push({ m, v: dir.multiplyScalar(60), life: 1.4 });
  sfx.shoot();
  playerG.userData.kick = .12;
}
function updDarts(dt) {
  for (let i = darts.length - 1; i >= 0; i--) {
    const b = darts[i]; let hit = null;
    for (let s = 0; s < 3 && !hit; s++) {
      b.m.position.addScaledVector(b.v, dt / 3);
      for (const w of wilds) { if (w.asleep) continue; if (b.m.position.distanceTo(TMP.set(w.x, w.g.position.y + w.ch, w.q)) < w.r + .35) { hit = w; break; } }
    }
    b.life -= dt;
    if (b.m.position.y < 0) b.life = 0;
    if (hit) hitWild(hit);
    if (hit || b.life <= 0) { scene.remove(b.m); darts.splice(i, 1); }
  }
}

/* ---------------- UI panels ---------------- */
const PANELS = { shop: 'pShop', inv: 'pInv', album: 'pAlbum', modal: 'modal' };
function openP(n) {
  closeP(true);
  openName = n; $(PANELS[n]).classList.add('show'); $('dim').classList.add('show');
  if (document.pointerLockElement) document.exitPointerLock();
  if (n === 'shop') renderShop(); if (n === 'inv') renderInv(); if (n === 'album') renderAlbum();
  sfx.click();
  const x = $(PANELS[n]).querySelector('.x'); if (x && !TOUCH) x.focus({ preventScroll: true });
}
function closeP(silent) {
  if (!openName) return;
  $(PANELS[openName]).classList.remove('show'); $('dim').classList.remove('show'); openName = null;
  if (!silent) sfx.click();
}
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeP()));
$('dim').addEventListener('click', () => closeP());
$('bShop').onclick = () => openP('shop');
$('bAlbum').onclick = () => openP('album');
$('bBag').onclick = $('s2').onclick = () => openP('inv');
$('s1').onclick = () => toggleBlaster();
$('bSnd').onclick = () => { S.snd = !S.snd; $('sndI').className = 'ph-fill ' + (S.snd ? 'ph-speaker-high' : 'ph-speaker-slash'); save(); };
function toggleBlaster(v) { equipped = v === undefined ? !equipped : v; sfx.click(); if (openName === 'inv') renderInv(); }

function buy(k) {
  const lv = k === 'slots' ? S.slots + 1 : S[k];
  if (k === 'slots' ? S.slots >= UP.slots.max : lv >= UP[k].max) return;
  const c = upCost(k, lv);
  if (S.coins < c) { sfx.no(); toast(`Need $${fmt(c - S.coins)} more`, '#e8251a'); return; }
  S.coins -= c; if (k === 'slots') S.slots++; else S[k]++;
  sfx.buy(); save(); renderShop(); if (openName === 'inv') renderInv();
}
function unlockZone(z) {
  if (isOpen(z)) return;
  if (S.coins < z.cost) { sfx.no(); toast(`Need $${fmt(z.cost - S.coins)} more`, '#e8251a'); return; }
  S.coins -= z.cost; S.zones.push(z.id); sfx.buy(); toast(`${z.name} unlocked!`, '#ffd23a'); save();
  closeP(true);
}
function rebirth() {
  if (S.coins < REBIRTH || !S.zones.includes(4)) return;
  const keep = { album: S.album, gold: S.gold, reb: S.reb + 1, catches: S.catches, snd: S.snd };
  S = Object.assign(fresh(), keep);
  for (const w of [...wilds]) removeWild(w);
  P.x = SPAWN.x; P.z = SPAWN.z;
  sfx.ev(); toast(`Rebirth ${S.reb}! All income +${S.reb * 50}% forever`, '#ff73ad'); save(); closeP(true);
}
function upRow(k) {
  const u = UP[k], lv = k === 'slots' ? S.slots + 1 : S[k], max = k === 'slots' ? S.slots >= u.max : lv >= u.max;
  const c = upCost(k, lv), can = S.coins >= c;
  const eff = k === 'blaster' ? `${dartPower(S.blaster).toFixed(2)} sleep per dart` + (max ? '' : `, next ${dartPower(S.blaster + 1).toFixed(2)}`)
    : k === 'boots' ? `+${(S.boots - 1) * 8}% walk speed` + (max ? '' : `, next +${S.boots * 8}%`) : `${5 + S.slots} / 20 zoo slots`;
  const lvT = k === 'slots' ? '' : ` <span class="lv">Lv ${S[k]}</span>`;
  return `<div class="row"><i class="ph-fill ${u.icon}" style="color:${u.col}"></i><div><h3 class="t">${u.name}${lvT}</h3><p>${eff}</p></div>` +
    (max ? `<span class="btn off t">Max</span>` : `<button class="btn ${can ? '' : 'off'} t" data-buy="${k}"><i class="ph-fill ph-coins"></i>$${fmt(c)}</button>`) + `</div>`;
}
function renderShop() {
  let h = `<div class="sec t">Upgrades</div><div class="rows">${['blaster', 'boots', 'slots'].map(upRow).join('')}</div><div class="sec t">Islands</div><div class="rows">`;
  for (const z of ZONES.slice(1)) {
    const o = isOpen(z), can = S.coins >= z.cost;
    h += `<div class="row"><i class="ph-fill ${o ? 'ph-lock-open' : 'ph-lock'}" style="color:${o ? '#9dff7a' : '#ffd23a'}"></i><div><h3 class="t">${z.name}</h3><p>Brainrots earn x${z.mult}, but need ${z.sleep}x the darts</p></div>` +
      (o ? `<span class="btn off t">Open</span>` : `<button class="btn gold ${can ? '' : 'off'} t" data-zone="${z.id}"><i class="ph-fill ph-coins"></i>$${fmt(z.cost)}</button>`) + `</div>`;
  }
  const rb = S.coins >= REBIRTH && S.zones.includes(4);
  h += `</div><div class="sec t">Rebirth</div><div class="rows"><div class="row"><i class="ph-fill ph-arrows-clockwise" style="color:#ff73ad"></i><div><h3 class="t">Rebirth <span class="lv">${S.reb ? 'x' + S.reb : ''}</span></h3><p>Needs $2M and Cloud Reef open. Resets coins, upgrades, zoo and islands. Keeps your album. All income +50% forever.</p></div><button class="btn pink ${rb ? '' : 'off'} t" data-reb><i class="ph-fill ph-arrows-clockwise"></i>$2M</button></div></div>`;
  $('shopBody').innerHTML = h;
}
$('shopBody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.buy) buy(b.dataset.buy);
  else if (b.dataset.zone) { unlockZone(ZONES[b.dataset.zone - 1]); openP('shop'); }
  else if (b.dataset.reb !== undefined) { if (S.coins >= REBIRTH && S.zones.includes(4)) confirmRebirth(); else { sfx.no(); toast('Rebirth needs $2M and Cloud Reef open', '#e8251a'); } }
});

/* portraits: each model rendered once by a small second renderer, cached as an image */
let PR = null, PS = null, PC = null; const PCACHE = {};
function portrait(id, mode) {
  const key = id + '|' + mode; if (PCACHE[key]) return PCACHE[key];
  if (!GEO[id]) return '';
  if (!PR) {
    const c = document.createElement('canvas'); PR = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
    PR.setSize(220, 192, false); PR.setClearColor(0x000000, 0);
    PS = new THREE.Scene(); PS.add(new THREE.HemisphereLight(0xffffff, 0xb8a8d0, .7)); const d = new THREE.DirectionalLight(0xffffff, .55); d.position.set(3, 5, 6); PS.add(d);
    PC = new THREE.PerspectiveCamera(30, 220 / 192, .1, 100);
  }
  const g = makeModel(id, mode === 'sil' ? SILM : mode === 'gold' ? GOLDM : MAT); PS.add(g);
  const info = GEO[id], size = Math.max(info.h, info.w * .9, info.d * .7);
  const dist = size / (2 * Math.tan(THREE.MathUtils.degToRad(15))) * 1.05;
  PC.position.set(dist * .38, info.cy + dist * .22, dist); PC.lookAt(0, info.cy, 0);
  PR.render(PS, PC); PS.remove(g);
  return PCACHE[key] = PR.domElement.toDataURL();
}
function renderInv() {
  const cap = 5 + S.slots, n = Object.keys(S.album).length;
  const order = S.zoo.map((e, i) => ({ e, i })).sort((a, b) => b.e.inc - a.e.inc);
  let cards = order.map(({ e, i }) => `<div class="card rc">${e.gold ? '<span class="gd">Gold</span>' : ''}<button class="sell t" data-sell="${i}">Sell</button><img alt="" src="${portrait(e.id, e.gold ? 'gold' : '')}"><span class="plate" style="background:${RAR[e.rar].col}">${e.rar}</span><span class="nm t">${esc(ROT[e.id].name)}</span><span class="in t">+$${fmt(e.inc * incMult())}/s</span></div>`).join('');
  for (let i = S.zoo.length; i < cap; i++) cards += `<div class="card empty"><i class="ph-fill ph-paw-print"></i><span class="t">Empty slot</span><span>Go catch one!</span></div>`;
  if (cap < 20) cards += `<button class="card lock t" data-more><i class="ph-fill ph-lock"></i><span>More slots</span><span style="color:#ffd23a">$${fmt(upCost('slots', S.slots + 1))}</span></button>`;
  $('invBody').innerHTML = `<div class="inv"><div class="gear">
    <div class="card"><i class="ph-fill ph-crosshair" style="color:#ff7ab3"></i><div><h3 class="t">Snooze Blaster</h3><p class="lv">Lv ${S.blaster}</p><p>${dartPower(S.blaster).toFixed(2)} sleep per dart</p></div>
      <button class="btn ${equipped ? 'off' : 'pink'} t" data-eq><i class="ph-fill ${equipped ? 'ph-check-circle' : 'ph-hand-grabbing'}"></i>${equipped ? 'In hand' : 'Equip'}</button></div>
    <div class="card"><i class="ph-fill ph-sneaker-move" style="color:#5fd8ff"></i><div><h3 class="t">Boots</h3><p class="lv">Lv ${S.boots}</p><p>+${(S.boots - 1) * 8}% walk speed</p></div><span class="btn off t">Always on</span></div>
    <div class="card"><i class="ph-fill ph-trophy" style="color:#ffd23a"></i><div><h3 class="t">Album</h3><p>${n} / ${ROTS.length} found</p></div><div class="bar"><b style="width:${Math.max(4, n / ROTS.length * 100)}%"></b></div></div>
  </div><div><div class="mine"><h3 class="t">My brainrots</h3><span class="t">${S.zoo.length} / ${cap} slots</span><span class="t" style="color:#9dff7a">+$${fmt(totalInc())}/s</span></div><div class="grid">${cards}</div>
  <p class="t" style="font-size:15px;margin:12px 0 0;color:#c9d0ff">Best first. When your zoo is full, a new catch replaces the weakest one and sells it.</p></div></div>`;
}
$('invBody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.eq !== undefined) toggleBlaster(true);
  else if (b.dataset.more !== undefined) openP('shop');
  else if (b.dataset.sell) { const i = +b.dataset.sell, q = S.zoo[i]; if (!q) return; S.coins += q.inc * 20; S.zoo.splice(i, 1); sfx.buy(); toast(`Sold ${ROT[q.id].name} for $${fmt(q.inc * 20)}`); save(); renderInv(); }
});
function renderAlbum() {
  const n = Object.keys(S.album).length;
  let h = `<div class="mine"><h3 class="t">${n} / ${ROTS.length} brainrots found</h3><span class="t" style="color:#ffd23a">${Object.keys(S.gold).length} gold</span></div>`;
  const groups = [...ZONES.map(z => [z.name, ROTS.filter(r => r.zone === z.id && r.rar !== 'Secret')]), ['Secret', ROTS.filter(r => r.rar === 'Secret')]];
  for (const [nm, list] of groups) {
    h += `<div class="sec t">${nm}</div><div class="alb">` + list.map(r => { const got = S.album[r.id]; return `<div class="card ${got ? '' : 'no'}"><img alt="" src="${portrait(r.id, got ? (S.gold[r.id] ? 'gold' : '') : 'sil')}"><span class="plate" style="background:${RAR[r.rar].col}">${r.rar}</span><span class="nm t">${got ? esc(r.name) : '???'}</span></div>`; }).join('') + `</div>`;
  }
  $('albBody').innerHTML = h;
}
function modal(icon, title, body, btns) {
  openP('modal'); $('mIcon').className = 'ph-fill ' + icon; $('mTitle').textContent = title;
  $('mBody').innerHTML = body + `<div class="mrow">${btns}</div>`;
}
function gateModal(z) {
  gateShown = z; const can = S.coins >= z.cost;
  modal('ph-lock', z.name, `<p>Brainrots here earn <b style="color:#9dff7a">x${z.mult}</b> income, but need ${z.sleep}x the darts.</p><span class="big t">$${fmt(z.cost)}</span>`,
    `<button class="btn gold ${can ? '' : 'off'} t" id="mUnlock"><i class="ph-fill ph-lock-open"></i>${can ? 'Unlock' : 'Need $' + fmt(z.cost - S.coins) + ' more'}</button>`);
  $('mUnlock').onclick = () => unlockZone(z);
}
function confirmRebirth() {
  modal('ph-arrows-clockwise', 'Rebirth?', `<p>Coins, upgrades, your zoo and islands reset. Your album stays. All income becomes +${(S.reb + 1) * 50}% forever.</p>`,
    `<button class="btn pink t" id="mYes">Rebirth</button><button class="btn off t" id="mNo">Not yet</button>`);
  $('mYes').onclick = rebirth; $('mNo').onclick = () => closeP();
}

/* ---------------- input ---------------- */
addEventListener('keydown', e => {
  au();
  const k = e.key.toLowerCase();
  if (k === 'escape') { closeP(); return; }
  if (!playing) { if (k === 'enter' && modelsReady) start(); return; }
  if (e.target.closest && e.target.closest('button') && (k === 'enter' || k === ' ')) return;
  keys[k] = true;
  if (k === '1') toggleBlaster();
  if (k === 'b') openName === 'inv' ? closeP() : openP('inv');
  if (k === ' ') { e.preventDefault(); if (P.y <= 0 && !openName) { P.vy = 10; sfx.jump(); } }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { keys = {}; mouseDown = false; });
let drag = null;
cv.addEventListener('mousedown', e => {
  au(); if (!playing || openName) return;
  if (document.pointerLockElement === cv) { if (e.button === 0) { mouseDown = true; if (!equipped) toast('Press 1 to take out your Snooze Blaster'); } return; }
  if (e.button === 0 && cv.requestPointerLock) { try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) {} }
  drag = { x: e.clientX, y: e.clientY };
});
addEventListener('mousemove', e => {
  if (document.pointerLockElement === cv) { yaw -= e.movementX * .0026; pitch += e.movementY * .0026; }
  else if (drag) { yaw -= (e.clientX - drag.x) * .006; pitch += (e.clientY - drag.y) * .006; drag.x = e.clientX; drag.y = e.clientY; }
  pitch = Math.max(-.25, Math.min(1.15, pitch));
});
addEventListener('mouseup', () => { mouseDown = false; drag = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) mouseDown = false; });
// touch: left side = move stick, right side = turn the camera, pink button = shoot
cv.addEventListener('touchstart', e => {
  au();
  for (const t of e.changedTouches) {
    if (!joy && t.clientX < W * .45) joy = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
    else if (!look) look = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
  e.preventDefault();
}, { passive: false });
cv.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (joy && t.identifier === joy.id) { joy.x = t.clientX; joy.y = t.clientY; }
    if (look && t.identifier === look.id) { yaw -= (t.clientX - look.x) * .008; pitch = Math.max(-.25, Math.min(1.15, pitch + (t.clientY - look.y) * .008)); look.x = t.clientX; look.y = t.clientY; }
  }
  e.preventDefault();
}, { passive: false });
const endT = e => { for (const t of e.changedTouches) { if (joy && t.identifier === joy.id) joy = null; if (look && t.identifier === look.id) look = null; } };
cv.addEventListener('touchend', endT); cv.addEventListener('touchcancel', endT);
$('fire').addEventListener('pointerdown', e => { au(); fireHeld = true; e.preventDefault(); });
for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('fire').addEventListener(n, () => { fireHeld = false; });

/* ---------------- loop ---------------- */
function update(dt) {
  now += dt;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  let mf = 0, ms = 0;
  if (!openName || openName === 'modal') {
    if (keys.w || keys.arrowup) mf += 1; if (keys.s || keys.arrowdown) mf -= 1;
    if (keys.d || keys.arrowright) ms += 1; if (keys.a || keys.arrowleft) ms -= 1;
    if (joy) { const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy); if (d > 8) { ms = dx / Math.max(d, 50); mf = -dy / Math.max(d, 50); } }
  }
  let mx = fx * mf + rx * ms, mz = fz * mf + rz * ms;
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  P.walk = ml > .1;
  const sp = 11 * (1 + .08 * (S.boots - 1));
  const nx = P.x + mx * sp * dt, nz = P.z + mz * sp * dt;
  if (walkable(nx, P.z, P.r)) P.x = nx;
  if (walkable(P.x, nz, P.r)) P.z = nz;
  if (!walkable(P.x, P.z, P.r) && !inR(hub, P.x, P.z) && !zoneAt(P.x, P.z)) { P.x = SPAWN.x; P.z = SPAWN.z; }
  P.vy -= 28 * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = 0;
  if (equipped) P.face = yaw + Math.PI; else if (P.walk) P.face = Math.atan2(mx, mz);

  // gates + pads
  let gateNear = null;
  for (const z of ZONES) { if (isOpen(z)) continue; const g = z.gate, m = 2.3; if (inR({ x0: g.x0 - m, z0: g.z0 - m, x1: g.x1 + m, z1: g.z1 + m }, P.x, P.z)) gateNear = z; }
  if (gateNear && !openName && gateShown !== gateNear) gateModal(gateNear);
  if (!gateNear) gateShown = null;
  let pad = null; for (const p of PADS) if (Math.hypot(P.x - p.x, P.z - p.z) < 3) pad = p;
  if (pad && !openName && padShown !== pad) { padShown = pad; openP(pad.id); }
  if (!pad) padShown = null;

  ensureWilds(dt);
  for (const w of [...wilds]) updWild(w, dt);
  aimInfo = equipped ? aim() : null;
  if ((mouseDown || fireHeld) && playing) shoot();
  updDarts(dt);
  S.coins += totalInc() * dt;

  nextEv -= dt;
  if (ev) { ev.t -= dt; if (ev.t <= 0) { if (ev.k === 'mega') for (const w of wilds.filter(q => q.rar === 'Secret' && !q.asleep)) removeWild(w); ev = null; } }
  else if (nextEv <= 0) {
    nextEv = 180;
    if (Math.random() < .5) ev = { k: 'gold', t: 60, name: 'Golden Hour: all zoo income x3' };
    else { ev = { k: 'mega', t: 75, name: 'Megarot Visit! A secret brainrot is in Candy Jungle' }; spawnWild(ZONES[0], 'megarot'); }
    sfx.ev(); toast(ev.name, '#ffd23a');
  }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.vy -= 25 * dt; p.m.rotation.x += dt * 8; if ((p.life -= dt) <= 0) { scene.remove(p.m); parts.splice(i, 1); } }
  for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; f.y += 1.6 * dt; if ((f.life -= dt) <= 0) floaters.splice(i, 1); }
  hitFlash = Math.max(0, hitFlash - dt);
}

const CAMP = new THREE.Vector3(), CAMT = new THREE.Vector3();
function placeCamera(dt) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const sh = equipped ? 1.5 : 0, dist = equipped ? 7 : 10.5, ty = P.y + (equipped ? 2.7 : 2.4);
  const cp = Math.cos(pitch), spp = Math.sin(pitch);
  CAMT.set(P.x + rx * sh, ty, P.z + rz * sh);
  const want = new THREE.Vector3(CAMT.x - fx * cp * dist, Math.max(.6, CAMT.y + spp * dist), CAMT.z - fz * cp * dist);
  CAMP.lerp(want, Math.min(1, dt * 14));
  camera.position.copy(CAMP);
  camera.lookAt(CAMP.x + fx * cp * 10, CAMP.y - spp * 10, CAMP.z + fz * cp * 10);
}
function poseActors() {
  playerG.position.set(P.x, P.y, P.z);
  playerG.rotation.y = P.face;
  const m = playerG.userData.m;
  m.position.y = P.walk && P.y === 0 ? Math.abs(Math.sin(now * 12)) * .16 : 0;
  m.rotation.z = P.walk ? Math.sin(now * 12) * .05 : 0;
  blasterM.visible = equipped;
  const kick = playerG.userData.kick || 0; playerG.userData.kick = Math.max(0, kick - .016);
  blasterM.position.set(-.5, 1.35, .45 - kick * 2);
  blasterM.rotation.x = -Math.max(-.6, Math.min(.6, pitch - .3)) * .6;
  for (const g of penPets) { const s = g.userData.s; g.position.y = .2 + Math.abs(Math.sin(now * 2 + g.position.x)) * .1; g.rotation.y = Math.sin(now * .6 + g.position.x) * .6; g.scale.set(s, s, s); }
  sun.position.set(P.x + 25, 50, P.z + 18); sun.target.position.set(P.x, 0, P.z);
}

let lastHud = '';
function hud() {
  const z = zoneAt(P.x, P.z);
  const zt = z ? `${z.name}  x${z.mult}` : 'Safari Hub', cash = '$' + fmt(S.coins), inc = '+$' + fmt(totalInc()) + '/s';
  let ban = '';
  if (ev) ban = `${ev.name}  ${Math.ceil(ev.t)}s`;
  else if (S.catches === 0 && !equipped) ban = TOUCH ? 'Tap slot 1 to take out your Snooze Blaster' : 'Press 1 to take out your Snooze Blaster';
  else if (S.catches < 2) ban = z ? (TOUCH ? 'Aim the crosshair at a brainrot and hold the pink button until it sleeps, then walk into it' : 'Click to lock the mouse, shoot a brainrot until it sleeps, then walk into it') : 'Cross the bridge north to Candy Jungle';
  const key = zt + cash + inc + ban;
  if (key !== lastHud) { lastHud = key; $('zone').textContent = zt; $('cash').textContent = cash; $('inc').textContent = inc; $('banner').textContent = ban; $('banner').classList.toggle('ev', !!ev); }
  $('s1').classList.toggle('on', equipped);
  $('fire').classList.toggle('show', TOUCH && equipped && playing && !openName);
  const showX = equipped && playing && !openName;
  const xh = $('xh'); xh.style.display = showX ? 'block' : 'none';
  if (showX) xh.className = (aimInfo && aimInfo.target ? 'on ' : '') + (hitFlash > 0 ? 'hit' : '');
  // world labels
  for (const w of wilds) {
    const d = Math.hypot(w.x - P.x, w.q - P.z); if (d > 24) continue;
    const f = Math.min(1, w.meter / w.need);
    label(`<b style="color:${w.gold ? '#ffd23a' : '#fff'}">${w.gold ? 'Gold ' : ''}${esc(ROT[w.id].name)}</b><i style="color:${RAR[w.rar].col}">${w.rar}</i><s><u style="width:${(f * 100).toFixed(0)}%;background:${w.asleep ? '#fff59a' : '#7ff0ff'}"></u></s>${w.asleep ? '<em>Zzz</em>' : ''}`, w.x, w.g.position.y + w.top + .5, w.q, 'tag');
  }
  for (const zq of ZONES) {
    const g = zq.gate, cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2;
    label(isOpen(zq) ? esc(zq.name) : `${esc(zq.name)}<br><span style="color:#ffd23a">$${fmt(zq.cost)}</span>`, cx, isOpen(zq) ? 2.4 : 5, cz, 'sign', 42);
  }
  for (const p of PADS) label(p.label, p.x, 2.6, p.z, 'sign', 36);
  label('Your Zoo', PENS[1].x + PENS[1].w / 2, 2.4, PENS[1].z - .6, 'sign gold', 30); label('Your Zoo', PENS[11].x + PENS[11].w / 2, 2.4, PENS[11].z - .6, 'sign gold', 30);
  PENS.forEach((p, i) => {
    const cx = p.x + p.w / 2, cz = p.z + p.h / 2;
    if (i >= 5 + S.slots) label('Locked', cx, 1.2, cz, 'small', 30);
    else if (S.zoo[i]) label('+$' + fmt(S.zoo[i].inc * incMult()) + '/s', cx, 2.6, cz, 'small green', 30);
  });
  for (const f of floaters) label(`<span style="color:${f.c};font-size:${f.size}px;opacity:${Math.min(1, f.life * 2).toFixed(2)}">${esc(f.t)}</span>`, f.x, f.y, f.z, 'float', 60);
  labelsEnd();
}
function drawJoy() {
  const j = $('joy');
  if (!joy) { j.style.display = 'none'; return; }
  const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy), k = Math.min(1, 50 / (d || 1));
  j.style.display = 'block'; j.style.left = joy.ox + 'px'; j.style.top = joy.oy + 'px';
  j.firstElementChild.style.transform = `translate(${dx * k}px,${dy * k}px)`;
}

let last = 0;
function frame(t) {
  const dt = Math.min(.05, (t - (last || t)) / 1000); last = t;
  stepFrame(dt);
  requestAnimationFrame(frame);
}
function stepFrame(dt) {
  if (modelsReady) {
    if (playing) { update(dt); buildPens(); syncPets(); placeCamera(dt); poseActors(); hud(); drawJoy(); }
    else {
      now += dt; ensureWilds(dt); for (const w of [...wilds]) updWild(w, dt);
      const a = now * .12; camera.position.set(Math.sin(a) * 26, 13, -STEP + Math.cos(a) * 26); camera.lookAt(0, 1.5, -STEP);
      sun.position.set(25, 50, -STEP + 18); sun.target.position.set(0, 0, -STEP);
    }
    for (const z of ZONES) z.barrier.visible = !isOpen(z);
  } else { camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0); }
  R3.render(scene, camera);
}
function start() {
  if (playing || !modelsReady) return;
  au(); playing = true; $('title').classList.add('hide'); document.body.classList.add('on');
  P.x = SPAWN.x; P.z = SPAWN.z; yaw = 0; pitch = .32; CAMP.set(P.x, 6, P.z + 10);
  for (const w of [...wilds]) if (Math.hypot(w.x - P.x, w.q - P.z) < 15) removeWild(w);
}
$('play').onclick = start;

/* ---------------- boot: load the Blender models ---------------- */
function loadModels() {
  const btn = $('play');
  btn.disabled = true;
  const L = new THREE.GLTFLoader();
  const onLoad = gl => {
    gl.scene.traverse(o => {
      if (!o.isMesh) return;
      const geo = o.geometry; geo.computeBoundingBox();
      const b = geo.boundingBox, sz = new THREE.Vector3(); b.getSize(sz);
      GEO[o.name] = { geo, h: b.max.y, w: sz.x, d: sz.z, cy: (b.min.y + b.max.y) / 2, r: Math.max(sz.x, sz.z, b.max.y - b.min.y) * .42 };
    });
    // the explorer + blaster
    playerG = makeModel('player'); blasterM = new THREE.Mesh(GEO.blaster.geo, MAT); blasterM.castShadow = true; playerG.add(blasterM); scene.add(playerG);
    modelsReady = true; btn.disabled = false; btn.innerHTML = '<i class="ph-fill ph-play"></i>Play';
  };
  const onErr = err => { btn.textContent = 'Could not load the 3D models'; console.error(err); };
  btn.textContent = 'Loading models';
  // the models ship inside models/brainrots.js (base64 GLB made in Blender)
  const sc = document.createElement('script'); sc.src = 'models/brainrots.js';
  sc.onload = () => {
    try {
      const bin = atob(window.BRAINROTS_GLB), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      L.parse(buf.buffer, '', onLoad, onErr);
    } catch (e) { onErr(e); }
  };
  sc.onerror = onErr; document.head.appendChild(sc);
}
window.claude?.hot?.snapshot?.(() => ({ S }));
if (location.hostname === '127.0.0.1') window.__bs = { P, get S() { return S; }, get wilds() { return wilds; }, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; }, camera, step(n) { for (let i = 0; i < n; i++) stepFrame(1 / 30); }, shoot, get equipped() { return equipped; } };
const boot = d => { load(d || {}); $('sndI').className = 'ph-fill ' + (S.snd ? 'ph-speaker-high' : 'ph-speaker-slash'); loadModels(); requestAnimationFrame(frame); };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}
