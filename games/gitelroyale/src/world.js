// העולם: קופסאות התנגשות מתוך layout.json, קו ראייה, קרני ירי וניווט (A*) לבוטים
export class World {
  constructor(layout) {
    this.layout = layout;
    this.W = layout.width; this.D = layout.depth;
    this.boxes = layout.items.map(it => ({
      type: it.type,
      minX: it.x - it.w / 2, maxX: it.x + it.w / 2,
      minZ: it.z - it.d / 2, maxZ: it.z + it.d / 2,
      minY: it.y, maxY: it.y + it.h
    }));
    this.buildNav();
  }

  // ---------- תנועה עם התנגשות (גליל אנכי מול קופסאות) ----------
  // pos = {x,y,z} של כפות הרגליים; מחזיר true אם עומדים על משהו
  move(pos, vel, dt, r, h) {
    const step = 0.35;
    // ציר X
    pos.x += vel.x * dt;
    for (const b of this.boxes) {
      if (b.maxY <= pos.y + step || b.minY >= pos.y + h) continue;
      if (pos.z + r <= b.minZ || pos.z - r >= b.maxZ) continue;
      if (pos.x + r > b.minX && pos.x - r < b.maxX) {
        if (vel.x > 0 || pos.x < (b.minX + b.maxX) / 2) pos.x = b.minX - r; else pos.x = b.maxX + r;
      }
    }
    // ציר Z
    pos.z += vel.z * dt;
    for (const b of this.boxes) {
      if (b.maxY <= pos.y + step || b.minY >= pos.y + h) continue;
      if (pos.x + r <= b.minX || pos.x - r >= b.maxX) continue;
      if (pos.z + r > b.minZ && pos.z - r < b.maxZ) {
        if (vel.z > 0 || pos.z < (b.minZ + b.maxZ) / 2) pos.z = b.minZ - r; else pos.z = b.maxZ + r;
      }
    }
    // ציר Y: רצפה ותקרה
    const floor = this.floorAt(pos.x, pos.z, r * 0.8, pos.y + step);
    const ny = pos.y + vel.y * dt;
    let grounded = false;
    if (ny <= floor) { pos.y = floor; if (vel.y < 0) vel.y = 0; grounded = true; }
    else {
      const ceil = this.ceilAt(pos.x, pos.z, r * 0.8, pos.y + h);
      if (ny + h > ceil) { pos.y = Math.max(floor, ceil - h); vel.y = Math.min(0, vel.y); }
      else pos.y = ny;
    }
    return grounded;
  }
  floorAt(x, z, r, maxTop) {
    let f = 0;
    for (const b of this.boxes) {
      if (b.maxY > maxTop || b.maxY <= f) continue;
      if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) f = b.maxY;
    }
    return f;
  }
  ceilAt(x, z, r, headY) {
    let c = Infinity;
    for (const b of this.boxes) {
      if (b.minY < headY - 0.05 || b.minY >= c) continue;
      if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) c = b.minY;
    }
    return c;
  }

  // ---------- קרן מול קופסאות (שיטת slabs) ----------
  // מחזיר {t, normal} של הפגיעה הראשונה, או null. dir מנורמל. maxT מרחק מקסימלי
  ray(o, dir, maxT = 300) {
    let best = maxT, bn = null;
    for (const b of this.boxes) {
      let t0 = 0, t1 = best, nAxis = -1, nSign = 0;
      const mins = [b.minX, b.minY, b.minZ], maxs = [b.maxX, b.maxY, b.maxZ];
      const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z];
      let hit = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(dd[a]) < 1e-9) {
          if (oo[a] < mins[a] || oo[a] > maxs[a]) { hit = false; break; }
          continue;
        }
        let ta = (mins[a] - oo[a]) / dd[a], tb = (maxs[a] - oo[a]) / dd[a], s = -1;
        if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
        if (ta > t0) { t0 = ta; nAxis = a; nSign = s; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) { hit = false; break; }
      }
      if (hit && t0 < best && nAxis >= 0) {
        best = t0;
        bn = [0, 0, 0]; bn[nAxis] = nSign;
      }
    }
    // הקרקע
    if (dir.y < -1e-6) {
      const tg = -o.y / dir.y;
      if (tg > 0 && tg < best) { best = tg; bn = [0, 1, 0]; }
    }
    return bn ? { t: best, normal: bn } : null;
  }
  // יש קו ראייה בין שתי נקודות?
  los(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const L = Math.hypot(dx, dy, dz);
    if (L < 1e-3) return true;
    const hit = this.ray(a, { x: dx / L, y: dy / L, z: dz / L }, L);
    return !hit || hit.t >= L - 0.05;
  }

  // ---------- ניווט ----------
  buildNav() {
    const W = this.W, D = this.D, C = 1;
    this.nw = W / C; this.nd = D / C; this.cell = C;
    this.grid = new Uint8Array(this.nw * this.nd);
    const R = 0.45;
    for (let j = 0; j < this.nd; j++) for (let i = 0; i < this.nw; i++) {
      const x0 = -W / 2 + i * C, z0 = -D / 2 + j * C;
      let blocked = 0;
      for (const b of this.boxes) {
        if (b.minY > 1.6 || b.maxY < 0.3) continue;
        if (x0 + C + R > b.minX && x0 - R < b.maxX && z0 + C + R > b.minZ && z0 - R < b.maxZ) { blocked = 1; break; }
      }
      this.grid[j * this.nw + i] = blocked;
    }
  }
  toCell(x, z) {
    return [Math.max(0, Math.min(this.nw - 1, Math.floor((x + this.W / 2) / this.cell))),
            Math.max(0, Math.min(this.nd - 1, Math.floor((z + this.D / 2) / this.cell)))];
  }
  cellCenter(i, j) { return { x: -this.W / 2 + (i + 0.5) * this.cell, z: -this.D / 2 + (j + 0.5) * this.cell }; }
  free(i, j) { return i >= 0 && j >= 0 && i < this.nw && j < this.nd && !this.grid[j * this.nw + i]; }
  nearestFree(x, z) {
    const [ci, cj] = this.toCell(x, z);
    for (let r = 0; r < 20; r++)
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        if (this.free(ci + di, cj + dj)) return this.cellCenter(ci + di, cj + dj);
      }
    return { x, z };
  }
  // קו ישר על הרשת (לקיצור מסלול)
  walkLine(a, b) {
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 0.4);
    for (let k = 1; k < n; k++) {
      const t = k / n, [i, j] = this.toCell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      if (!this.free(i, j)) return false;
    }
    return true;
  }
  path(from, to) {
    const s = this.nearestFree(from.x, from.z), g = this.nearestFree(to.x, to.z);
    const [si, sj] = this.toCell(s.x, s.z), [gi, gj] = this.toCell(g.x, g.z);
    const nw = this.nw, N = nw * this.nd;
    const gS = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = [[0, sj * nw + si]];
    gS[sj * nw + si] = 0;
    const goal = gj * nw + gi;
    const hf = (i, j) => { const dx = Math.abs(i - gi), dj = Math.abs(j - gj); return Math.max(dx, dj) + 0.414 * Math.min(dx, dj); };
    let guard = 0;
    while (open.length && guard++ < 20000) {
      // תור עדיפויות פשוט (ערימה בינארית)
      const cur = heapPop(open)[1];
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const ci = cur % nw, cj = (cur / nw) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (!this.free(ni, nj)) continue;
        if (di && dj && (!this.free(ci + di, cj) || !this.free(ci, cj + dj))) continue;
        const k = nj * nw + ni, ng = gS[cur] + (di && dj ? 1.414 : 1);
        if (ng < gS[k]) { gS[k] = ng; came[k] = cur; heapPush(open, [ng + hf(ni, nj), k]); }
      }
    }
    if (came[goal] < 0 && goal !== sj * nw + si) return null;
    const pts = [];
    for (let k = goal; k >= 0; k = came[k]) { pts.push(this.cellCenter(k % nw, (k / nw) | 0)); if (k === sj * nw + si) break; }
    pts.reverse();
    // קיצור: מדלגים על נקודות כשיש קו ישר
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.walkLine(pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
}

function heapPush(h, v) {
  h.push(v); let i = h.length - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
}
function heapPop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    h[0] = last; let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1; let m = i;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (r < h.length && h[r][0] < h[m][0]) m = r;
      if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m;
    }
  }
  return top;
}
