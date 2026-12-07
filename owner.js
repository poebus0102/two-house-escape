// ===== 집주인 AI (방장 컴퓨터에서만 계산하고, 위치를 모두에게 보냄) =====
// 순찰 → 플레이어를 보면 추격 → 놓치면 마지막 위치 수색 → 다시 순찰
// 관찰실·환풍구에는 들어가지 못하고, 그 안의 플레이어는 보지 못한다.
class Owner {
  constructor(team, house, mult = 1) {
    this.t = team; this.H = house;
    const st = house.rooms[house.owner.start];
    this.x = st.x; this.z = st.z; this.ry = 0;
    this.speed = house.owner.speed * mult; this.chaseSpeed = house.owner.chase * mult; this.vision = house.owner.vision;
    this.mode = 'sleep'; this.timer = Owner.WAKE; this.path = []; this.target = -1; this.last = null; this.repath = 0;
    this.adj = {};
    house.rooms.forEach(r => this.adj[r.id] = []);
    // 복도: 방 입구 → 복도 가운데(문) → 다음 방 입구
    house.doors.filter(d => d.kind === 'room').forEach(d => {
      const a = house.rooms[d.a], b = house.rooms[d.b], ux = Math.sign(b.x - a.x), uz = Math.sign(b.z - a.z);
      const ma = { x: a.x + ux * 4.3, z: a.z + uz * 4.3 }, mid = { x: d.x, z: d.z }, mb = { x: b.x - ux * 4.3, z: b.z - uz * 4.3 };
      this.adj[d.a].push({ to: d.b, pts: [ma, mid, mb], id: d.id }); this.adj[d.b].push({ to: d.a, pts: [mb, mid, ma], id: d.id });
    });
  }
  room() { const z = World.zone(this.t, this.x, this.z); return typeof z === 'number' ? z : this.H.owner.start; }
  // 방 번호 → 방 번호 길 (문 가운데를 거쳐 감)
  pathTo(toRoom, fx, fz) {
    const from = this.room(); const prev = { [from]: null }; const q = [from];
    while (q.length) { const c = q.shift(); if (c === toRoom) break; for (const e of this.adj[c]) if (!(e.to in prev)) { prev[e.to] = { c, e }; q.push(e.to); } }
    const pts = [];
    let c = toRoom; while (prev[c]) { pts.unshift(...prev[c].e.pts); c = prev[c].c; }
    pts.push({ x: fx, z: fz });
    this.path = pts;
  }
  adjOpen(a, b) { return this.adj[a] && this.adj[a].some(e => e.to === b && World.doorMesh[e.id] && World.doorMesh[e.id].open); }
  canSee(p) {
    if (p.hidden || typeof p.zone !== 'number') return false;
    const d = Math.hypot(p.x - this.x, p.z - this.z); if (d > this.vision) return false;
    const my = this.room();
    return p.zone === my || this.adjOpen(my, p.zone);
  }
  move(tx, tz, sp, dt) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.15) return true;
    const st = Math.min(d, sp * dt); this.x += dx / d * st; this.z += dz / d * st;
    let dr = Math.atan2(dx, dz) - this.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); this.ry += dr * Math.min(1, dt * 10);
    return false;
  }
  followPath(sp, dt) {
    if (!this.path.length) return true;
    if (this.move(this.path[0].x, this.path[0].z, sp, dt)) this.path.shift();
    return !this.path.length;
  }
  // 틀린 비밀번호 소리를 들으면 그 문으로 감
  hear(x, z) {
    if (this.mode === 'chase' || this.mode === 'sleep') return;
    const zn = World.zone(this.t, x, z); if (typeof zn !== 'number') return;
    this.mode = 'goto'; this.pathTo(zn, x, z);
  }
  // 쫓던 사람이 눈앞에서 환풍구에 들어가면 그 앞에서 잠시 기다림
  onVent(i, x, z) {
    if (this.mode === 'chase' && this.target === i && Math.hypot(x - this.x, z - this.z) < 4) { this.mode = 'wait'; this.timer = 8; this.wx = x; this.wz = z; }
  }
  // players: [{i, x, z, zone, hidden}] 이 집에서 살아 있는 사람. 잡힌 사람 번호 목록을 돌려줌
  update(dt, players) {
    if (this.mode === 'sleep') { this.timer -= dt; if (this.timer <= 0 && !Owner.calm) this.mode = 'patrol'; return []; }
    let seen = null, bd = 1e9;
    for (const p of players) if (this.canSee(p)) { const d = Math.hypot(p.x - this.x, p.z - this.z); if (d < bd) { bd = d; seen = p; } }
    if (seen && this.mode !== 'wait') { if (this.mode !== 'chase') this.repath = 0; this.mode = 'chase'; this.target = seen.i; this.last = { x: seen.x, z: seen.z, zone: seen.zone }; this.lost = 0; }
    if (seen && this.mode === 'wait' && seen.i === this.target) { this.mode = 'chase'; this.last = { x: seen.x, z: seen.z, zone: seen.zone }; }

    switch (this.mode) {
      case 'chase': {
        const tp = players.find(p => p.i === this.target);
        const vis = tp && this.canSee(tp);
        if (vis && tp.zone === this.room()) { this.path = []; this.move(tp.x, tp.z, this.chaseSpeed, dt); }
        else {
          if (!vis) this.lost += dt;
          this.repath -= dt;
          if (this.repath <= 0 || !this.path.length) { this.pathTo(this.last.zone, this.last.x, this.last.z); this.repath = 0.4; }
          const done = this.followPath(this.chaseSpeed, dt);
          if (!vis && (done || this.lost > 4)) { this.mode = 'search'; this.timer = 3; }
        }
        break;
      }
      case 'wait': this.timer -= dt; if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; } break;
      case 'search': this.timer -= dt; this.ry += dt * 2.2; if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; } break;
      case 'goto': if (this.followPath(this.speed * 1.2, dt)) { this.mode = 'search'; this.timer = 3; } break;
      default: // patrol
        if (!this.path.length) {
          this.idle = (this.idle || 0) - dt;
          if (this.idle <= 0) {
            const rooms = this.H.rooms.map(r => r.id).filter(id => id !== this.room());
            const to = rooms.length ? rooms[Math.floor(Math.random() * rooms.length)] : this.room();
            const rm = this.H.rooms[to];
            this.pathTo(to, rm.x + (Math.random() - 0.5) * 5, rm.z + (Math.random() - 0.5) * 5);
            this.idle = 1.2;
          }
        } else this.followPath(this.speed, dt);
    }
    const caught = [];
    for (const p of players) if (!p.hidden && typeof p.zone === 'number' && Math.hypot(p.x - this.x, p.z - this.z) < 0.85) caught.push(p.i);
    return caught;
  }
}

Owner.WAKE = 300; // 집주인이 깨어나는 시간(초) = 5분
Owner.calm = typeof location !== 'undefined' && /[?&]calm=1/.test(location.search); // 시험용: 집주인이 안 깨어남
