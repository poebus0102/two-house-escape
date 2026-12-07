// ===== 맵 데이터 → 3D 화면 · 벽/가구 충돌 · 구역 판정 · 시야 · 집주인 길찾기 =====
const World = {
  R: 0.35,      // 캐릭터 반지름
  WALL_H: 3.2,  // 벽 높이 (= 천장 높이)
  CW: 1,        // 복도 폭의 절반
  build(map) {
    const s = G.newScene('#2a2438', true);
    this.map = map; this.HALF = Maps.HALF; this.OBS = Maps.OBS;
    this.groups = { A: new THREE.Group(), B: new THREE.Group(), O: new THREE.Group() };
    s.add(this.groups.A, this.groups.B, this.groups.O);
    this.doorMesh = {}; this.contMesh = {}; this.itemMesh = {}; this.rects = { A: [], B: [] }; this.blocks = { A: [], B: [] };
    this.uvMeshes = []; this.nav = {};
    this.mat = {
      wall: new THREE.MeshLambertMaterial({ map: this.wallTex('#e2d6c6', '#c4b4a0') }),
      wallObs: new THREE.MeshLambertMaterial({ map: this.wallTex('#cddaeb', '#a9bad0') }),
      ceil: new THREE.MeshLambertMaterial({ color: '#f1ebe2', side: THREE.DoubleSide }),
      corrFloor: new THREE.MeshLambertMaterial({ map: (() => { const t = woodTexture('#a8805c', '#7f5b3b', 6); t.repeat.set(1, 4); return t; })() }),
      wood: new THREE.MeshLambertMaterial({ map: woodTexture('#8a5a34', '#5a3a1e', 4) }),
      woodL: new THREE.MeshLambertMaterial({ map: woodTexture('#c49a6c', '#9a7450', 4) }),
      metal: new THREE.MeshLambertMaterial({ color: '#7d8590' }),
      dark: new THREE.MeshLambertMaterial({ color: '#3a3440' }),
      cloth: new THREE.MeshLambertMaterial({ color: '#7c95b8' }),
      white: new THREE.MeshLambertMaterial({ color: '#f4f1ea' }),
    };
    for (const t of ['A', 'B']) this.buildHouse(t);
    this.buildObs();
    return s;
  },
  wallTex(base, dark) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(x, 0, 12, 256); }
    g.fillStyle = dark; g.fillRect(0, 226, 256, 30); // 걸레받이
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  },
  box(grp, w, hh, d, mat, x, y, z, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat); m.position.set(x, y, z); m.rotation.y = ry; grp.add(m); return m;
  },
  texPlane(canvas, w, h, transparent = false) {
    const tex = new THREE.CanvasTexture(canvas); tex.anisotropy = 4;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent, depthWrite: !transparent }));
  },

  // 네모 방: 바닥 · 천장 · 벽(복도 쪽은 뚫림) · 전등
  room(grp, rm, dirs, wallMat, floorColor, lightColor, half) {
    const H = this.WALL_H, cx = rm.x, cz = rm.z, S = half * 2;
    const tex = woodTexture(floorColor, '#00000033', 8); tex.repeat.set(S / 3.5, S / 3.5);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshLambertMaterial({ map: tex })); f.rotation.x = -Math.PI / 2; f.position.set(cx, 0, cz); grp.add(f);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(S, S), this.mat.ceil); c.rotation.x = Math.PI / 2; c.position.set(cx, H, cz); grp.add(c);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const open = dirs.some(([a, b]) => a === dx && b === dz);
      const wz = cz + dz * half, wx = cx + dx * half;
      const segs = open ? [[-half - 0.1, -this.CW], [this.CW, half + 0.1]] : [[-half - 0.1, half + 0.1]];
      for (const [p, q] of segs) {
        const len = q - p, mid = (p + q) / 2;
        if (dz) this.box(grp, len, H, 0.2, wallMat, cx + mid, H / 2, wz); else this.box(grp, 0.2, H, len, wallMat, wx, H / 2, cz + mid);
      }
      if (open) { if (dz) this.box(grp, this.CW * 2, 0.5, 0.2, wallMat, cx, H - 0.25, wz); else this.box(grp, 0.2, 0.5, this.CW * 2, wallMat, wx, H - 0.25, cz); }
    }
    const L = new THREE.PointLight(lightColor, 1.0, half * 2.8, 1.6); L.position.set(cx, H - 0.5, cz); grp.add(L);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.25, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3d8', side: THREE.DoubleSide })); lamp.position.set(cx, H - 0.2, cz); grp.add(lamp);
  },
  corridor(grp, p0, p1, wallMat) {
    const H = this.WALL_H, CW = this.CW;
    const dx = p1.x - p0.x, dz = p1.z - p0.z, len = Math.hypot(dx, dz), mx = (p0.x + p1.x) / 2, mz = (p0.z + p1.z) / 2;
    const alongX = Math.abs(dx) > Math.abs(dz);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? len : CW * 2, alongX ? CW * 2 : len), this.mat.corrFloor);
    fl.rotation.x = -Math.PI / 2; fl.position.set(mx, 0.005, mz); grp.add(fl);
    const ce = fl.clone(); ce.material = this.mat.ceil; ce.rotation.x = Math.PI / 2; ce.position.y = H - 0.5; grp.add(ce);
    for (const sgn of [-1, 1]) {
      if (alongX) this.box(grp, len, H, 0.2, wallMat, mx, H / 2, mz + sgn * (CW + 0.1));
      else this.box(grp, 0.2, H, len, wallMat, mx + sgn * (CW + 0.1), H / 2, mz);
    }
    const L = new THREE.PointLight('#fff1dc', 0.5, 6, 2); L.position.set(mx, H - 0.7, mz); grp.add(L);
    return { x0: Math.min(p0.x, p1.x), x1: Math.max(p0.x, p1.x), z0: Math.min(p0.z, p1.z), z1: Math.max(p0.z, p1.z), alongX };
  },

  buildHouse(t) {
    const H = this.map.houses[t], grp = this.groups[t], R = this.R, HF = this.HALF;
    const FLOORS = ['#c09a70', '#b0aa88', '#b898aa', '#96a6ba', '#c4b080', '#b08a72', '#b8a090', '#8faaa8'];
    const sx = t === 'A' ? -1 : 1;
    const dirsOf = {}; H.rooms.forEach(r => dirsOf[r.id] = []);
    const corr = [], E = HF - 0.1;
    for (const d of H.doors) {
      if (d.kind === 'room') {
        const a = H.rooms[d.a], b = H.rooms[d.b], ux = Math.sign(b.x - a.x), uz = Math.sign(b.z - a.z);
        dirsOf[a.id].push([ux, uz]); dirsOf[b.id].push([-ux, -uz]);
        corr.push({ d, p0: { x: a.x + ux * E, z: a.z + uz * E }, p1: { x: b.x - ux * E, z: b.z - uz * E } });
      } else if (d.kind === 'obs') {
        const a = H.rooms[0]; dirsOf[0].push([-sx, 0]);
        // 관찰실 안쪽까지 겹치게 이어서, 들어가는 길이 끊기지 않게 함
        corr.push({ d, p0: { x: a.x - sx * E, z: 0 }, p1: { x: sx * (this.OBS - 0.6), z: 0 } });
      } else {
        const a = H.rooms[d.a]; dirsOf[a.id].push([d.out.x, d.out.z]);
        corr.push({ d, p0: { x: a.x + d.out.x * E, z: a.z + d.out.z * E }, p1: { x: a.x + d.out.x * (HF + 11), z: a.z + d.out.z * (HF + 11) } });
      }
    }
    H.rooms.forEach((rm, i) => {
      this.room(grp, rm, dirsOf[rm.id], this.mat.wall, FLOORS[i % FLOORS.length], '#fff1dc', HF);
      this.roomLabel(grp, rm);
      this.rects[t].push({ x0: rm.x - HF + R, x1: rm.x + HF - R, z0: rm.z - HF + R, z1: rm.z + HF - R, room: rm.id });
    });
    for (const { d, p0, p1 } of corr) {
      const c = this.corridor(grp, p0, p1, this.mat.wall);
      const w = this.CW - R;
      // 걷는 칸은 방 가운데까지 이어 붙여서 방과 복도 사이에 틈이 없게 함
      const ra = H.rooms[d.kind === 'obs' ? 0 : d.a], rb = d.kind === 'room' ? H.rooms[d.b] : p1;
      const ax = [ra.x, rb.x, p0.x, p1.x], az = [ra.z, rb.z, p0.z, p1.z];
      const rc = c.alongX ? { x0: Math.min(...ax), x1: Math.max(...ax), z0: d.z - w, z1: d.z + w } : { x0: d.x - w, x1: d.x + w, z0: Math.min(...az), z1: Math.max(...az) };
      rc.door = d.kind === 'obs' ? null : d.id; rc.alongX = c.alongX; rc.mid = c.alongX ? d.x : d.z; rc.obs = d.kind === 'obs';
      this.rects[t].push(rc);
      if (d.kind === 'exit') {
        const g = new THREE.PointLight('#5dff8a', 0.9, 8, 2); g.position.set(p1.x - d.out.x * 1, 1.5, p1.z - d.out.z * 1); grp.add(g);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), new THREE.MeshBasicMaterial({ color: '#b8ffcc' }));
        plane.position.set(p1.x, 1.5, p1.z); plane.rotation.y = c.alongX ? -Math.PI / 2 * d.out.x : (d.out.z > 0 ? Math.PI : 0); grp.add(plane);
      }
      if (d.kind === 'obs') continue;
      // 문짝 + 자물쇠 그림 (번호·글자 없음)
      const geo = c.alongX ? new THREE.BoxGeometry(0.16, this.WALL_H - 0.5, this.CW * 2) : new THREE.BoxGeometry(this.CW * 2, this.WALL_H - 0.5, 0.16);
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: d.kind === 'exit' ? '#3d6e4a' : '#7a5232' }));
      m.position.set(d.x, (this.WALL_H - 0.5) / 2, d.z); grp.add(m);
      const plates = [];
      if (d.locks.length) {
        const cv = this.lockCanvas(H, d.locks, d.kind === 'exit');
        for (const sgn of [-1, 1]) {
          const p = this.texPlane(cv, 1.5, 0.75 * d.locks.length);
          if (c.alongX) { p.position.set(d.x + sgn * 0.09, 1.55, d.z); p.rotation.y = sgn * Math.PI / 2; } else { p.position.set(d.x, 1.55, d.z + sgn * 0.09); p.rotation.y = sgn > 0 ? 0 : Math.PI; }
          grp.add(p); plates.push(p);
        }
      }
      this.doorMesh[d.id] = { m, plates, d, t };
      if (!d.locks.length) this.setDoorOpen(d.id, true);
    }
    // 부딪히는 가구·상자 (몸 반지름만큼 넓힘)
    this.blocks[t] = H.blocks.map(b => ({ x0: b.x0 - R, x1: b.x1 + R, z0: b.z0 - R, z1: b.z1 + R, tall: b.tall, raw: b }));
    for (const f of H.furniture) this.furniture(grp, f);
    for (const c of H.crates) { const C = Clues.COL[c.color]; this.box(grp, 0.5, 0.5, 0.5, new THREE.MeshLambertMaterial({ color: C }), c.x, 0.25, c.z); }
    for (const c of H.containers) this.container(grp, H, c);
    for (const id in H.items) { const it = H.items[id]; if (it.in === undefined && it.room !== undefined) this.item(grp, it); }
    for (const d of H.decor) this.decor(grp, H, d);
    for (const v of H.vents) this.vent(grp, v);
  },
  // 자물쇠 그림 여러 개를 세로로 이어 붙인 판
  lockCanvas(H, lockIds, exit) {
    const n = lockIds.length;
    return Clues.canvas(512, 256 * n, (g, w, hh) => {
      g.fillStyle = exit ? '#2f5a3c' : '#4a3424'; Clues.rr(g, 0, 0, w, hh, 30); g.fill();
      g.fillStyle = '#e9e0cc'; Clues.rr(g, 14, 14, w - 28, hh - 28, 22); g.fill();
      lockIds.forEach((id, i) => { g.save(); g.translate(0, i * 256); Clues.drawLock(g, w, 256, H.locks[id], H); g.restore(); });
    });
  },
  roomLabel(grp, rm) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d'); g.font = '84px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,240,220,.3)'; g.fillText(rm.name, 256, 68);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(rm.x, 0.02, rm.z); grp.add(m);
  },
  furniture(grp, f) {
    const g = new THREE.Group(); g.position.set(f.x, 0, f.z); grp.add(g);
    const B = (w, h, d, mat, x, y, z) => this.box(g, w, h, d, mat, x, y, z);
    const W = f.w, D = f.d, long = W >= D;
    if (f.kind === 'table') {
      B(W, 0.08, D, this.mat.woodL, 0, f.h - 0.04, 0);
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B(0.08, f.h - 0.08, 0.08, this.mat.wood, a * (W / 2 - 0.1), (f.h - 0.08) / 2, b * (D / 2 - 0.1));
    } else if (f.kind === 'sofa') {
      const mat = new THREE.MeshLambertMaterial({ color: ['#c46a5a', '#5a8ac4', '#6aa46a'][Math.abs(Math.round(f.x * 7 + f.z)) % 3] });
      B(W, 0.45, D, mat, 0, 0.225, 0);
      if (long) B(W, 0.5, 0.22, mat, 0, 0.6, -D / 2 + 0.11); else B(0.22, 0.5, D, mat, -W / 2 + 0.11, 0.6, 0);
      if (long) { B(0.2, 0.3, D, mat, -W / 2 + 0.1, 0.55, 0); B(0.2, 0.3, D, mat, W / 2 - 0.1, 0.55, 0); } else { B(W, 0.3, 0.2, mat, 0, 0.55, -D / 2 + 0.1); B(W, 0.3, 0.2, mat, 0, 0.55, D / 2 - 0.1); }
    } else if (f.kind === 'bed') {
      B(W, 0.35, D, this.mat.wood, 0, 0.175, 0); B(W - 0.1, 0.18, D - 0.1, this.mat.white, 0, 0.44, 0);
      B(long ? W * 0.6 : W - 0.12, 0.06, long ? D - 0.12 : D * 0.6, this.mat.cloth, long ? W * 0.18 : 0, 0.55, long ? 0 : D * 0.18);
      B(long ? 0.4 : W * 0.7, 0.12, long ? D * 0.7 : 0.4, this.mat.white, long ? -W / 2 + 0.3 : 0, 0.58, long ? 0 : -D / 2 + 0.3);
    } else if (f.kind === 'shelf') {
      B(W, f.h, D, this.mat.wood, 0, f.h / 2, 0);
      const C = ['#c44', '#47c', '#4a4', '#ca4', '#a4c', '#4aa'];
      for (let row = 0; row < 4; row++) for (let k = 0; k < 6; k++) {
        const bw = 0.12 + ((k * 7 + row * 3) % 4) * 0.03, bh = 0.3 + ((k + row) % 3) * 0.05;
        const off = (k - 2.5) / 6 * ((long ? W : D) - 0.3);
        const m = new THREE.MeshLambertMaterial({ color: C[(k + row * 2) % 6] });
        if (long) for (const s of [-1, 1]) B(bw, bh, 0.06, m, off, 0.3 + row * 0.5 + bh / 2, s * (D / 2 + 0.01));
        else for (const s of [-1, 1]) B(0.06, bh, bw, m, s * (W / 2 + 0.01), 0.3 + row * 0.5 + bh / 2, off);
      }
    } else if (f.kind === 'wardrobe') {
      B(W, f.h, D, this.mat.woodL, 0, f.h / 2, 0);
      const line = new THREE.MeshBasicMaterial({ color: '#6a4a2a' });
      if (long) for (const s of [-1, 1]) { B(0.03, f.h - 0.3, 0.02, line, 0, f.h / 2, s * (D / 2 + 0.01)); B(0.06, 0.25, 0.04, this.mat.metal, 0.12, 1.2, s * (D / 2 + 0.02)); }
      else for (const s of [-1, 1]) { B(0.02, f.h - 0.3, 0.03, line, s * (W / 2 + 0.01), f.h / 2, 0); B(0.04, 0.25, 0.06, this.mat.metal, s * (W / 2 + 0.02), 1.2, 0.12); }
    }
  },
  container(grp, H, c) {
    const g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = c.ry; grp.add(g);
    const cv = this.lockCanvas(H, c.locks, false);
    if (c.kind === 'chest') {
      this.box(g, 0.9, 0.5, 0.66, this.mat.wood, 0, 0.25, 0);
      const lid = new THREE.Group(); lid.position.set(0, 0.5, -0.33);
      const lm = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.14, 0.68), this.mat.wood); lm.position.set(0, 0.07, 0.33); lid.add(lm); g.add(lid);
      const p = this.texPlane(cv, 0.5, 0.25 * c.locks.length); p.position.set(0, 0.3, 0.335); g.add(p);
      this.contMesh[c.id] = { g, open: () => { lid.rotation.x = -1.9; } };
    } else {
      this.box(g, 0.9, 0.9, 0.66, this.mat.metal, 0, 0.45, 0);
      const door = new THREE.Group(); door.position.set(-0.42, 0, 0.34);
      const dm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.82, 0.05), new THREE.MeshLambertMaterial({ color: '#68707c' })); dm.position.set(0.42, 0.45, 0); door.add(dm);
      const p = this.texPlane(cv, 0.6, 0.3 * c.locks.length); p.position.set(0.42, 0.5, 0.03); door.add(p); g.add(door);
      this.contMesh[c.id] = { g, open: () => { door.rotation.y = -1.8; } };
    }
  },
  item(grp, it) {
    const g = new THREE.Group(); g.position.set(it.x, it.y || 0, it.z); g.rotation.y = it.ry || 0; grp.add(g);
    if (it.kind === 'key') {
      const m = new THREE.MeshLambertMaterial({ color: it.color });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 8, 16), m); ring.rotation.x = Math.PI / 2; ring.position.set(-0.1, 0.03, 0); g.add(ring);
      this.box(g, 0.2, 0.03, 0.04, m, 0.06, 0.03, 0); this.box(g, 0.03, 0.03, 0.07, m, 0.13, 0.03, 0.04);
    } else if (it.kind === 'uv') {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 10), this.mat.dark); b.rotation.z = Math.PI / 2; b.position.y = 0.05; g.add(b);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.06, 12), new THREE.MeshBasicMaterial({ color: '#c070ff' })); l.rotation.z = Math.PI / 2; l.position.set(0.17, 0.05, 0); g.add(l);
    } else {
      const cv = Clues.canvas(256, 128, (gg, w, h) => Clues.drawItem(gg, w, h, it));
      const p = this.texPlane(cv, 0.5, 0.25, true); p.rotation.x = -Math.PI / 2; p.position.y = 0.012; g.add(p);
    }
    this.itemMesh[it.id] = g;
  },
  decor(grp, H, d) {
    const [w, h] = Clues.DECOR_SIZE[d.kind];
    const cv = Clues.canvas(Math.round(w * 400), Math.round(h * 400), (g, cw, ch) => Clues.drawDecor(g, cw, ch, d, H, true));
    const isUv = d.kind === 'uvtext';
    const p = d.kind === 'clock' ? new THREE.Mesh(new THREE.CircleGeometry(w / 2, 32), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) })) : this.texPlane(cv, w, h, isUv);
    p.position.set(d.x, d.y, d.z); p.rotation.y = d.ry; grp.add(p);
    if (isUv) { p.visible = false; p.material.blending = THREE.AdditiveBlending; this.uvMeshes.push({ m: p, d }); }
  },
  vent(grp, v) {
    const g = new THREE.Group(); g.position.set(v.x, 0, v.z); grp.add(g);
    this.box(g, 1.1, 0.06, 1.1, new THREE.MeshLambertMaterial({ color: '#5a6068' }), 0, 0.03, 0);
    for (let i = -2; i <= 2; i++) this.box(g, 0.95, 0.04, 0.08, new THREE.MeshBasicMaterial({ color: '#0a0a0a' }), 0, 0.07, i * 0.2);
  },

  buildObs() {
    const grp = this.groups.O, R = this.R, O = this.OBS;
    this.room(grp, { x: 0, z: 0 }, [[-1, 0], [1, 0]], this.mat.wallObs, '#8a97b0', '#e8f2ff', O);
    this.roomLabel(grp, { x: 0, z: 3.2, name: '관찰실' });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.12, this.WALL_H, O * 2), new THREE.MeshLambertMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.16, depthWrite: false }));
    glass.position.set(0, this.WALL_H / 2, 0); grp.add(glass);
    this.box(grp, 0.2, 0.12, O * 2, new THREE.MeshLambertMaterial({ color: '#555' }), 0, 0.06, 0);
    this.rects.A.push({ x0: -O + R, x1: -R, z0: -O + R, z1: O - R, obs: true });
    this.rects.B.push({ x0: R, x1: O - R, z0: -O + R, z1: O - R, obs: true });
  },

  // ---------- 상태 바꾸기 ----------
  setDoorOpen(id, open) { const dm = this.doorMesh[id]; if (!dm) return; dm.open = open; dm.m.visible = !open; dm.plates.forEach(p => p.visible = !open); this.navDirty = true; },
  openContainer(id) { const c = this.contMesh[id]; if (c && !c.opened) { c.opened = true; c.open(); } },
  removeItem(id) { const g = this.itemMesh[id]; if (g) { g.parent.remove(g); delete this.itemMesh[id]; } },
  // 보라 불빛: 켜면 가까운 곳의 숨은 글씨가 보임
  showUV(on, pos, team) {
    for (const u of this.uvMeshes) u.m.visible = on && u.m.parent === this.groups[team] && Math.hypot(u.d.x - pos.x, u.d.z - pos.z) < 7;
  },

  // ---------- 충돌 ----------
  inRect(r, x, z) { return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1; },
  doorClosedAt(r, x, z, pad) { return r.door && !(this.doorMesh[r.door] && this.doorMesh[r.door].open) && Math.abs((r.alongX ? x : z) - r.mid) < pad; },
  walkable(t, x, z) {
    for (const b of this.blocks[t]) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return false;
    for (const r of this.rects[t]) {
      if (!this.inRect(r, x, z)) continue;
      if (this.doorClosedAt(r, x, z, 0.1 + this.R)) continue;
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
  zone(t, x, z) {
    if (Math.abs(x) < this.OBS && Math.abs(z) < this.OBS) return 'obs';
    let best = 'out', bd = 1e9;
    for (const rm of this.map.houses[t].rooms) { const d = Math.max(Math.abs(x - rm.x), Math.abs(z - rm.z)); if (d < bd) { bd = d; best = rm.id; } }
    return best;
  },
  beyondExit(t, x, z) {
    const d = this.map.houses[t].doors.find(q => q.kind === 'exit');
    const along = (x - d.x) * d.out.x + (z - d.z) * d.out.z;
    const side = Math.abs((x - d.x) * d.out.z - (z - d.z) * d.out.x);
    return along > 0.9 && along < 12 && side < this.CW + 0.2;
  },
  setView(t) { this.groups.A.visible = t === 'A'; this.groups.B.visible = t === 'B'; },

  // ---------- 시야: 두 점 사이가 트여 있나 (벽 · 키 큰 가구 · 닫힌 문이 가림) ----------
  clearLine(t, x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.3));
    const raw = this.blocks[t];
    for (let i = 1; i < n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
      let floor = false;
      for (const r of this.rects[t]) { if (r.obs) continue; if (x >= r.x0 - 0.36 && x <= r.x1 + 0.36 && z >= r.z0 - 0.36 && z <= r.z1 + 0.36) { if (this.doorClosedAt(r, x, z, 0.2)) return false; floor = true; } }
      if (!floor) return false;
      for (const b of raw) if (b.tall && x > b.raw.x0 && x < b.raw.x1 && z > b.raw.z0 && z < b.raw.z1) return false;
    }
    return true;
  },

  // ---------- 집주인 길찾기 (0.5칸 격자 + A*) ----------
  navGrid(t) {
    if (this.nav[t]) return this.nav[t];
    const H = this.map.houses[t], cell = 0.5, pad = 0.45;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const r of this.rects[t]) { if (r.obs) continue; x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1); z0 = Math.min(z0, r.z0); z1 = Math.max(z1, r.z1); }
    x0 -= 1; z0 -= 1; const W = Math.ceil((x1 - x0) / cell) + 2, D = Math.ceil((z1 - z0) / cell) + 2;
    const free = new Uint8Array(W * D), door = new Int16Array(W * D).fill(-1), doorIds = [];
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
      if (Math.abs(x) < this.OBS + 1.2 && Math.abs(z) < 2) continue; // 관찰실 문 앞까지만
      let ok = false, dr = null;
      for (const r of this.rects[t]) { if (r.obs || !(x >= r.x0 - 0.05 && x <= r.x1 + 0.05 && z >= r.z0 - 0.05 && z <= r.z1 + 0.05)) continue; ok = true; if (r.door && Math.abs((r.alongX ? x : z) - r.mid) < 0.5) dr = r.door; }
      if (!ok) continue;
      if (this.blocks[t].some(b => x > b.raw.x0 - pad && x < b.raw.x1 + pad && z > b.raw.z0 - pad && z < b.raw.z1 + pad)) continue;
      free[j * W + i] = 1;
      if (dr) { let k = doorIds.indexOf(dr); if (k < 0) { k = doorIds.length; doorIds.push(dr); } door[j * W + i] = k; }
    }
    return (this.nav[t] = { x0, z0, W, D, cell, free, door, doorIds });
  },
  navPass(N, k) { if (!N.free[k]) return false; const d = N.door[k]; return d < 0 || !!(this.doorMesh[N.doorIds[d]] && this.doorMesh[N.doorIds[d]].open); },
  navCell(N, x, z) { return [Math.floor((x - N.x0) / N.cell), Math.floor((z - N.z0) / N.cell)]; },
  // 가장 가까운 갈 수 있는 칸
  navSnap(N, x, z) {
    const [ci, cj] = this.navCell(N, x, z);
    for (let rad = 0; rad < 8; rad++) for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== rad) continue;
      const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= N.W || j >= N.D) continue;
      if (this.navPass(N, j * N.W + i)) return j * N.W + i;
    }
    return -1;
  },
  findPath(t, fx, fz, tx, tz) {
    const N = this.navGrid(t), s = this.navSnap(N, fx, fz), e = this.navSnap(N, tx, tz);
    if (s < 0 || e < 0) return null;
    const W = N.W, size = W * N.D;
    const g = this.navG && this.navG.length === size ? this.navG : (this.navG = new Float32Array(size));
    const from = this.navFrom && this.navFrom.length === size ? this.navFrom : (this.navFrom = new Int32Array(size));
    const stamp = this.navStamp && this.navStamp.length === size ? this.navStamp : (this.navStamp = new Int32Array(size));
    const run = (this.navRun = (this.navRun || 0) + 1);
    const ei = e % W, ej = (e / W) | 0;
    const hfn = k => { const i = k % W, j = (k / W) | 0; const dx = Math.abs(i - ei), dz = Math.abs(j - ej); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    // 작은 우선순위 큐
    const heap = [], push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (; ;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top[1]; };
    stamp[s] = run; g[s] = 0; from[s] = -1; push(s, hfn(s));
    let found = false, guard = 0;
    while (heap.length && guard++ < 60000) {
      const k = pop(); if (k === e) { found = true; break; }
      const i = k % W, j = (k / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= N.D) continue;
        const nk = nj * W + ni; if (!this.navPass(N, nk)) continue;
        if (di && dj && (!this.navPass(N, j * W + ni) || !this.navPass(N, nj * W + i))) continue; // 모서리 끼임 방지
        const ng = g[k] + (di && dj ? 1.414 : 1);
        if (stamp[nk] === run && ng >= g[nk]) continue;
        stamp[nk] = run; g[nk] = ng; from[nk] = k; push(nk, ng + hfn(nk));
      }
    }
    if (!found) return null;
    const cells = []; for (let k = e; k >= 0; k = from[k]) cells.push(k);
    cells.reverse();
    const pt = k => ({ x: N.x0 + (k % W + 0.5) * N.cell, z: N.z0 + (((k / W) | 0) + 0.5) * N.cell });
    // 줄이기: 곧게 갈 수 있는 칸은 건너뜀
    const out = []; let a = 0;
    while (a < cells.length - 1) {
      let b = Math.min(cells.length - 1, a + 40);
      while (b > a + 1 && !this.navStraight(N, cells[a], cells[b])) b--;
      out.push(pt(cells[b])); a = b;
    }
    out.push({ x: tx, z: tz });
    return out;
  },
  navStraight(N, a, b) {
    const W = N.W, ai = a % W, aj = (a / W) | 0, bi = b % W, bj = (b / W) | 0;
    const n = Math.max(Math.abs(bi - ai), Math.abs(bj - aj)) * 2;
    for (let s = 1; s < n; s++) {
      const fi = ai + (bi - ai) * s / n, fj = aj + (bj - aj) * s / n;
      for (const [oi, oj] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) { const k = Math.round(fj + oj) * W + Math.round(fi + oi); if (!this.navPass(N, k)) return false; }
    }
    return true;
  },
};
