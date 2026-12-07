// 맵을 위에서 내려다본 그림 (소개 홈페이지용). Maps.generate 결과를 캔버스에 그린다.
const MapView = (function () {
  const CRATE = { red: '#e04848', blue: '#4878e0', green: '#48c060', yellow: '#e8d040', purple: '#a060e0' };
  const HOUSE = { A: { fill: '#22324d', edge: '#5a86c8' }, B: { fill: '#3a2547', edge: '#a874c8' } };
  const FONT = 'Jua, Malgun Gothic, sans-serif';

  function draw(cv, stage, variant, showObjs, maxH) {
    const m = Maps.generate(stage, variant);
    const ctx = cv.getContext('2d');
    let minX = -8, maxX = 8, minZ = -8, maxZ = 8;
    for (const r of [...m.houses.A.rooms, ...m.houses.B.rooms]) { minX = Math.min(minX, r.x - 6); maxX = Math.max(maxX, r.x + 6); minZ = Math.min(minZ, r.z - 6); maxZ = Math.max(maxZ, r.z + 6); }
    for (const t of ['A', 'B']) { const e = m.houses[t].doors.find(d => d.kind === 'exit'); const ex = e.x + e.out.x * 7, ez = e.z + e.out.z * 7; minX = Math.min(minX, ex - 2); maxX = Math.max(maxX, ex + 2); minZ = Math.min(minZ, ez - 2); maxZ = Math.max(maxZ, ez + 2); }
    minX -= 3; maxX += 3;
    const W = cv.clientWidth, sc = Math.min(W / (maxX - minX), maxH / (maxZ - minZ), 30);
    const H = (maxZ - minZ) * sc, dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ox = (W - (maxX - minX) * sc) / 2;
    const X = x => ox + (x - minX) * sc, Z = z => (z - minZ) * sc;
    ctx.clearRect(0, 0, W, H);
    ctx.textAlign = 'center';

    const corr = (x0, z0, x1, z1, col) => {
      const v = x0 === x1;
      ctx.fillStyle = col;
      ctx.fillRect(X(Math.min(x0, x1) - (v ? 1 : 0)), Z(Math.min(z0, z1) - (v ? 0 : 1)), (Math.abs(x1 - x0) + (v ? 2 : 0)) * sc, (Math.abs(z1 - z0) + (v ? 0 : 2)) * sc);
    };

    for (const t of ['A', 'B']) {
      const h = m.houses[t], c = HOUSE[t], sx = t === 'A' ? -1 : 1;
      for (const d of h.doors) {
        if (d.kind === 'room') { const a = h.rooms[d.a], b = h.rooms[d.b]; corr(a.x, a.z, b.x, b.z, c.fill); }
        if (d.kind === 'obs') corr(sx * 5, 0, h.rooms[0].x, 0, c.fill);
        if (d.kind === 'exit') { const r = h.rooms[d.a]; corr(r.x, r.z, d.x + d.out.x * 7, d.z + d.out.z * 7, '#1f4a30'); }
      }
      for (const r of h.rooms) {
        const own = r.id === h.owner.start;
        ctx.fillStyle = c.fill; ctx.strokeStyle = own ? '#ff4060' : c.edge; ctx.lineWidth = own ? 3 : 1.5;
        ctx.beginPath();
        if (r.shape === 'round') ctx.arc(X(r.x), Z(r.z), 5 * sc, 0, Math.PI * 2); else ctx.rect(X(r.x - 5), Z(r.z - 5), 10 * sc, 10 * sc);
        ctx.fill(); ctx.stroke();
        ctx.font = `${Math.max(11, sc * 0.9)}px ${FONT}`;
        ctx.fillStyle = '#e8e2f5'; ctx.fillText(r.name, X(r.x), Z(r.z - 3.4));
        if (r.id === 0) { ctx.fillStyle = '#9ff'; ctx.fillText('시작', X(r.x), Z(r.z + 4.3)); }
        if (own) { ctx.fillStyle = '#ff6078'; ctx.fillText('집주인', X(r.x), Z(r.z + 4.3)); }
      }
      const e = h.doors.find(d => d.kind === 'exit');
      ctx.fillStyle = '#40d070'; ctx.font = `${Math.max(12, sc)}px ${FONT}`;
      ctx.fillText('출구', X(e.x + e.out.x * 5.5), Z(e.z + e.out.z * 5.5) + 5);
    }

    ctx.fillStyle = '#183848'; ctx.strokeStyle = '#4aa0c8'; ctx.lineWidth = 1.5;
    ctx.fillRect(X(-5), Z(-5), 10 * sc, 10 * sc); ctx.strokeRect(X(-5), Z(-5), 10 * sc, 10 * sc);
    ctx.strokeStyle = '#60d0ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(X(0), Z(-5)); ctx.lineTo(X(0), Z(5)); ctx.stroke();
    ctx.fillStyle = '#bfe8ff'; ctx.font = `${Math.max(11, sc * 0.9)}px ${FONT}`;
    ctx.fillText('관찰실', X(0), Z(-5) - 6);
    ctx.fillStyle = '#8fb8ff'; ctx.fillText('A집', X(-3), Z(5) + 16);
    ctx.fillStyle = '#d8a8ff'; ctx.fillText('B집', X(3), Z(5) + 16);

    if (showObjs) {
      for (const t of ['A', 'B']) for (const o of m.houses[t].objects.concat(m.obs[t])) {
        const px = X(o.x), pz = Z(o.z), s = Math.max(4, sc * 0.45);
        if (o.kind === 'crate') { ctx.fillStyle = CRATE[o.color] || '#888'; ctx.fillRect(px - s / 2, pz - s / 2, s, s); }
        else if (o.kind === 'box') { ctx.fillStyle = '#a0703a'; ctx.fillRect(px - s * 0.7, pz - s / 2, s * 1.4, s); }
        else if (o.kind === 'vent') {
          ctx.strokeStyle = '#9aa0a8'; ctx.lineWidth = 2; ctx.strokeRect(px - s, pz - s, s * 2, s * 2);
          ctx.beginPath(); for (let i = -1; i <= 1; i++) { ctx.moveTo(px - s, pz + i * s * 0.6); ctx.lineTo(px + s, pz + i * s * 0.6); } ctx.stroke();
        } else { ctx.fillStyle = '#f2ecd8'; ctx.fillRect(px - s * 0.4, pz - s * 0.5, s * 0.8, s); }
      }
    }

    for (const t of ['A', 'B']) for (const d of m.houses[t].doors) {
      if (d.kind === 'obs') continue;
      const L = d.lock, col = d.kind === 'exit' ? '#40d070' : !L ? '#888' : L.type === 'key' ? '#e0a030' : '#b07cf0';
      const len = 2.4 * sc, th = Math.max(4, sc * 0.35);
      ctx.fillStyle = col;
      if (d.axis === 'x') ctx.fillRect(X(d.x) - th / 2, Z(d.z) - len / 2, th, len); else ctx.fillRect(X(d.x) - len / 2, Z(d.z) - th / 2, len, th);
    }
    return m;
  }

  // 단계별 난이도 요약 (5개 맵을 모두 보고 계산)
  function stats(stage) {
    const tf = new Set(); let locks = 0, cross = 0;
    const NAMES = { same: '그대로', rev: '거꾸로', plus: '더하기', minus: '빼기', revplus: '거꾸로+더하기' };
    let m;
    for (let v = 0; v < 5; v++) {
      m = Maps.generate(stage, v);
      for (const t of ['A', 'B']) for (const d of m.houses[t].doors) if (d.lock) {
        locks++;
        if (d.lock.clue && d.lock.clue.kind === 'cross') { cross++; tf.add(d.lock.clue.tf.k); }
      }
    }
    return {
      rooms: m.houses.A.rooms.length, digits: m.digits, speed: m.houses.A.owner.speed,
      locks: Math.round(locks / 10), cross: Math.round(cross / 10),
      tf: ['same', 'rev', 'plus', 'minus', 'revplus'].filter(k => tf.has(k)).map(k => NAMES[k]),
    };
  }

  return { draw, stats };
})();
