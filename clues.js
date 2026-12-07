// ===== 단서 그림 (벽 그림 · 물건 · 자물쇠 그림) =====
// 게임 안 3D 벽 그림과, E로 살펴볼 때 크게 보이는 그림이 같은 함수로 그려진다. 글자 설명은 넣지 않는다.
const Clues = (function () {
  const COL = { red: '#d94040', blue: '#3f6fd6', green: '#3fae4a', yellow: '#f0c020', purple: '#9b59b6' };
  const col = c => COL[c] || c;
  const FONT = 'Jua, Malgun Gothic, sans-serif';
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function frame(g, w, h, wood = '#7a5230', inner = '#f6efe0') {
    g.fillStyle = wood; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, w, h * 0.04);
    g.fillStyle = inner; const p = Math.round(Math.min(w, h) * 0.07); g.fillRect(p, p, w - p * 2, h - p * 2);
    return p;
  }

  // 문 기호 (상대 집 카드와 문을 이어 주는 그림)
  function sym(g, name, cx, cy, s, color = '#2a2440') {
    g.save(); g.translate(cx, cy); g.fillStyle = color; g.strokeStyle = color; g.lineWidth = s * 0.16; g.lineJoin = 'round';
    g.beginPath();
    switch (name) {
      case 'diamond': g.moveTo(0, -s); g.lineTo(s * 0.7, 0); g.lineTo(0, s); g.lineTo(-s * 0.7, 0); g.closePath(); g.fill(); break;
      case 'moon': g.save(); g.beginPath(); g.arc(0, 0, s * 0.85, 0, Math.PI * 2); g.clip(); g.beginPath(); g.arc(0, 0, s * 0.85, 0, Math.PI * 2); g.arc(s * 0.42, -s * 0.18, s * 0.68, 0, Math.PI * 2); g.fill('evenodd'); g.restore(); break;
      case 'plus': g.fillRect(-s * 0.25, -s * 0.85, s * 0.5, s * 1.7); g.fillRect(-s * 0.85, -s * 0.25, s * 1.7, s * 0.5); break;
      case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? s * 0.42 : s; g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } g.closePath(); g.fill(); break;
      case 'tri': g.moveTo(0, -s * 0.9); g.lineTo(s * 0.9, s * 0.7); g.lineTo(-s * 0.9, s * 0.7); g.closePath(); g.fill(); break;
      case 'heart': g.moveTo(0, s * 0.85); g.bezierCurveTo(-s * 1.2, -s * 0.1, -s * 0.6, -s * 1.1, 0, -s * 0.4); g.bezierCurveTo(s * 0.6, -s * 1.1, s * 1.2, -s * 0.1, 0, s * 0.85); g.fill(); break;
      case 'hex': for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(Math.cos(a) * s * 0.9, Math.sin(a) * s * 0.9); } g.closePath(); g.fill(); break;
      case 'drop': g.moveTo(0, -s); g.bezierCurveTo(s * 0.9, 0, s * 0.8, s * 0.9, 0, s * 0.9); g.bezierCurveTo(-s * 0.8, s * 0.9, -s * 0.9, 0, 0, -s); g.fill(); break;
      case 'ring': g.arc(0, 0, s * 0.75, 0, Math.PI * 2); g.lineWidth = s * 0.3; g.stroke(); break;
      case 'bolt': g.moveTo(s * 0.2, -s); g.lineTo(-s * 0.6, s * 0.1); g.lineTo(0, s * 0.1); g.lineTo(-s * 0.2, s); g.lineTo(s * 0.6, -s * 0.1); g.lineTo(0, -s * 0.1); g.closePath(); g.fill(); break;
    }
    g.restore();
  }
  function mark(g, name, cx, cy, s, color) {
    g.save(); g.strokeStyle = color; g.lineWidth = s * 0.22; g.beginPath();
    if (name === 'circle') g.arc(cx, cy, s, 0, Math.PI * 2);
    else if (name === 'square') g.rect(cx - s, cy - s, s * 2, s * 2);
    else { g.moveTo(cx, cy - s); g.lineTo(cx + s, cy + s * 0.8); g.lineTo(cx - s, cy + s * 0.8); g.closePath(); }
    g.stroke(); g.restore();
  }
  // 기호 해독표의 기호 하나 (3x3 점을 잇는 선)
  function glyph(g, segs, cx, cy, s, color = '#2a2440') {
    const P = i => [cx + (i % 3 - 1) * s, cy + (((i / 3) | 0) - 1) * s];
    g.save(); g.strokeStyle = color; g.lineWidth = s * 0.28; g.lineCap = 'round';
    g.beginPath(); for (const [a, b] of segs) { const p = P(a), q = P(b); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); } g.stroke(); g.restore();
  }
  function clockFace(g, cx, cy, R, rim, hour, minute = 0) {
    g.fillStyle = rim; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbf8f0'; g.beginPath(); g.arc(cx, cy, R * 0.84, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a2440';
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.arc(cx + Math.sin(a) * R * 0.7, cy - Math.cos(a) * R * 0.7, R * (i % 3 ? 0.03 : 0.06), 0, Math.PI * 2); g.fill(); }
    if (hour === null) return;
    const ha = ((hour % 12) + minute / 60) * Math.PI / 6, ma = minute * Math.PI / 30;
    g.strokeStyle = '#2a2440'; g.lineCap = 'round';
    g.lineWidth = R * 0.11; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(ha) * R * 0.42, cy - Math.cos(ha) * R * 0.42); g.stroke();
    g.lineWidth = R * 0.06; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(ma) * R * 0.66, cy - Math.cos(ma) * R * 0.66); g.stroke();
    g.beginPath(); g.arc(cx, cy, R * 0.06, 0, Math.PI * 2); g.fill();
  }
  function digitsRow(g, ds, cx, cy, s, color = '#2a2440') {
    g.fillStyle = color; g.font = `${s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const gap = s * 0.85; ds.forEach((d, i) => g.fillText(String(d), cx + (i - (ds.length - 1) / 2) * gap, cy));
  }
  function arrow(g, x0, y0, x1, y1, w, color) {
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    const a = Math.atan2(y1 - y0, x1 - x0), L = w * 2.6;
    g.beginPath(); g.moveTo(x1 + Math.cos(a) * L * 0.5, y1 + Math.sin(a) * L * 0.5); g.lineTo(x1 - Math.cos(a - 0.6) * L, y1 - Math.sin(a - 0.6) * L); g.lineTo(x1 - Math.cos(a + 0.6) * L, y1 - Math.sin(a + 0.6) * L); g.closePath(); g.fill();
  }

  // ---------- 벽 그림 ----------
  // 크기 비율: 그림을 그릴 캔버스 가로·세로 (3D 판 크기도 이 비율)
  const DECOR_SIZE = { art: [1.1, 0.8], clock: [0.7, 0.7], cipher: [1.3, 0.9], map: [1.0, 1.0], sizes: [1.1, 0.8], uvtext: [1.2, 0.5], strip: [1.1, 0.4] };
  function drawDecor(g, w, h, d, house, uvOn = true) {
    g.clearRect(0, 0, w, h);
    const R = rng(d.seed || 7);
    if (d.kind === 'art') {
      const p = frame(g, w, h, '#6b4a2c', '#cfe3f0');
      const sky = g.createLinearGradient(0, p, 0, h - p); sky.addColorStop(0, '#9fd0f0'); sky.addColorStop(1, '#e8f4e0'); g.fillStyle = sky; g.fillRect(p, p, w - 2 * p, h - 2 * p);
      g.fillStyle = '#ffd86a'; g.beginPath(); g.arc(p + (w - 2 * p) * (0.2 + R() * 0.6), p + (h - 2 * p) * 0.28, h * 0.08, 0, Math.PI * 2); g.fill();
      for (let k = 0; k < 3; k++) {
        g.fillStyle = ['#6fae6a', '#4f9a5a', '#3f7f4a'][k]; g.beginPath(); g.moveTo(p, h - p);
        for (let x = 0; x <= 10; x++) g.lineTo(p + (w - 2 * p) * x / 10, h - p - (h - 2 * p) * (0.18 + 0.1 * k + 0.12 * Math.sin(x * (0.6 + R()) + k * 2 + R() * 3)));
        g.lineTo(w - p, h - p); g.closePath(); g.fill();
      }
    } else if (d.kind === 'clock') {
      clockFace(g, w / 2, h / 2, Math.min(w, h) * 0.48, col(d.rim), d.hour, 0);
    } else if (d.kind === 'cipher') {
      const p = frame(g, w, h, '#4a3a5a', '#f2ead6');
      const gl = house.cipher.glyphs, cw = (w - 2 * p) / 5, ch = (h - 2 * p) / 2;
      for (let i = 0; i < 10; i++) {
        const cx = p + cw * (i % 5 + 0.5), cy = p + ch * ((i / 5 | 0) + 0.5);
        g.strokeStyle = 'rgba(80,60,40,.25)'; g.lineWidth = 2; g.strokeRect(p + cw * (i % 5) + 3, p + ch * (i / 5 | 0) + 3, cw - 6, ch - 6);
        glyph(g, gl[i], cx, cy - ch * 0.12, Math.min(cw, ch) * 0.16);
        g.fillStyle = '#8a3a2a'; g.font = `${ch * 0.26}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i), cx, cy + ch * 0.3);
      }
    } else if (d.kind === 'strip') {
      const p = frame(g, w, h, '#555a66', '#e8e4da');
      const gl = house.cipher.glyphs, n = d.digits.length, cw = (w - 2 * p) / n;
      d.digits.forEach((dg, i) => glyph(g, gl[dg], p + cw * (i + 0.5), h / 2, Math.min(cw, h - 2 * p) * 0.3));
    } else if (d.kind === 'map') {
      const p = frame(g, w, h, '#5c4630', '#efe3c4');
      const cs = (Math.min(w, h) - 2 * p) / 4.6, ox = w / 2 - cs * 1.5, oy = h / 2 - cs * 1.5;
      g.fillStyle = 'rgba(90,70,40,.35)';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(ox + i * cs, oy + j * cs, cs * 0.08, 0, Math.PI * 2); g.fill(); }
      // 위쪽 화살표 (북쪽)
      arrow(g, w - p - cs * 0.35, p + cs * 0.9, w - p - cs * 0.35, p + cs * 0.25, cs * 0.07, '#8a3a2a');
      let [x, y] = d.start; const pts = [[x, y]];
      for (const mv of d.moves) { const m = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }[mv]; x += m[0]; y += m[1]; pts.push([x, y]); }
      g.strokeStyle = '#b8473a'; g.lineWidth = cs * 0.1; g.setLineDash([cs * 0.18, cs * 0.12]); g.lineCap = 'round';
      g.beginPath(); pts.forEach(([a, b], i) => { const X = ox + a * cs, Y = oy + b * cs; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#2a2440'; g.beginPath(); g.arc(ox + pts[0][0] * cs, oy + pts[0][1] * cs, cs * 0.2, 0, Math.PI * 2); g.fill();
      const e = pts[pts.length - 1]; sym(g, 'star', ox + e[0] * cs, oy + e[1] * cs, cs * 0.3, '#d9a400');
    } else if (d.kind === 'sizes') {
      const p = frame(g, w, h, '#6b4a2c', '#f3efe6');
      const n = d.balls.length, slot = (w - 2 * p) / n, order = [...d.balls.keys()];
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      order.forEach((bi, i) => {
        const b = d.balls[bi], cx = p + slot * (i + 0.5), cy = p + (h - 2 * p) * (0.32 + R() * 0.12), rad = slot * 0.36 * b.s;
        g.strokeStyle = '#9a8f80'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy + rad); g.quadraticCurveTo(cx + 8, h - p - 20, cx - 4, h - p - 6); g.stroke();
        g.fillStyle = col(b.c); g.beginPath(); g.ellipse(cx, cy, rad * 0.86, rad, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(cx - rad * 0.3, cy - rad * 0.35, rad * 0.18, rad * 0.26, -0.5, 0, Math.PI * 2); g.fill();
      });
    } else if (d.kind === 'uvtext') {
      if (!uvOn) return;
      g.shadowColor = '#d27bff'; g.shadowBlur = h * 0.12;
      digitsRow(g, d.digits, w / 2 + h * 0.25, h / 2, Math.min(h * 0.62, (w - h * 0.8) / (d.digits.length * 0.85 + 0.3)), '#e8b4ff');
      mark(g, d.mark, h * 0.32, h / 2, h * 0.16, '#e8b4ff');
      g.shadowBlur = 0;
    }
  }

  // ---------- 가방 속 물건 ----------
  function drawItem(g, w, h, it) {
    g.clearRect(0, 0, w, h);
    if (it.kind === 'key') {
      const c = it.color, cy = h / 2;
      g.fillStyle = c; g.strokeStyle = '#3a2a10'; g.lineWidth = h * 0.03;
      g.beginPath(); g.arc(w * 0.28, cy, h * 0.2, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(w * 0.28, cy, h * 0.08, 0, Math.PI * 2); g.fill();
      g.fillStyle = c; g.fillRect(w * 0.42, cy - h * 0.05, w * 0.42, h * 0.1); g.fillRect(w * 0.7, cy, w * 0.05, h * 0.16); g.fillRect(w * 0.79, cy, w * 0.05, h * 0.12);
    } else if (it.kind === 'uv') {
      g.fillStyle = '#4a4a58'; rr(g, w * 0.15, h * 0.38, w * 0.55, h * 0.24, h * 0.06); g.fill();
      g.fillStyle = '#62627a'; rr(g, w * 0.62, h * 0.3, w * 0.18, h * 0.4, h * 0.05); g.fill();
      g.fillStyle = '#c070ff'; g.beginPath(); g.ellipse(w * 0.8, h / 2, w * 0.03, h * 0.17, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(192,112,255,.25)'; g.beginPath(); g.moveTo(w * 0.8, h * 0.33); g.lineTo(w, h * 0.12); g.lineTo(w, h * 0.88); g.lineTo(w * 0.8, h * 0.67); g.fill();
    } else if (it.kind === 'card') {
      const p = h * 0.06;
      g.fillStyle = '#fffaf0'; rr(g, p, p, w - 2 * p, h - 2 * p, h * 0.06); g.fill(); g.strokeStyle = '#b89a6a'; g.lineWidth = h * 0.02; g.stroke();
      sym(g, it.sym, w * 0.2, h / 2, h * 0.22, '#2a2440');
      g.strokeStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.moveTo(w * 0.36, h * 0.2); g.lineTo(w * 0.36, h * 0.8); g.stroke();
      digitsRow(g, it.digits, w * 0.67, h / 2, Math.min(h * 0.4, (w * 0.56) / it.digits.length / 0.85));
    } else if (it.kind === 'piece') {
      // 찢어진 종이: 전체 칸 중 내 칸만 숫자가 보이고, 찢어진 가장자리
      const n = it.digits.length, cw = w / (n + 0.4), x0 = cw * 0.2 + it.from * cw, x1 = cw * 0.2 + it.to * cw, top = h * 0.2, bot = h * 0.8;
      const R = rng(it.from * 31 + it.to * 7 + n);
      const edge = (x, dir) => { const pts = []; for (let k = 0; k <= 8; k++) pts.push([x + (it.from === 0 && dir < 0 || it.to === n && dir > 0 ? 0 : (R() - 0.5) * cw * 0.25), top + (bot - top) * k / 8]); return pts; };
      const L = edge(x0, -1), Rt = edge(x1, 1);
      g.fillStyle = it.paper; g.strokeStyle = 'rgba(80,60,30,.5)'; g.lineWidth = 2;
      g.beginPath(); L.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); Rt.slice().reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#2a2440'; g.font = `${(bot - top) * 0.55}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = it.from; i < it.to; i++) g.fillText(String(it.digits[i]), cw * 0.2 + (i + 0.5) * cw, (top + bot) / 2);
    }
  }

  // ---------- 자물쇠 그림 (자물쇠 창 위, 문·상자 앞면) ----------
  function drawLock(g, w, h, L, house) {
    const G = L.glyph, cy = h / 2;
    g.clearRect(0, 0, w, h);
    if (G.count) {
      const n = G.count.length, s = Math.min(h * 0.55, w / n * 0.6);
      G.count.forEach((c, i) => { const cx = w / 2 + (i - (n - 1) / 2) * s * 1.5; g.fillStyle = col(c); g.fillRect(cx - s / 2, cy - s / 2, s, s); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(cx - s / 2, cy - s / 2, s, s); g.strokeStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(cx - s / 2, cy - s / 2); g.lineTo(cx + s / 2, cy + s / 2); g.moveTo(cx + s / 2, cy - s / 2); g.lineTo(cx - s / 2, cy + s / 2); g.stroke(); });
    } else if (G.clocks) {
      const n = G.clocks.length, R = Math.min(h * 0.36, w / n * 0.38);
      G.clocks.forEach((c, i) => clockFace(g, w / 2 + (i - (n - 1) / 2) * R * 2.5, cy, R, col(c), null));
    } else if (G.cipher) {
      const n = G.cipher.length, s = Math.min(h * 0.2, w / n * 0.18);
      g.fillStyle = '#efe8d8'; rr(g, w / 2 - n * s * 2.3 / 2 - s, cy - s * 2, n * s * 2.3 + s * 2, s * 4, s * 0.5); g.fill();
      G.cipher.forEach((dg, i) => glyph(g, house.cipher.glyphs[dg], w / 2 + (i - (n - 1) / 2) * s * 2.3, cy, s));
    } else if (G.torn) {
      const s = h * 0.36;
      g.fillStyle = G.torn; g.strokeStyle = 'rgba(80,60,30,.6)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(w / 2 - s * 1.3, cy - s); g.lineTo(w / 2 + s * 0.1, cy - s); g.lineTo(w / 2 - s * 0.15, cy - s * 0.5); g.lineTo(w / 2 + s * 0.2, cy); g.lineTo(w / 2 - s * 0.1, cy + s * 0.5); g.lineTo(w / 2 + s * 0.15, cy + s); g.lineTo(w / 2 - s * 1.3, cy + s); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(w / 2 + s * 0.45, cy - s); g.lineTo(w / 2 + s * 1.5, cy - s); g.lineTo(w / 2 + s * 1.5, cy + s); g.lineTo(w / 2 + s * 0.5, cy + s); g.lineTo(w / 2 + s * 0.25, cy + s * 0.5); g.lineTo(w / 2 + s * 0.55, cy); g.lineTo(w / 2 + s * 0.3, cy - s * 0.5); g.closePath(); g.fill(); g.stroke();
    } else if (G.uv) {
      const s = h * 0.3;
      g.fillStyle = '#efe0ff'; g.strokeStyle = '#8a3ad0'; g.lineWidth = s * 0.14;
      g.beginPath(); g.moveTo(w / 2 - s * 1.6, cy); g.quadraticCurveTo(w / 2, cy - s * 1.4, w / 2 + s * 1.6, cy); g.quadraticCurveTo(w / 2, cy + s * 1.4, w / 2 - s * 1.6, cy); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#8a3ad0'; g.beginPath(); g.arc(w / 2, cy, s * 0.5, 0, Math.PI * 2); g.fill();
      mark(g, G.uv, w / 2 + s * 2.6, cy, s * 0.5, '#8a3ad0');
    } else if (G.compass) {
      const s = h * 0.38;
      g.fillStyle = '#f2ead6'; g.beginPath(); g.arc(w / 2, cy, s * 1.15, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#5c4630'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#b8473a'; g.beginPath(); g.moveTo(w / 2, cy - s); g.lineTo(w / 2 + s * 0.25, cy); g.lineTo(w / 2 - s * 0.25, cy); g.fill();
      g.fillStyle = '#5c4630'; g.beginPath(); g.moveTo(w / 2, cy + s); g.lineTo(w / 2 + s * 0.25, cy); g.lineTo(w / 2 - s * 0.25, cy); g.fill();
      g.beginPath(); g.moveTo(w / 2 - s, cy); g.lineTo(w / 2, cy - s * 0.2); g.lineTo(w / 2, cy + s * 0.2); g.fill(); g.beginPath(); g.moveTo(w / 2 + s, cy); g.lineTo(w / 2, cy - s * 0.2); g.lineTo(w / 2, cy + s * 0.2); g.fill();
    } else if (G.sizes) {
      const n = G.sizes, s = h * 0.12;
      for (let i = 0; i < n; i++) { g.fillStyle = '#9a8f80'; g.beginPath(); g.arc(w / 2 + (i - (n - 1) / 2) * s * 3.2, cy, s * (0.5 + i * 0.4), 0, Math.PI * 2); g.fill(); }
    } else if (G.key) {
      const s = h * 0.36;
      g.fillStyle = G.key; g.beginPath(); g.arc(w / 2, cy, s, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(w / 2, cy - s * 0.2, s * 0.25, 0, Math.PI * 2); g.fill(); g.fillRect(w / 2 - s * 0.1, cy - s * 0.2, s * 0.2, s * 0.6);
    } else if (G.sym) {
      // 문 기호 + 숫자 바꾸는 규칙 (예시 그림)
      const s = h * 0.3;
      g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(h * 0.5, cy, s * 1.35, 0, Math.PI * 2); g.fill();
      sym(g, G.sym, h * 0.5, cy, s, '#2a2440');
      tfPicture(g, h * 1.1, 0, w - h * 1.1, h, G.tf);
    }
  }
  // 예: 1 2 3 → 3 2 1 (거꾸로), 2 → 5 / 8 → 1 (+3)
  function tfPicture(g, x, y, w, h, tf) {
    const rows = [];
    const ap = (d) => (window.Maps || globalThis.Maps).applyTf(tf, d);
    if (tf.k === 'same' || tf.k === 'rev' || tf.k === 'revplus') rows.push([[1, 2, 3], ap([1, 2, 3])]);
    else { rows.push([[2], ap([2])]); rows.push([[8], ap([8])]); }
    if (tf.k === 'revplus') rows.push([[8, 0, 0], ap([8, 0, 0])]);
    const rh = h / (rows.length + 0.4), s = Math.min(rh * 0.62, w / 10);
    rows.forEach(([a, b], i) => {
      const cy = y + rh * (i + 0.7);
      g.fillStyle = 'rgba(255,255,255,.9)'; rr(g, x + 4, cy - rh * 0.42, w - 8, rh * 0.84, 8); g.fill();
      digitsRow(g, a, x + w * 0.25, cy, s);
      arrow(g, x + w * 0.44, cy, x + w * 0.56, cy, s * 0.12, '#b8473a');
      digitsRow(g, b, x + w * 0.75, cy, s, '#b8473a');
    });
  }

  // 캔버스를 만들어 그림
  function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
  return { sym, mark, glyph, clockFace, drawDecor, drawItem, drawLock, canvas, DECOR_SIZE, COL, rr };
})();
