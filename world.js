// ===== 맵 데이터 → 3D 화면 · 벽 충돌 · 구역 판정 =====
// 동그란 방 / 네모난 방, 방 사이 긴 복도(폭 2), 천장, 어두운 조명(깜빡이는 전등)
const World = {
  R: 0.35,      // 캐릭터 반지름
  WALL_H: 3,    // 벽 높이 (= 천장 높이)
  CW: 1,        // 복도 폭의 절반
  FLICKER: false, // 전등 깜빡임 (밝은 집이라 끔)
  build(map) {
    const s = G.newScene('#2a2438', true);
    this.map = map;
    this.groups = { A: new THREE.Group(), B: new THREE.Group(), O: new THREE.Group() };
    s.add(this.groups.A, this.groups.B, this.groups.O);
    this.doorMesh = {}; this.objMesh = {}; this.rects = { A: [], B: [] }; this.lights = [];
    this.mat = {
      wall: new THREE.MeshLambertMaterial({ map: this.wallTex('#4a3f44', '#2c2428') }),
      wallObs: new THREE.MeshLambertMaterial({ map: this.wallTex('#3a4458', '#232a38') }),
      ceil: new THREE.MeshLambertMaterial({ color: '#1a1518', side: THREE.DoubleSide }),
      corrFloor: new THREE.MeshLambertMaterial({ map: (() => { const t = woodTexture('#3a2a20', '#1a110b', 6); t.repeat.set(1, 4); return t; })() }),
      wood: new THREE.MeshLambertMaterial({ map: woodTexture('#6a4428', '#3a2210', 4) }),
      paper: new THREE.MeshBasicMaterial({ color: '#f3ead0' }),
      poster: new THREE.MeshBasicMaterial({ color: '#ffe27a' }),
    };
    for (const t of ['A', 'B']) this.buildHouse(t);
    this.buildObs();
    return s;
  },
  // 얼룩진 벽지
  wallTex(base, dark) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, 0, 12, 256); }
    for (let i = 0; i < 18; i++) {
      const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 40;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, dark + 'aa'); gr.addColorStop(1, dark + '00');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(0,0,0,.25)'); gr.addColorStop(0.75, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  },
  box(grp, w, hh, d, mat, x, y, z, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat); m.position.set(x, y, z); m.rotation.y = ry; grp.add(m); return m;
  },

  // 방 하나: 바닥 · 천장 · 벽(복도 쪽은 뚫림) · 전등
  room(grp, rm, dirs, wallMat, floorColor, lightColor, flicker) {
    const H = this.WALL_H, cx = rm.x, cz = rm.z;
    const tex = woodTexture(floorColor, '#00000055', 8); tex.repeat.set(3, 3);
    const fmat = new THREE.MeshLambertMaterial({ map: tex });
    const round = rm.shape === 'round';
    const geo = round ? new THREE.CircleGeometry(5, 48) : new THREE.PlaneGeometry(10, 10);
    const f = new THREE.Mesh(geo, fmat); f.rotation.x = -Math.PI / 2; f.position.set(cx, 0, cz); grp.add(f);
    const c = new THREE.Mesh(geo, this.mat.ceil); c.rotation.x = Math.PI / 2; c.position.set(cx, H, cz); grp.add(c);
    // 복도가 붙는 방향(각도)
    const angs = dirs.map(([dx, dz]) => Math.atan2(dz, dx));
    if (round) {
      const half = Math.asin(this.CW / 5) + 0.01;
      const blocked = a => angs.some(b => { let d = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); return d < half; });
      const N = 64;
      for (let i = 0; i < N; i++) {
        const a = (i + 0.5) / N * Math.PI * 2;
        if (blocked(a)) continue;
        const len = 2 * 5 * Math.sin(Math.PI / N) + 0.06;
        this.box(grp, len, H, 0.2, wallMat, cx + Math.cos(a) * 5, H / 2, cz + Math.sin(a) * 5, -(a + Math.PI / 2));
      }
    } else {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const open = dirs.some(([a, b]) => a === dx && b === dz);
        const wx = cx + dx * 5, wz = cz + dz * 5, along = dx ? 'z' : 'x';
        const segs = open ? [[-5.1, -this.CW], [this.CW, 5.1]] : [[-5.1, 5.1]];
        for (const [p, q] of segs) {
          const len = q - p, mid = (p + q) / 2;
          if (along === 'x') this.box(grp, len, H, 0.2, wallMat, cx + mid, H / 2, wz);
          else this.box(grp, 0.2, H, len, wallMat, wx, H / 2, cz + mid);
        }
      }
    }
    // 전등
    const L = new THREE.PointLight(lightColor, 1.1, 12, 2); L.position.set(cx, H - 0.4, cz); grp.add(L);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: lightColor })); bulb.position.copy(L.position); grp.add(bulb);
    const cord = this.box(grp, 0.03, 0.3, 0.03, new THREE.MeshBasicMaterial({ color: '#111' }), cx, H - 0.15, cz);
    this.lights.push({ L, bulb, base: 1.1, flicker, t: Math.random() * 5 });
  },
  // 복도: p0 → p1 (축 방향), 바닥 · 천장 · 양옆 벽
  corridor(grp, p0, p1, wallMat) {
    const H = this.WALL_H, CW = this.CW;
    const dx = p1.x - p0.x, dz = p1.z - p0.z, len = Math.hypot(dx, dz), mx = (p0.x + p1.x) / 2, mz = (p0.z + p1.z) / 2;
    const alongX = Math.abs(dx) > Math.abs(dz);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? len : CW * 2, alongX ? CW * 2 : len), this.mat.corrFloor);
    fl.rotation.x = -Math.PI / 2; fl.position.set(mx, 0.005, mz); grp.add(fl);
    const ce = fl.clone(); ce.material = this.mat.ceil; ce.rotation.x = Math.PI / 2; ce.position.y = H; grp.add(ce);
    for (const sgn of [-1, 1]) {
      if (alongX) this.box(grp, len, H, 0.2, wallMat, mx, H / 2, mz + sgn * (CW + 0.1));
      else this.box(grp, 0.2, H, len, wallMat, mx + sgn * (CW + 0.1), H / 2, mz);
    }
    return { x0: Math.min(p0.x, p1.x), x1: Math.max(p0.x, p1.x), z0: Math.min(p0.z, p1.z), z1: Math.max(p0.z, p1.z), alongX };
  },

  buildHouse(t) {
    const H = this.map.houses[t], grp = this.groups[t], R = this.R;
    const FLOORS = ['#4a3424', '#3a3a2a', '#40303a', '#2f3640', '#4a4030', '#3a2a22', '#3f3530', '#2e3434'];
    const sx = t === 'A' ? -1 : 1;
    const dirsOf = {}; H.rooms.forEach(r => dirsOf[r.id] = []);
    const corr = []; // {door, p0, p1}
    for (const d of H.doors) {
      if (d.kind === 'room') {
        const a = H.rooms[d.a], b = H.rooms[d.b];
        const ux = Math.sign(b.x - a.x), uz = Math.sign(b.z - a.z);
        dirsOf[a.id].push([ux, uz]); dirsOf[b.id].push([-ux, -uz]);
        corr.push({ d, p0: { x: a.x + ux * 4.4, z: a.z + uz * 4.4 }, p1: { x: b.x - ux * 4.4, z: b.z - uz * 4.4 } });
      } else if (d.kind === 'obs') {
        const a = H.rooms[0];
        dirsOf[0].push([-sx, 0]);
        corr.push({ d, p0: { x: a.x - sx * 4.4, z: 0 }, p1: { x: sx * 4.9, z: 0 } });
      } else {
        const a = H.rooms[d.a];
        dirsOf[a.id].push([d.out.x, d.out.z]);
        corr.push({ d, p0: { x: a.x + d.out.x * 4.4, z: a.z + d.out.z * 4.4 }, p1: { x: a.x + d.out.x * 16, z: a.z + d.out.z * 16 } });
      }
    }
    H.rooms.forEach((rm, i) => {
      const flick = i > 0 && ((rm.id * 7 + rm.c * 3 + this.map.variant) % 3 === 0);
      this.room(grp, rm, dirsOf[rm.id], this.mat.wall, FLOORS[i % FLOORS.length], i === H.owner.start ? '#ff6a4a' : '#ffb870', flick);
      this.roomLabel(grp, rm);
      this.rects[t].push(rm.shape === 'round' ? { cx: rm.x, cz: rm.z, r: 5 - R } : { x0: rm.x - 5 + R, x1: rm.x + 5 - R, z0: rm.z - 5 + R, z1: rm.z + 5 - R });
    });
    for (const { d, p0, p1 } of corr) {
      const c = this.corridor(grp, p0, p1, this.mat.wall);
      const w = this.CW - R;
      const rc = c.alongX ? { x0: c.x0, x1: c.x1, z0: d.z - w, z1: d.z + w } : { x0: d.x - w, x1: d.x + w, z0: c.z0, z1: c.z1 };
      rc.door = d.kind === 'obs' ? null : d.id; rc.alongX = c.alongX; rc.mid = c.alongX ? d.x : d.z;
      this.rects[t].push(rc);
      if (d.kind === 'exit') {
        // 복도 끝의 초록 빛 = 바깥
        const g = new THREE.PointLight('#5dff8a', 0.9, 8, 2); g.position.set(p1.x - d.out.x * 1, 1.5, p1.z - d.out.z * 1); grp.add(g);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), new THREE.MeshBasicMaterial({ color: '#b8ffcc' }));
        plane.position.set(p1.x, 1.5, p1.z); plane.rotation.y = c.alongX ? -Math.PI / 2 * d.out.x : (d.out.z > 0 ? Math.PI : 0); grp.add(plane);
      }
      if (d.kind === 'obs') continue;
      // 문짝 (복도 가운데)
      const col = d.kind === 'exit' ? '#1f5a32' : d.lock && d.lock.type === 'key' ? '#6a5418' : '#5a1c1c';
      const geo = c.alongX ? new THREE.BoxGeometry(0.16, this.WALL_H - 0.4, this.CW * 2) : new THREE.BoxGeometry(this.CW * 2, this.WALL_H - 0.4, 0.16);
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col }));
      m.position.set(d.x, (this.WALL_H - 0.4) / 2, d.z);
      const label = d.kind === 'exit' ? '탈출문' : (d.lock && d.lock.type === 'key' ? '🔑 ' : '🔒 ') + d.lock.no + '번';
      const sp = textSprite(label, { scale: 0.34, bg: 'rgba(0,0,0,.7)' }); sp.position.set(d.x, this.WALL_H - 0.2, d.z);
      grp.add(m, sp);
      this.doorMesh[d.id] = { m, sp, d, t };
      if (!d.lock) this.setDoorOpen(d.id, true);
    }
    for (const o of H.objects) this.addObject(grp, o);
  },
  // 방 이름: 바닥에 희미하게
  roomLabel(grp, rm) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d'); g.font = '84px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,240,220,.35)'; g.fillText(rm.name, 256, 68);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(rm.x, 0.02, rm.z); grp.add(m);
  },

  buildObs() {
    const grp = this.groups.O, R = this.R;
    this.room(grp, { x: 0, z: 0, shape: 'square' }, [[-1, 0], [1, 0]], this.mat.wallObs, '#252c3a', '#9fc8ff', false);
    this.lights[this.lights.length - 1].base = 1.5; this.lights[this.lights.length - 1].L.intensity = 1.5;
    this.roomLabel(grp, { x: 0, z: 3.6, name: '관찰실' });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.12, this.WALL_H, 10), new THREE.MeshLambertMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.16, depthWrite: false }));
    glass.position.set(0, this.WALL_H / 2, 0); grp.add(glass);
    this.box(grp, 0.2, 0.12, 10, new THREE.MeshLambertMaterial({ color: '#555' }), 0, 0.06, 0);
    this.rects.A.push({ x0: -5 + R, x1: -R, z0: -5 + R, z1: 5 - R });
    this.rects.B.push({ x0: R, x1: 5 - R, z0: -5 + R, z1: 5 - R });
    for (const t of ['A', 'B']) for (const o of this.map.obs[t]) this.addObject(grp, o);
  },

  addObject(grp, o) {
    const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
    const box = (w, hh, d, mat, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat); m.position.y = y; g.add(m); return m; };
    if (o.kind === 'note' || o.kind === 'poster') {
      box(0.55, 0.85, 0.45, this.mat.wood, 0.425);
      const p = box(0.46, 0.03, 0.36, o.kind === 'poster' ? this.mat.poster : this.mat.paper, 0.87); p.rotation.y = 0.2;
      const sp = textSprite('📜', { bg: null, scale: 0.4 }); sp.position.y = 1.3; g.add(sp);
    } else if (o.kind === 'box') {
      box(0.85, 0.5, 0.6, this.mat.wood, 0.25);
      const lid = new THREE.Group(); lid.position.set(0, 0.5, -0.3);
      const lm = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.62), this.mat.wood); lm.position.set(0, 0.06, 0.3); lid.add(lm); g.add(lid);
      box(0.12, 0.14, 0.04, new THREE.MeshLambertMaterial({ color: '#b8902a' }), 0.42).position.z = 0.31;
      g.userData.lid = lid;
    } else if (o.kind === 'crate') {
      const C = { red: '#d94040', blue: '#3f6fd6', green: '#3fae4a', yellow: '#f0c020', purple: '#9b59b6' };
      box(0.5, 0.5, 0.5, new THREE.MeshLambertMaterial({ color: C[o.color] }), 0.25);
    } else if (o.kind === 'vent') {
      box(1.1, 0.06, 1.1, new THREE.MeshLambertMaterial({ color: '#4a5058' }), 0.03);
      for (let i = -2; i <= 2; i++) { const s = box(0.95, 0.04, 0.08, new THREE.MeshBasicMaterial({ color: '#050505' }), 0.07); s.position.z = i * 0.2; }
    }
    grp.add(g); this.objMesh[o.id] = g;
  },

  // 전등 깜빡임
  tick(dt) {
    for (const l of this.lights) {
      if (!l.flicker || !this.FLICKER) continue;
      l.t -= dt;
      if (l.t <= 0) { l.on = !l.on; l.t = l.on ? 0.4 + Math.random() * 3 : 0.04 + Math.random() * 0.25; }
      const k = l.on === false ? 0.08 : 1;
      l.L.intensity = l.base * k; l.bulb.visible = k > 0.5;
    }
  },

  setDoorOpen(id, open) {
    const dm = this.doorMesh[id]; if (!dm) return;
    dm.open = open; dm.m.visible = !open;
    if (dm.d.kind !== 'exit') dm.sp.visible = !open;
  },
  openBox(id) { const g = this.objMesh[id]; if (g && g.userData.lid) g.userData.lid.rotation.x = -1.9; },

  walkable(t, x, z) {
    for (const r of this.rects[t]) {
      if (r.r !== undefined) { if (Math.hypot(x - r.cx, z - r.cz) <= r.r) return true; continue; }
      if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
      if (r.door && !(this.doorMesh[r.door] && this.doorMesh[r.door].open) && Math.abs((r.alongX ? x : z) - r.mid) < 0.1 + this.R) continue;
      return true;
    }
    return false;
  },
  constrain(t, ox, oz, x, z) {
    if (this.walkable(t, x, z)) return { x, z };
    if (this.walkable(t, x, oz)) return { x, z: oz };
    if (this.walkable(t, ox, z)) return { x: ox, z };
    return { x: ox, z: oz };
  },
  // 어느 구역에 있나: 'obs' | 가장 가까운 방 번호 (복도는 가까운 쪽 방으로 침)
  zone(t, x, z) {
    if (Math.abs(x) < 5 && Math.abs(z) < 5) return 'obs';
    let best = 'out', bd = 16;
    for (const rm of this.map.houses[t].rooms) { const d = Math.hypot(x - rm.x, z - rm.z); if (d < bd) { bd = d; best = rm.id; } }
    return best;
  },
  inRoom(t, x, z) { const zn = this.zone(t, x, z); if (typeof zn !== 'number') return false; const rm = this.map.houses[t].rooms[zn]; return Math.abs(x - rm.x) <= 5 && Math.abs(z - rm.z) <= 5; },
  beyondExit(t, x, z) {
    const d = this.map.houses[t].doors.find(q => q.kind === 'exit');
    const along = (x - d.x) * d.out.x + (z - d.z) * d.out.z;          // 문에서 바깥쪽으로 간 거리
    const side = Math.abs((x - d.x) * d.out.z - (z - d.z) * d.out.x); // 복도 옆으로 벗어난 거리
    return along > 0.9 && along < 10 && side < this.CW + 0.2;
  },
  setView(t) { this.groups.A.visible = t === 'A'; this.groups.B.visible = t === 'B'; },
};
