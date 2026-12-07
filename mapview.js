// 맵을 위에서 내려다본 그림 (소개 홈페이지용). Maps.generate 결과를 캔버스에 그린다.
// 퍼즐 답은 보여 주지 않고, 방·가구·문·상자·환풍구만 그린다.
const MapView = (function () {
  const HOUSE = { A: { fill: '#22324d', edge: '#5a86c8' }, B: { fill: '#3a2547', edge: '#a874c8' } };
  const FONT = 'Jua, Malgun Gothic, sans-serif';

  function draw(cv, stage, variant, showObjs, maxH) {
    const m = Maps.generate(stage, variant), HF = Maps.HALF, O = Maps.OBS;
    const ctx = cv.getContext('2d');
    let minX = -O - 2, maxX = O + 2, minZ = -O - 2, maxZ = O + 2;
    for (const r of [...m.houses.A.rooms, ...m.houses.B.rooms]) { minX = Math.min(minX, r.x - HF - 1); maxX = Math.max(maxX, r.x + HF + 1); minZ = Math.min(minZ, r.z - HF - 1); maxZ = Math.max(maxZ, r.z + HF + 1); }
    for (const t of ['A', 'B']) { const e = m.houses[t].doors.find(d => d.kind === 'exit'); const ex = e.x + e.out.x * 7, ez = e.z + e.out.z * 7; minX = Math.min(minX, ex - 2); maxX = Math.max(maxX, ex + 2); minZ = Math.min(minZ, ez - 2); maxZ = Math.max(maxZ, ez + 2); }
    const W = cv.clientWidth, sc = Math.min(W / (maxX - minX), maxH / (maxZ - minZ), 24);
    const H = (maxZ - minZ) * sc, dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ox = (W - (maxX - minX) * sc) / 2;
    const X = x => ox + (x - minX) * sc, Z = z => (z - minZ) * sc;
    ctx.clearRect(0, 0, W, H);
    ctx.textAlign = 'center';
    const corr = (x0, z0, x1, z1, col) => {
      const v = Math.abs(x0 - x1) < 0.01;
      ctx.fillStyle = col;
      ctx.fillRect(X(Math.min(x0, x1) - (v ? 1 : 0)), Z(Math.min(z0, z1) - (v ? 0 : 1)), (Math.abs(x1 - x0) + (v ? 2 : 0)) * sc, (Math.abs(z1 - z0) + (v ? 0 : 2)) * sc);
    };
    for (const t of ['A', 'B']) {
      const h = m.houses[t], c = HOUSE[t], sx = t === 'A' ? -1 : 1;
      for (const d of h.doors) {
        if (d.kind === 'room') { const a = h.rooms[d.a], b = h.rooms[d.b]; corr(a.x, a.z, b.x, b.z, c.fill); }
        if (d.kind === 'obs') corr(sx * O, 0, h.rooms[0].x, 0, c.fill);
        if (d.kind === 'exit') { const r = h.rooms[d.a]; corr(r.x, r.z, d.x + d.out.x * 7, d.z + d.out.z * 7, '#1f4a30'); }
      }
      for (const r of h.rooms) {
        const own = r.id === h.owner.start;
        ctx.fillStyle = c.fill; ctx.strokeStyle = own ? '#ff4060' : c.edge; ctx.lineWidth = own ? 3 : 1.5;
        ctx.fillRect(X(r.x - HF), Z(r.z - HF), HF * 2 * sc, HF * 2 * sc); ctx.strokeRect(X(r.x - HF), Z(r.z - HF), HF * 2 * sc, HF * 2 * sc);
        ctx.font = `${Math.max(11, sc * 0.9)}px ${FONT}`;
        ctx.fillStyle = '#e8e2f5'; ctx.fillText(r.name, X(r.x), Z(r.z) + 4);
        if (r.id === 0) { ctx.fillStyle = '#9ff'; ctx.fillText('시작', X(r.x), Z(r.z + HF - 0.8)); }
        if (own) { ctx.fillStyle = '#ff6078'; ctx.fillText('집주인', X(r.x), Z(r.z + HF - 0.8)); }
      }
      const e = h.doors.find(d => d.kind === 'exit');
      ctx.fillStyle = '#40d070'; ctx.font = `${Math.max(12, sc)}px ${FONT}`;
      ctx.fillText('출구', X(e.x + e.out.x * 5.5), Z(e.z + e.out.z * 5.5) + 5);
      if (showObjs) {
        for (const f of h.furniture) { ctx.fillStyle = f.tall ? '#8a6a4a' : '#5e4a3a'; ctx.fillRect(X(f.x - f.w / 2), Z(f.z - f.d / 2), f.w * sc, f.d * sc); }
        for (const b of h.containers) { const s = Math.max(5, sc * 0.8); ctx.fillStyle = b.kind === 'safe' ? '#9aa4b0' : '#c08a4a'; ctx.fillRect(X(b.x) - s / 2, Z(b.z) - s / 2, s, s); }
        for (const v of h.vents) {
          const px = X(v.x), pz = Z(v.z), s = Math.max(4, sc * 0.5);
          ctx.strokeStyle = '#9aa0a8'; ctx.lineWidth = 2; ctx.strokeRect(px - s, pz - s, s * 2, s * 2);
          ctx.beginPath(); for (let i = -1; i <= 1; i++) { ctx.moveTo(px - s, pz + i * s * 0.6); ctx.lineTo(px + s, pz + i * s * 0.6); } ctx.stroke();
        }
      }
    }
    ctx.fillStyle = '#183848'; ctx.strokeStyle = '#4aa0c8'; ctx.lineWidth = 1.5;
    ctx.fillRect(X(-O), Z(-O), O * 2 * sc, O * 2 * sc); ctx.strokeRect(X(-O), Z(-O), O * 2 * sc, O * 2 * sc);
    ctx.strokeStyle = '#60d0ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(X(0), Z(-O)); ctx.lineTo(X(0), Z(O)); ctx.stroke();
    ctx.fillStyle = '#bfe8ff'; ctx.font = `${Math.max(11, sc * 0.9)}px ${FONT}`;
    ctx.fillText('관찰실', X(0), Z(-O) - 6);
    for (const t of ['A', 'B']) for (const d of m.houses[t].doors) {
      if (d.kind === 'obs') continue;
      const cross = d.locks.some(l => m.houses[t].locks[l].kind === 'cross');
      const col = d.kind === 'exit' ? '#40d070' : cross ? '#b07cf0' : '#e0a030';
      const len = 2.4 * sc, th = Math.max(4, sc * 0.35);
      ctx.fillStyle = col;
      if (d.axis === 'x') ctx.fillRect(X(d.x) - th / 2, Z(d.z) - len / 2, th, len); else ctx.fillRect(X(d.x) - len / 2, Z(d.z) - th / 2, len, th);
    }
    return m;
  }

  // 단계별 난이도 요약 (5개 맵 평균)
  function stats(stage) {
    let locks = 0, cross = 0, decoy = 0, m;
    for (let v = 0; v < 5; v++) {
      m = Maps.generate(stage, v);
      for (const t of ['A', 'B']) {
        const H = m.houses[t];
        for (const id in H.locks) { locks++; if (H.locks[id].kind === 'cross') cross++; }
        decoy += H.decor.filter(d => d.decoy).length + Object.values(H.items).filter(i => i.decoy).length + (H.crates.some(c => c.decoy) ? 1 : 0);
      }
    }
    return { rooms: m.houses.A.rooms.length, digits: m.digits, speed: m.houses.A.owner.speed, locks: Math.round(locks / 10), cross: Math.round(cross / 10), decoy: Math.round(decoy / 10) };
  }
  return { draw, stats };
})();
