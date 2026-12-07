// ===== 맵·퍼즐 생성기 (2판) =====
// Maps.generate(단계 1~10, 맵번호 0~4) → 항상 같은 맵. 브라우저와 Node 모두에서 동작 (THREE 사용 안 함).
// 좌표: 관찰실은 x -5~5, z -5~5 (가운데 x=0 유리벽). A집은 x<-5 쪽, B집은 x>5 쪽.
// 방은 한 변 14인 네모 방. 방 사이는 길이 6, 폭 2의 복도. 문은 복도 가운데.
// 퍼즐 설명은 데이터에만 있고 화면에는 그림(그림 단서·자물쇠 그림)만 나온다.
(function (root) {
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const pk = (r, arr) => arr[Math.floor(r() * arr.length)];
  function shuf(r, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const fx = v => +v.toFixed(3);

  const HALF = 7, S = 14, OBS = 5, CORR = 6, PITCH = S + CORR, CW = 1, MAX_STAGE = 10;
  const ROOM_NAMES = ['거실', '부엌', '서재', '침실', '욕실', '창고', '다락방', '식당', '작업실', '옷방', '음악실', '온실'];
  const COLORS = { red: '#d94040', blue: '#3f6fd6', green: '#3fae4a', yellow: '#f0c020', purple: '#9b59b6' };
  const CNAMES = Object.keys(COLORS);
  const KEYCOL = ['#d94040', '#3f6fd6', '#3fae4a', '#9b59b6', '#f08a20', '#20b0b0'];
  const SYMS = ['diamond', 'moon', 'plus', 'star', 'tri', 'heart', 'hex', 'drop', 'ring', 'bolt'];
  const MARKS = ['circle', 'square', 'tri'];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const MOVES = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
  const TEAM_NAME = { A: 'A집', B: 'B집' };
  const other = t => t === 'A' ? 'B' : 'A';

  function center(team, c, rr) { return { x: (team === 'A' ? -1 : 1) * (OBS + CORR + HALF + PITCH * c), z: rr * PITCH }; }

  function applyTf(tf, d) {
    let a = d.slice();
    if (tf.k === 'rev' || tf.k === 'revplus') a.reverse();
    if (tf.k === 'plus' || tf.k === 'revplus') a = a.map(x => (x + tf.t) % 10);
    if (tf.k === 'minus') a = a.map(x => (x - tf.t + 10) % 10);
    return a;
  }

  // 단계별 설정 (단계가 오를수록 어려워짐)
  function stageCfg(stage) {
    const f = (stage - 1) / (MAX_STAGE - 1), i = stage - 1;
    return {
      f, n: 3 + Math.round(f * 5),
      D: stage <= 3 ? 3 : stage <= 7 ? 4 : 5,
      containers: [1, 1, 1, 1, 2, 1, 2, 1, 2, 2][i],
      cross: [1, 1, 2, 2, 2, 2, 3, 3, 3, 4][i],
      decoys: [0, 1, 1, 1, 2, 2, 3, 3, 3, 4][i],
      gates: stage >= 9 ? 2 : stage >= 7 ? 1 : 0,
      types: stage <= 2 ? ['key', 'count', 'cipher'] : stage <= 4 ? ['key', 'count', 'cipher', 'clocks', 'path', 'torn'] : ['key', 'count', 'cipher', 'clocks', 'path', 'torn', 'sizes', 'uv'],
      tfPool: stage <= 2 ? ['same', 'rev'] : stage <= 5 ? ['same', 'rev', 'plus'] : ['rev', 'plus', 'minus', 'revplus'],
      hide: 0.25 + 0.55 * f,          // 물건을 상자·금고 속에 숨길 확률
      furn: stage <= 3 ? 2 : 3,        // 방마다 큰 가구 수 (4칸 중)
      pieces: stage >= 7 ? 3 : 2,
      pathLen: stage <= 4 ? 4 : stage <= 7 ? 5 : 6,
      owner: { speed: fx(2.2 + 1.4 * f), chase: fx(3.8 + 0.8 * f), vision: fx(7 + 4 * f) },
    };
  }
  const CAP = { key: 2, count: 1, cipher: 2, clocks: 1, path: 1, torn: 2, sizes: 1, uv: 1 };
  const LOCK_OF = { key: 'key', path: 'dir', sizes: 'color' }; // 나머지는 숫자 자물쇠
  const CHEST_TYPES = ['key', 'path', 'sizes'];

  // 방 배치: 0번 방(관찰실 옆)에서 시작해 한 칸씩 붙여 나감. 번호 순서 = 진행 순서
  function layout(r, team, n) {
    const rooms = [{ id: 0, c: 0, r: 0, parent: -1 }];
    const occ = new Set(['0,0']);
    let guard = 0;
    while (rooms.length < n && guard++ < 5000) {
      const base = r() < 0.7 ? rooms[Math.max(0, rooms.length - 1 - ri(r, 0, 1))] : pk(r, rooms);
      const opts = DIRS.map(([dc, dr]) => [base.c + dc, base.r + dr]).filter(([c, rr]) => c >= 0 && c <= 4 && Math.abs(rr) <= 2 && !occ.has(c + ',' + rr));
      if (!opts.length) continue;
      const [c, rr] = pk(r, opts); occ.add(c + ',' + rr);
      rooms.push({ id: rooms.length, c, r: rr, parent: base.id });
    }
    const names = shuf(r, ROOM_NAMES);
    rooms.forEach((rm, i) => { rm.name = names[i]; const p = center(team, rm.c, rm.r); rm.x = p.x; rm.z = p.z; });
    let exitRoom = -1, exitDir = null;
    for (let i = rooms.length - 1; i >= 1 && exitRoom < 0; i--) {
      const rm = rooms[i];
      const free = DIRS.filter(([dc, dr]) => rm.c + dc >= 0 && !occ.has((rm.c + dc) + ',' + (rm.r + dr)));
      if (free.length) { exitRoom = i; exitDir = pk(r, free); }
    }
    return { rooms, exitRoom, exitDir };
  }

  // 방 안 자리 만들기 (가구 · 벽 · 바닥)
  const FURN = {
    shelf: { w: 2.4, d: 0.7, h: 2.2, tall: true }, wardrobe: { w: 1.5, d: 1.0, h: 2.3, tall: true },
    table: { w: 2.0, d: 1.2, h: 0.78 }, sofa: { w: 2.2, d: 0.9, h: 0.85 }, bed: { w: 2.2, d: 1.5, h: 0.55 },
  };
  function makeSlots(r, rm) {
    const wall = [], floor = [];
    for (const [dx, dz] of DIRS) {
      for (const a of [-4.6, -2.6, 2.6, 4.6]) wall.push({ x: fx(dx ? rm.x + dx * (HALF - 0.12) : rm.x + a), z: fx(dz ? rm.z + dz * (HALF - 0.12) : rm.z + a), ry: fx(Math.atan2(-dx, -dz)) });
      for (const a of [-2.3, 2.3]) floor.push({ x: fx(dx ? rm.x + dx * 6.4 : rm.x + a), z: fx(dz ? rm.z + dz * 6.4 : rm.z + a), ry: fx(Math.atan2(-dx, -dz)) });
    }
    return { wall: shuf(r, wall), floor: shuf(r, floor), quads: shuf(r, [[4, 4], [4, -4], [-4, 4], [-4, -4]]), tops: [] };
  }

  // 기호 해독표용 기호: 3x3 점을 잇는 선 3개
  function makeGlyphs(r) {
    const segs = [];
    for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) {
      const ax = a % 3, ay = (a / 3) | 0, bx = b % 3, by = (b / 3) | 0;
      if (Math.max(Math.abs(ax - bx), Math.abs(ay - by)) === 1) segs.push([a, b]);
    }
    const out = [], seen = new Set();
    while (out.length < 10) {
      const g = shuf(r, segs).slice(0, 3).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const k = JSON.stringify(g); if (seen.has(k)) continue; seen.add(k); out.push(g);
    }
    return out;
  }

  // ---------- 한 판 만들기 ----------
  function build(stage, variant, seed) {
    const r = rng(seed);
    const cfg = stageCfg(stage), n = cfg.n, D = cfg.D;
    const symPool = shuf(r, SYMS);
    const X = {};
    for (const t of ['A', 'B']) {
      const L = layout(r, t, n);
      const h = {
        team: t, rooms: L.rooms, doors: [], locks: {}, containers: [], items: {}, decor: [], furniture: [], crates: [], vents: [],
        exitRoom: L.exitRoom, cipher: null, owner: Object.assign({ start: n - 1 }, cfg.owner),
      };
      const x = { t, h, k: 0, slots: {}, used: {}, keyCol: shuf(r, KEYCOL), uvItem: null, marks: shuf(r, MARKS) };
      L.rooms.forEach(rm => { x.slots[rm.id] = makeSlots(r, rm); });
      // 관찰실 문 (잠기지 않음)
      h.doors.push({ id: t + '-dobs', kind: 'obs', a: 0, b: 'obs', x: (t === 'A' ? -1 : 1) * (OBS + CORR / 2), z: 0, axis: 'x', locks: [] });
      L.rooms.slice(1).forEach(rm => {
        const p = L.rooms[rm.parent];
        h.doors.push({ id: t + '-d' + rm.id, kind: 'room', a: p.id, b: rm.id, x: (p.x + rm.x) / 2, z: (p.z + rm.z) / 2, axis: p.c !== rm.c ? 'x' : 'z', locks: [] });
      });
      const er = L.rooms[L.exitRoom], [dc, dr] = L.exitDir, sx = t === 'A' ? -1 : 1;
      h.doors.push({ id: t + '-dexit', kind: 'exit', a: er.id, b: -1, x: er.x + sx * dc * (HALF + CORR / 2), z: er.z + dr * (HALF + CORR / 2), axis: dc ? 'x' : 'z', out: { x: sx * dc, z: dr }, locks: [] });
      // 가구: 방마다 4칸 중 몇 칸. 키 큰 가구(시야를 가림) 1개 이상
      L.rooms.forEach(rm => {
        const s = x.slots[rm.id];
        const kinds = shuf(r, ['table', 'sofa', 'bed', 'shelf', 'wardrobe']);
        const pickK = [pk(r, ['shelf', 'wardrobe'])].concat(kinds.filter(k => k !== 'shelf' && k !== 'wardrobe')).concat(['shelf']);
        const cnt = rm.id === 0 ? 2 : cfg.furn;
        for (let i = 0; i < cnt; i++) {
          const [qx, qz] = s.quads.pop(), kind = pickK[i], F = FURN[kind], rot = r() < 0.5;
          const w = rot ? F.d : F.w, d = rot ? F.w : F.d;
          const f = { kind, room: rm.id, x: rm.x + qx, z: rm.z + qz, w, d, h: F.h, tall: !!F.tall, ry: rot ? Math.PI / 2 : 0 };
          h.furniture.push(f);
          if (!F.tall) { const along = w > d ? [[-0.45, 0], [0.45, 0]] : [[0, -0.45], [0, 0.45]]; along.forEach(([ox, oz]) => s.tops.push({ x: fx(f.x + ox), z: fx(f.z + oz), y: F.h + 0.01, ry: f.ry })); }
        }
        s.tops = shuf(r, s.tops);
      });
      X[t] = x;
    }

    const uid = (x, p) => `${x.t}-${p}${x.k++}`;
    // lv보다 앞(번호가 작은) 방 하나. 뒤쪽 방이 조금 더 잘 뽑힘
    const pickRoom = lv => { const hi = Math.min(n - 1, Math.ceil(lv) - 1); return hi - Math.floor(r() * r() * (hi + 1)); };
    const spot = (x, kind, room) => { for (let rm = room; rm >= 0; rm--) { const s = x.slots[rm][kind]; if (s.length) return Object.assign({ room: rm }, s.pop()); } throw new Error('자리 부족'); };
    const wall = (x, room) => spot(x, 'wall', room);
    // 물건 놓기: 상자·금고 속(앞 단계 것) 또는 가구 위·바닥
    function placeItem(x, item, lv) {
      x.h.items[item.id] = item;
      const cands = x.h.containers.filter(c => c.level < lv && c.items.length < 3);
      if (cands.length && r() < cfg.hide) { const c = pk(r, cands); c.items.push(item.id); item.in = c.id; return { cont: c.id }; }
      const room = pickRoom(lv);
      let p = null;
      for (let rm = room; rm >= 0 && !p; rm--) { const s = x.slots[rm]; if (s.tops.length && r() < 0.8) p = Object.assign({ room: rm }, s.tops.pop()); else if (s.floor.length) p = Object.assign({ room: rm, y: 0 }, s.floor.pop()); }
      if (!p) throw new Error('물건 자리 부족');
      Object.assign(item, { room: p.room, x: p.x, z: p.z, y: p.y || 0, ry: p.ry || 0 });
      return { room: p.room };
    }
    const itemNeed = (x, it) => ({ team: x.t, item: it.id });

    // 자물쇠 하나 만들기: 단서를 lv보다 앞에 놓고 {type, kind, code, glyph, needs} 돌려줌
    function makeLock(x, type, lv) {
      const h = x.h, L = { id: uid(x, 'L'), kind: type, type: LOCK_OF[type] || 'digits', needs: [] };
      x.used[type] = (x.used[type] || 0) + 1;
      if (type === 'key') {
        const col = x.keyCol.pop();
        const it = { id: uid(x, 'i'), kind: 'key', color: col };
        placeItem(x, it, lv); L.code = [col]; L.glyph = { key: col }; L.needs.push(itemNeed(x, it));
      } else if (type === 'count') {
        const k = Math.min(D, 4), colors = shuf(r, CNAMES).slice(0, k);
        let room = pickRoom(lv); while (room > 0 && !x.slots[room].quads.length) room--;
        if (!x.slots[room].quads.length) throw new Error('상자 자리 부족');
        const [qx, qz] = x.slots[room].quads.pop(), rm = h.rooms[room];
        L.code = colors.map(() => ri(r, 1, 4));
        const pos = shuf(r, [...Array(16).keys()]); let pi = 0;
        colors.forEach((c, ci) => { for (let q = 0; q < L.code[ci]; q++) { const p = pos[pi++]; h.crates.push({ room, color: c, x: fx(rm.x + qx + (p % 4 - 1.5) * 0.62), z: fx(rm.z + qz + ((p / 4 | 0) - 1.5) * 0.62) }); } });
        x.crateQuad = { room, qx, qz, pos: pos.slice(pi) };
        L.glyph = { count: colors }; L.needs.push({ team: x.t, room });
      } else if (type === 'clocks') {
        const k = Math.min(D, 4), colors = shuf(r, CNAMES).slice(0, k);
        L.code = colors.map(() => ri(r, 1, 9));
        const spread = stage >= 5; let room = pickRoom(lv);
        colors.forEach((c, ci) => {
          const w = wall(x, spread ? pickRoom(lv) : room);
          h.decor.push({ id: uid(x, 'c'), kind: 'clock', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.9, rim: c, hour: L.code[ci] });
          L.needs.push({ team: x.t, room: w.room });
        });
        L.glyph = { clocks: colors };
      } else if (type === 'cipher') {
        if (!h.cipher) { const w = wall(x, pickRoom(lv)); h.cipher = { glyphs: makeGlyphs(r), room: w.room }; h.decor.push({ id: uid(x, 'c'), kind: 'cipher', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.55 }); }
        L.code = Array.from({ length: D }, () => ri(r, 0, 9));
        L.glyph = { cipher: L.code.slice() }; L.needs.push({ team: x.t, room: h.cipher.room });
      } else if (type === 'torn') {
        L.code = Array.from({ length: D }, () => ri(r, 0, 9));
        const cuts = shuf(r, [...Array(D - 1).keys()].map(i => i + 1)).slice(0, cfg.pieces - 1).sort((a, b) => a - b);
        const bounds = [0, ...cuts, D], col = pk(r, ['#fff3c4', '#d8f0ff', '#ffd9e2', '#e2ffd9'].filter(c => !Object.values(h.items).some(i => i.kind === 'piece' && i.paper === c)));
        for (let i = 0; i + 1 < bounds.length; i++) {
          const it = { id: uid(x, 'i'), kind: 'piece', paper: col, digits: L.code.slice(), from: bounds[i], to: bounds[i + 1] };
          placeItem(x, it, lv); L.needs.push(itemNeed(x, it));
        }
        L.glyph = { torn: col };
      } else if (type === 'uv') {
        if (!x.uvItem) { x.uvItem = { id: uid(x, 'i'), kind: 'uv' }; placeItem(x, x.uvItem, lv); }
        L.code = Array.from({ length: D }, () => ri(r, 0, 9));
        const w = wall(x, pickRoom(lv)), mark = x.marks.pop();
        h.decor.push({ id: uid(x, 'c'), kind: 'uvtext', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.4, digits: L.code.slice(), mark });
        L.glyph = { uv: mark }; L.needs.push({ team: x.t, room: w.room }, itemNeed(x, x.uvItem));
      } else if (type === 'path') {
        let path;
        for (let g = 0; g < 200 && !path; g++) {
          let cx = ri(r, 0, 3), cy = ri(r, 0, 3); const seen = new Set([cx + ',' + cy]), mv = [], start = [cx, cy];
          for (let s = 0; s < cfg.pathLen; s++) {
            const opts = Object.keys(MOVES).filter(k => { const nx = cx + MOVES[k][0], ny = cy + MOVES[k][1]; return nx >= 0 && nx <= 3 && ny >= 0 && ny <= 3 && !seen.has(nx + ',' + ny); });
            if (!opts.length) break;
            const k = pk(r, opts); cx += MOVES[k][0]; cy += MOVES[k][1]; seen.add(cx + ',' + cy); mv.push(k);
          }
          if (mv.length === cfg.pathLen) path = { start, moves: mv };
        }
        const w = wall(x, pickRoom(lv));
        h.decor.push({ id: uid(x, 'c'), kind: 'map', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.55, start: path.start, moves: path.moves });
        L.code = path.moves; L.glyph = { compass: true }; L.needs.push({ team: x.t, room: w.room });
      } else if (type === 'sizes') {
        const k = stage <= 6 ? 3 : 4, colors = shuf(r, CNAMES).slice(0, k), sizes = shuf(r, [0.5, 0.65, 0.8, 0.95, 1.1].slice(0, k));
        const w = wall(x, pickRoom(lv));
        const balls = colors.map((c, i) => ({ c, s: sizes[i] }));
        h.decor.push({ id: uid(x, 'c'), kind: 'sizes', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.55, balls, seed: ri(r, 1, 99999) });
        L.code = balls.slice().sort((a, b) => a.s - b.s).map(b => b.c); L.glyph = { sizes: k }; L.needs.push({ team: x.t, room: w.room });
      }
      h.locks[L.id] = L;
      return L;
    }

    // 퍼즐이 걸린 곳: 문(들어가는 방 번호 = 단계), 탈출문(n), 상자·금고(방 번호 + 0.5)
    const hosts = [];
    for (const t of ['A', 'B']) {
      const x = X[t], h = x.h;
      h.doors.filter(d => d.kind === 'room').forEach(d => hosts.push({ t, door: d, lv: d.b }));
      hosts.push({ t, door: h.doors.find(d => d.kind === 'exit'), lv: n });
      for (let c = 0; c < cfg.containers; c++) hosts.push({ t, cont: true, lv: ri(r, 0, n - 1) + 0.5 + (c + (t === 'B' ? 0.5 : 0)) * 0.1 });
      // 교차(상대 집에서 받는 숫자) 문 정하기: 탈출문 + 나머지
      const roomDoors = shuf(r, h.doors.filter(d => d.kind === 'room'));
      x.cross = new Set([t + '-dexit', ...roomDoors.slice(0, cfg.cross - 1).map(d => d.id)]);
      // 관문: 자물쇠 2개 달린 문
      x.gates = new Set(cfg.gates ? [t + '-dexit', ...(cfg.gates > 1 ? roomDoors.filter(d => !x.cross.has(d.id) && d.b >= 2).slice(0, 1).map(d => d.id) : [])] : []);
    }
    hosts.sort((a, b) => a.lv - b.lv || (a.t < b.t ? -1 : 1));

    const pickType = (x, lv, pool) => {
      const ok = pool.filter(k => cfg.types.includes(k) && (x.used[k] || 0) < CAP[k] && (k !== 'count' || x.h.rooms.some(rm => rm.id < lv && x.slots[rm.id].quads.length)));
      // 아직 안 쓴 종류를 먼저 (같은 종류 반복 줄이기)
      const fresh = ok.filter(k => !x.used[k]);
      return pk(r, fresh.length ? fresh : ok);
    };
    for (const ho of hosts) {
      const x = X[ho.t], h = x.h;
      if (ho.cont) {
        const type = pickType(x, ho.lv, cfg.types);
        const room = Math.floor(ho.lv), lock = makeLock(x, type, ho.lv);
        const sp = spot(x, 'floor', room);
        h.containers.push({ id: uid(x, 'b'), kind: CHEST_TYPES.includes(type) ? 'chest' : 'safe', room: sp.room, x: sp.x, z: sp.z, ry: sp.ry, level: ho.lv, locks: [lock.id], items: [] });
        continue;
      }
      const d = ho.door;
      if (x.cross.has(d.id)) {
        const o = X[other(ho.t)], tf = { k: pk(r, cfg.tfPool), t: ri(r, 1, 4) };
        const sent = Array.from({ length: D }, () => ri(r, 0, 9));
        d.sym = symPool.pop();
        const card = { id: uid(o, 'i'), kind: 'card', sym: d.sym, digits: sent };
        placeItem(o, card, ho.lv);
        const L = { id: uid(x, 'L'), kind: 'cross', type: 'digits', code: applyTf(tf, sent), glyph: { sym: d.sym, tf }, needs: [{ team: o.t, item: card.id }], sent, tf };
        h.locks[L.id] = L; d.locks.push(L.id);
      }
      if (!x.cross.has(d.id) || x.gates.has(d.id)) d.locks.push(makeLock(x, pickType(x, ho.lv, cfg.types), ho.lv).id);
    }

    // 가짜 단서 (아무 자물쇠에도 안 쓰임)
    for (const t of ['A', 'B']) {
      const x = X[t], h = x.h;
      const kinds = shuf(r, ['clock', 'crates', 'key', 'painting', 'fakecard', 'uv', 'strip']);
      let left = cfg.decoys;
      for (const k of kinds) {
        if (left <= 0) break;
        try {
          if (k === 'clock') { const w = wall(x, pickRoom(n)); h.decor.push({ id: uid(x, 'c'), kind: 'clock', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.9, rim: '#8a8f99', hour: ri(r, 1, 12), decoy: true }); }
          else if (k === 'crates') {
            const q = x.crateQuad; if (!q) continue;
            const used = new Set(h.crates.filter(c => c.room === q.room).map(c => c.color)), c = CNAMES.find(cn => !used.has(cn)); if (!c || q.pos.length < 2) continue;
            const rm = h.rooms[q.room];
            for (let i = 0; i < 2; i++) { const p = q.pos.pop(); h.crates.push({ room: q.room, color: c, x: fx(rm.x + q.qx + (p % 4 - 1.5) * 0.62), z: fx(rm.z + q.qz + ((p / 4 | 0) - 1.5) * 0.62), decoy: true }); }
          } else if (k === 'key') { if (stage < 3) continue; placeItem(x, { id: uid(x, 'i'), kind: 'key', color: x.keyCol.pop(), decoy: true }, n); }
          else if (k === 'painting') { const w = wall(x, pickRoom(n)); const cs = shuf(r, CNAMES).slice(0, 3); h.decor.push({ id: uid(x, 'c'), kind: 'sizes', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.55, balls: cs.map((c, i) => ({ c, s: [0.7, 0.7, 0.7][i] })), seed: ri(r, 1, 99999), decoy: true }); }
          else if (k === 'fakecard') { if (stage < 6) continue; placeItem(x, { id: uid(x, 'i'), kind: 'card', sym: symPool.pop(), digits: Array.from({ length: D }, () => ri(r, 0, 9)), decoy: true }, n); }
          else if (k === 'uv') { if (!x.uvItem) continue; const w = wall(x, pickRoom(n)); h.decor.push({ id: uid(x, 'c'), kind: 'uvtext', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.4, digits: Array.from({ length: D }, () => ri(r, 0, 9)), mark: x.marks.pop(), decoy: true }); }
          else if (k === 'strip') { if (!h.cipher) continue; const w = wall(x, pickRoom(n)); h.decor.push({ id: uid(x, 'c'), kind: 'strip', room: w.room, x: w.x, z: w.z, ry: w.ry, y: 1.5, digits: Array.from({ length: D }, () => ri(r, 0, 9)), decoy: true }); }
          left--;
        } catch (e) { /* 자리가 없으면 건너뜀 */ }
      }
      // 아무 뜻 없는 벽 그림 (모든 게 단서처럼 보이게)
      h.rooms.forEach(rm => { try { const w = wall(x, rm.id); if (w.room === rm.id) h.decor.push({ id: uid(x, 'c'), kind: 'art', room: rm.id, x: w.x, z: w.z, ry: w.ry, y: 1.6, seed: ri(r, 1, 99999) }); } catch (e) { } });
      // 환풍구
      const nv = Math.max(1, Math.round(n * 0.5));
      shuf(r, h.rooms.map(q => q.id)).slice(0, nv).forEach(room => { try { const p = spot(x, 'floor', room); h.vents.push({ id: uid(x, 'v'), room: p.room, x: p.x, z: p.z }); } catch (e) { } });
    }

    const houses = {};
    for (const t of ['A', 'B']) {
      const h = X[t].h;
      h.rooms = h.rooms.map(({ id, c, r: rr, parent, name, x, z }) => ({ id, c, r: rr, parent, name, x, z }));
      h.blocks = blocksOf(h);
      houses[t] = h;
    }
    return { stage, variant, digits: D, houses };
  }

  // 부딪히는 것: 가구 + 상자·금고 (가운데 좌표와 크기)
  function blocksOf(h) {
    const b = h.furniture.map(f => ({ x0: f.x - f.w / 2, x1: f.x + f.w / 2, z0: f.z - f.d / 2, z1: f.z + f.d / 2, tall: f.tall }));
    for (const c of h.containers) { const along = Math.abs(Math.sin(c.ry)) > 0.5; const w = along ? 0.66 : 0.9, d = along ? 0.9 : 0.66; b.push({ x0: c.x - w / 2, x1: c.x + w / 2, z0: c.z - d / 2, z1: c.z + d / 2, tall: false }); }
    return b.map(q => ({ x0: fx(q.x0), x1: fx(q.x1), z0: fx(q.z0), z1: fx(q.z1), tall: q.tall }));
  }

  // ---------- 풀 수 있는지 검사 (두 집이 함께 끝까지 갈 수 있나) ----------
  function solve(m) {
    const st = {}, res = {};
    for (const t of ['A', 'B']) st[t] = { rooms: new Set([0]), items: new Set(), locks: new Set(), exit: false };
    const has = n => n.item !== undefined ? st[n.team].items.has(n.item) : st[n.team].rooms.has(n.room);
    let changed = true, rounds = 0;
    while (changed && rounds++ < 500) {
      changed = false;
      for (const t of ['A', 'B']) {
        const H = m.houses[t], S = st[t];
        const reachable = host => host.room !== undefined ? S.rooms.has(host.room) : S.rooms.has(host.a);
        for (const id in H.items) { const it = H.items[id]; if (!S.items.has(id) && it.in === undefined && S.rooms.has(it.room)) { S.items.add(id); changed = true; } }
        for (const c of H.containers) if (reachable(c) && c.locks.every(l => S.locks.has(l))) for (const id of c.items) if (!S.items.has(id)) { S.items.add(id); changed = true; }
        const tryLocks = host => { if (!reachable(host)) return; for (const l of host.locks) if (!S.locks.has(l) && H.locks[l].needs.every(has)) { S.locks.add(l); changed = true; } };
        H.containers.forEach(tryLocks); H.doors.forEach(tryLocks);
        for (const d of H.doors) {
          if (d.kind === 'obs' || !S.rooms.has(d.a) || !d.locks.every(l => S.locks.has(l))) continue;
          if (d.kind === 'exit') { if (!S.exit) { S.exit = true; changed = true; } }
          else if (!S.rooms.has(d.b)) { S.rooms.add(d.b); changed = true; }
        }
      }
    }
    let ok = true;
    for (const t of ['A', 'B']) {
      const H = m.houses[t], S = st[t];
      res[t] = { exit: S.exit, rooms: S.rooms.size, locks: S.locks.size, allLocks: Object.keys(H.locks).length };
      if (!S.exit || S.rooms.size !== H.rooms.length || S.locks.size !== Object.keys(H.locks).length) ok = false;
    }
    res.ok = ok; res.rounds = rounds;
    return res;
  }

  const cache = {};
  function generate(stage, variant) {
    stage = Math.max(1, Math.min(MAX_STAGE, stage | 0)); variant = Math.max(0, Math.min(4, variant | 0));
    const key = stage + ':' + variant;
    if (cache[key]) return JSON.parse(cache[key]);
    let m = null;
    for (let tryN = 0; tryN < 60 && !m; tryN++) {
      try { const c = build(stage, variant, stage * 7919 + variant * 104729 + 12345 + tryN * 31337); if (solve(c).ok) m = c; } catch (e) { /* 다시 */ }
    }
    if (!m) throw new Error('맵을 만들 수 없어요 ' + key);
    cache[key] = JSON.stringify(m);
    return JSON.parse(cache[key]);
  }

  // ---------- 튜토리얼 맵 (손으로 짠 작은 집) ----------
  // A집(나): 방 3개 일렬. B집: 방 1개 (연습 친구 펭귄)
  function tutorial() {
    const r = rng(777);
    const H = {};
    for (const t of ['A', 'B']) {
      const n = t === 'A' ? 3 : 1, sx = t === 'A' ? -1 : 1;
      const rooms = [];
      for (let i = 0; i < n; i++) { const p = center(t, i, 0); rooms.push({ id: i, c: i, r: 0, parent: i - 1, name: ['거실', '부엌', '서재'][i], x: p.x, z: p.z }); }
      const last = rooms[n - 1];
      const doors = [{ id: t + '-dobs', kind: 'obs', a: 0, b: 'obs', x: sx * (OBS + CORR / 2), z: 0, axis: 'x', locks: [] }];
      for (let i = 1; i < n; i++) doors.push({ id: t + '-d' + i, kind: 'room', a: i - 1, b: i, x: (rooms[i - 1].x + rooms[i].x) / 2, z: 0, axis: 'x', locks: [] });
      doors.push({ id: t + '-dexit', kind: 'exit', a: n - 1, b: -1, x: last.x + sx * (HALF + CORR / 2), z: 0, axis: 'x', out: { x: sx, z: 0 }, locks: [] });
      H[t] = { team: t, rooms, doors, locks: {}, containers: [], items: {}, decor: [], furniture: [], crates: [], vents: [], exitRoom: n - 1, cipher: null, owner: { start: n - 1, speed: 1.8, chase: 3.3, vision: 7 } };
    }
    const A = H.A, B = H.B, R = A.rooms;
    const F = (h, kind, room, qx, qz, rot) => { const f = FURN[kind], rm = h.rooms[room]; h.furniture.push({ kind, room, x: rm.x + qx, z: rm.z + qz, w: rot ? f.d : f.w, d: rot ? f.w : f.d, h: f.h, tall: !!f.tall, ry: rot ? Math.PI / 2 : 0 }); };
    const W = (rm, dx, dz, a) => ({ x: fx(dx ? rm.x + dx * (HALF - 0.12) : rm.x + a), z: fx(dz ? rm.z + dz * (HALF - 0.12) : rm.z + a), ry: fx(Math.atan2(-dx, -dz)) });
    const FL = (rm, dx, dz, a) => ({ x: fx(dx ? rm.x + dx * 6.4 : rm.x + a), z: fx(dz ? rm.z + dz * 6.4 : rm.z + a), ry: fx(Math.atan2(-dx, -dz)) });
    // 방 0: 색 상자 세기 → 1번 문
    F(A, 'shelf', 0, -4, -4, false); F(A, 'sofa', 0, 4, -4, false);
    const cnt = { red: 2, blue: 3, green: 1 }; let p = 0;
    for (const c of ['red', 'blue', 'green']) for (let q = 0; q < cnt[c]; q++, p++) A.crates.push({ room: 0, color: c, x: fx(R[0].x - 4 + (p % 3 - 1) * 0.7), z: fx(R[0].z + 4 + ((p / 3 | 0) - 0.5) * 0.7) });
    A.locks.L1 = { id: 'L1', kind: 'count', type: 'digits', code: [2, 3, 1], glyph: { count: ['red', 'blue', 'green'] }, needs: [{ team: 'A', room: 0 }] };
    A.doors[1].locks.push('L1');
    A.decor.push(Object.assign({ id: 'A-art0', kind: 'art', room: 0, y: 1.6, seed: 11 }, W(R[0], 0, -1, 2.6)));
    A.vents.push(Object.assign({ id: 'A-v0', room: 0 }, FL(R[0], 0, 1, 2.3)));
    // 방 1: 바닥의 열쇠 → 나무 상자 → 보라 손전등 → 벽의 숨은 숫자 → 2번 문
    F(A, 'table', 1, 4, 4, false); F(A, 'wardrobe', 1, -4, -4, false); F(A, 'bed', 1, 4, -4, true);
    A.items.k1 = { id: 'k1', kind: 'key', color: '#f08a20', room: 1, x: fx(R[1].x + 4), z: fx(R[1].z + 4), y: 0.79, ry: 0 };
    A.locks.L2 = { id: 'L2', kind: 'key', type: 'key', code: ['#f08a20'], glyph: { key: '#f08a20' }, needs: [{ team: 'A', item: 'k1' }] };
    A.items.uv = { id: 'uv', kind: 'uv', in: 'A-b0' };
    A.containers.push(Object.assign({ id: 'A-b0', kind: 'chest', room: 1, level: 1.5, locks: ['L2'], items: ['uv'] }, FL(R[1], 0, 1, -2.3)));
    A.decor.push(Object.assign({ id: 'A-uv0', kind: 'uvtext', room: 1, y: 1.4, digits: [4, 7, 5], mark: 'circle' }, W(R[1], 0, -1, 2.6)));
    A.locks.L3 = { id: 'L3', kind: 'uv', type: 'digits', code: [4, 7, 5], glyph: { uv: 'circle' }, needs: [{ team: 'A', room: 1 }, { team: 'A', item: 'uv' }] };
    A.doors[2].locks.push('L3');
    A.vents.push(Object.assign({ id: 'A-v1', room: 1 }, FL(R[1], 0, 1, 2.3)));
    // 방 2: 기호 해독표 + 금고 → 상대 집에 보낼 카드. 탈출문은 상대가 보내 준 숫자
    F(A, 'shelf', 2, -4, 4, true); F(A, 'table', 2, 4, -4, true);
    A.cipher = { glyphs: makeGlyphs(r), room: 2 };
    A.decor.push(Object.assign({ id: 'A-ci', kind: 'cipher', room: 2, y: 1.55 }, W(R[2], 0, -1, -2.6)));
    A.locks.L4 = { id: 'L4', kind: 'cipher', type: 'digits', code: [6, 0, 3], glyph: { cipher: [6, 0, 3] }, needs: [{ team: 'A', room: 2 }] };
    A.items.card = { id: 'card', kind: 'card', sym: 'moon', digits: [2, 9, 6], in: 'A-b1' };
    A.containers.push(Object.assign({ id: 'A-b1', kind: 'safe', room: 2, level: 2.5, locks: ['L4'], items: ['card'] }, FL(R[2], 0, 1, 2.3)));
    A.locks.L5 = { id: 'L5', kind: 'cross', type: 'digits', code: [8, 5, 1], glyph: { sym: 'diamond', tf: { k: 'rev', t: 1 } }, needs: [{ team: 'B', item: 'bcard' }], sent: [1, 5, 8], tf: { k: 'rev', t: 1 } };
    A.doors[3].locks.push('L5'); A.doors[3].sym = 'diamond';
    A.vents.push(Object.assign({ id: 'A-v2', room: 2 }, FL(R[2], 0, -1, -2.3)));
    // B집: 연습 친구의 카드(우리 탈출문 숫자)와 탈출문(☾)
    B.items.bcard = { id: 'bcard', kind: 'card', sym: 'diamond', digits: [1, 5, 8], room: 0, x: B.rooms[0].x, z: 3, y: 0, ry: 0 };
    B.locks.LB = { id: 'LB', kind: 'cross', type: 'digits', code: [2, 9, 6], glyph: { sym: 'moon', tf: { k: 'same', t: 1 } }, needs: [{ team: 'A', item: 'card' }], sent: [2, 9, 6], tf: { k: 'same', t: 1 } };
    B.doors[1].locks.push('LB'); B.doors[1].sym = 'moon';
    for (const t of ['A', 'B']) H[t].blocks = blocksOf(H[t]);
    return { stage: 0, variant: 0, digits: 3, tutorial: true, houses: H };
  }

  const Maps = { generate, tutorial, solve, stageCfg, applyTf, MAX_STAGE, HALF, ROOM_SIZE: S, OBS, CORR, PITCH, CW, COLORS, TEAM_NAME, MOVES };
  root.Maps = Maps;
  if (typeof module !== 'undefined' && module.exports) module.exports = Maps;
})(typeof window !== 'undefined' ? window : globalThis);
