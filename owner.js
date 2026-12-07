// ===== 집주인 AI (방장 컴퓨터에서만 계산하고, 위치를 모두에게 보냄) =====
// 순찰 → 앞에 보이면 추격 → 놓치면 마지막 위치 수색 → 다시 순찰
// 벽·키 큰 가구·닫힌 문 뒤는 못 본다. 앞쪽(약 140도)만 보고, 아주 가까우면 뒤도 느낀다.
// 관찰실·환풍구에는 들어가지 못하고, 그 안의 플레이어는 보지 못한다.
class Owner {
  constructor(team, house, mult = 1) {
    this.t = team; this.H = house;
    const st = house.rooms[house.owner.start];
    this.x = st.x; this.z = st.z; this.ry = 0;
    this.speed = house.owner.speed * mult; this.chaseSpeed = house.owner.chase * mult; this.vision = house.owner.vision;
    this.mode = 'sleep'; this.timer = Owner.WAKE; this.path = []; this.target = -1; this.last = null; this.repath = 0; this.lookT = 0; this.seenCache = {};
  }
  room() { const z = World.zone(this.t, this.x, this.z); return typeof z === 'number' ? z : this.H.owner.start; }
  goTo(x, z) { this.path = World.findPath(this.t, this.x, this.z, x, z) || []; }
  canSee(p) {
    if (p.hidden || typeof p.zone !== 'number') return false;
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    if (d > this.vision) return false;
    if (d > 2.2) { // 가까우면 뒤에 있어도 알아챔
      let a = Math.atan2(dx, dz) - this.ry; a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > 1.22) return false;
    }
    return World.clearLine(this.t, this.x, this.z, p.x, p.z);
  }
  move(tx, tz, sp, dt) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.2) return true;
    const st = Math.min(d, sp * dt);
    const nx = this.x + dx / d * st, nz = this.z + dz / d * st;
    // 가구에 끼지 않게 (못 가는 곳이면 축 하나만 움직임)
    if (World.walkable(this.t, nx, nz)) { this.x = nx; this.z = nz; }
    else if (World.walkable(this.t, nx, this.z)) this.x = nx;
    else if (World.walkable(this.t, this.x, nz)) this.z = nz;
    else { this.x = nx; this.z = nz; }
    let dr = Math.atan2(dx, dz) - this.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); this.ry += dr * Math.min(1, dt * 8);
    return false;
  }
  followPath(sp, dt) {
    if (!this.path.length) return true;
    if (this.move(this.path[0].x, this.path[0].z, sp, dt)) this.path.shift();
    return !this.path.length;
  }
  hear(x, z) {
    if (this.mode === 'chase' || this.mode === 'sleep') return;
    this.mode = 'goto'; this.goTo(x, z);
  }
  onVent(i, x, z) {
    if (this.mode === 'chase' && this.target === i && Math.hypot(x - this.x, z - this.z) < 5) { this.mode = 'wait'; this.timer = 8; }
  }
  // players: [{i, x, z, zone, hidden}] 이 집에서 살아 있는 사람. 잡힌 사람 번호 목록을 돌려줌
  update(dt, players) {
    if (this.mode === 'sleep') { this.timer -= dt; if (this.timer <= 0 && !Owner.calm) this.mode = 'patrol'; return []; }
    // 시야 검사는 0.1초마다
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = 0.1; this.seenCache = {}; for (const p of players) this.seenCache[p.i] = this.canSee(p); }
    let seen = null, bd = 1e9;
    for (const p of players) if (this.seenCache[p.i]) { const d = Math.hypot(p.x - this.x, p.z - this.z); if (d < bd) { bd = d; seen = p; } }
    if (seen && this.mode !== 'wait') { if (this.mode !== 'chase') this.repath = 0; this.mode = 'chase'; this.target = seen.i; this.last = { x: seen.x, z: seen.z }; this.lost = 0; }
    if (seen && this.mode === 'wait' && seen.i === this.target) { this.mode = 'chase'; this.last = { x: seen.x, z: seen.z }; }

    switch (this.mode) {
      case 'chase': {
        const tp = players.find(p => p.i === this.target);
        const vis = tp && this.seenCache[tp.i];
        if (vis) this.last = { x: tp.x, z: tp.z };
        if (vis && Math.hypot(tp.x - this.x, tp.z - this.z) < 3 && World.clearLine(this.t, this.x, this.z, tp.x, tp.z)) { this.path = []; this.move(tp.x, tp.z, this.chaseSpeed, dt); }
        else {
          if (!vis) this.lost += dt;
          this.repath -= dt;
          if (this.repath <= 0 || !this.path.length) { this.goTo(this.last.x, this.last.z); this.repath = 0.5; }
          const done = this.followPath(this.chaseSpeed, dt);
          if (!vis && (done || this.lost > 4)) { this.mode = 'search'; this.timer = 3; }
        }
        break;
      }
      case 'wait': this.timer -= dt; if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; } break;
      case 'search': this.timer -= dt; this.ry += dt * 2.2; if (this.timer <= 0) { this.mode = 'patrol'; this.path = []; } break;
      case 'goto': if (this.followPath(this.speed * 1.25, dt)) { this.mode = 'search'; this.timer = 3; } break;
      default: // patrol: 아무 방이나 골라 그 방 안 아무 곳으로
        if (!this.path.length) {
          this.idle = (this.idle || 0) - dt;
          if (this.idle <= 0) {
            const rooms = this.H.rooms.filter(r => r.id !== this.room());
            const rm = rooms.length ? rooms[Math.floor(Math.random() * rooms.length)] : this.H.rooms[this.room()];
            this.goTo(rm.x + (Math.random() - 0.5) * 9, rm.z + (Math.random() - 0.5) * 9);
            this.idle = 1.5;
          }
        } else this.followPath(this.speed, dt);
    }
    const caught = [];
    for (const p of players) if (!p.hidden && typeof p.zone === 'number' && Math.hypot(p.x - this.x, p.z - this.z) < 0.9) caught.push(p.i);
    return caught;
  }
}

Owner.WAKE = 300; // 집주인이 깨어나는 시간(초) = 5분
Owner.calm = typeof location !== 'undefined' && /[?&]calm=1/.test(location.search); // 시험용: 집주인이 안 깨어남
