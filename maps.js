// ===== 맵·퍼즐 생성기 =====
// Maps.generate(단계 1~20, 맵번호 0~4) → 항상 같은 맵. 브라우저와 Node 모두에서 동작 (THREE 사용 안 함).
// 좌표: 관찰실은 x -5~5, z -5~5 (가운데 x=0 유리벽). A집은 x<-5 쪽, B집은 x>5 쪽.
// 방은 지름/한 변 10 (동그란 방 또는 네모난 방). 방과 방 사이는 길이 6, 폭 2의 복도. 문은 복도 가운데.
(function (root) {
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const pk = (r, arr) => arr[Math.floor(r() * arr.length)];
  function shuf(r, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  const S = 10, CORR = 6, PITCH = S + CORR;
  const ROOM_NAMES = ['거실', '부엌', '서재', '침실', '욕실', '창고', '다락방', '식당', '작업실', '옷방', '음악실', '온실'];
  const COLORS = { red: '빨강', blue: '파랑', green: '초록', yellow: '노랑', purple: '보라' };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const TEAM_NAME = { A: 'A집', B: 'B집' };
  const other = t => t === 'A' ? 'B' : 'A';

  function center(team, c, r) { return { x: (team === 'A' ? -1 : 1) * (5 + CORR + 5 + PITCH * c), z: r * PITCH }; }

  function applyTf(tf, d) {
    let a = d.slice();
    if (tf.k === 'rev' || tf.k === 'revplus') a.reverse();
    if (tf.k === 'plus' || tf.k === 'revplus') a = a.map(x => (x + tf.t) % 10);
    if (tf.k === 'minus') a = a.map(x => (x - tf.t + 10) % 10);
    return a;
  }
  function tfText(tf) {
    switch (tf.k) {
      case 'same': return '그대로 입력해요';
      case 'rev': return '거꾸로(마지막 숫자부터) 입력해요';
      case 'plus': return `각각 ${tf.t}씩 더해서 입력해요 (10이 넘으면 일의 자리만)`;
      case 'minus': return `각각 ${tf.t}씩 빼서 입력해요 (0보다 작아지면 10을 더해요)`;
      case 'revplus': return `거꾸로 뒤집은 다음, 각각 ${tf.t}씩 더해서 입력해요 (일의 자리만)`;
    }
  }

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
    rooms.forEach((rm, i) => { rm.name = names[i]; const p = center(team, rm.c, rm.r); rm.x = p.x; rm.z = p.z; rm.shape = i === 0 ? 'square' : (r() < 0.5 ? 'round' : 'square'); });
    // 탈출문: 뒤쪽 방 중 바깥으로 빈 벽이 있는 방
    let exitRoom = -1, exitDir = null;
    for (let i = rooms.length - 1; i >= 1 && exitRoom < 0; i--) {
      const rm = rooms[i];
      const free = DIRS.filter(([dc, dr]) => !(rm.c + dc < 0) && !occ.has((rm.c + dc) + ',' + (rm.r + dr)));
      if (free.length) { exitRoom = i; exitDir = pk(r, free); }
    }
    return { rooms, occ, exitRoom, exitDir };
  }

  // 방 안 자리 (방 중심 기준). 문은 벽 가운데라 가운데 자리는 비움
  const WALL_SLOTS = [[-3.6, -3.6], [-2.1, -3.6], [2.1, -3.6], [3.6, -3.6], [-3.6, 3.6], [-2.1, 3.6], [2.1, 3.6], [3.6, 3.6], [-3.6, -2.1], [-3.6, 2.1], [3.6, -2.1], [3.6, 2.1]];
  // 동그란 방: 벽에서 조금 안쪽 원 위. 복도(0·90·180·270도) 쪽은 비움
  const ROUND_SLOTS = [25, 45, 65, 115, 135, 155, 205, 225, 245, 295, 315, 335].map(a => [+(Math.cos(a * Math.PI / 180) * 3.7).toFixed(2), +(Math.sin(a * Math.PI / 180) * 3.7).toFixed(2)]);
  const MID_SLOTS = [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8], [0, -1.8], [0, 1.8], [-1.8, 0], [1.8, 0]];

  function generate(stage, variant) {
    stage = Math.max(1, Math.min(20, stage | 0)); variant = Math.max(0, Math.min(4, variant | 0));
    const r = rng(stage * 7919 + variant * 104729 + 12345);
    const f = (stage - 1) / 19; // 0 ~ 1 난이도
    const n = 3 + Math.round(f * 5); // 방 3 ~ 8
    const D = stage <= 6 ? 3 : stage <= 13 ? 4 : 5; // 자물쇠 자리 수
    const pKey = 0.45 - 0.3 * f;
    const pCross = 0.3 + 0.5 * f;
    const pHide = 0.15 + 0.55 * f; // 쪽지를 상자 속에 숨길 확률
    const tfPool = stage <= 3 ? ['same', 'rev'] : stage <= 10 ? ['same', 'rev', 'plus'] : ['rev', 'plus', 'minus', 'revplus'];

    const H = {};
    for (const t of ['A', 'B']) {
      const L = layout(r, t, n);
      H[t] = { team: t, rooms: L.rooms, doors: [], objects: [], exitRoom: L.exitRoom, slots: {}, crateRoom: new Set(), noteQ: [] };
      L.rooms.forEach(rm => { H[t].slots[rm.id] = { wall: shuf(r, rm.shape === 'round' ? ROUND_SLOTS : WALL_SLOTS), mid: shuf(r, MID_SLOTS) }; });
      // 관찰실 문
      H[t].doors.push({ id: t + '-dobs', kind: 'obs', a: 0, b: 'obs', x: (t === 'A' ? -1 : 1) * (5 + CORR / 2), z: 0, axis: 'x', lock: null });
      // 방 사이 문
      L.rooms.slice(1).forEach(rm => {
        const p = L.rooms[rm.parent];
        H[t].doors.push({ id: t + '-d' + rm.id, kind: 'room', a: p.id, b: rm.id, x: (p.x + rm.x) / 2, z: (p.z + rm.z) / 2, axis: p.c !== rm.c ? 'x' : 'z', lock: null });
      });
      // 탈출문
      const er = L.rooms[L.exitRoom], [dc, dr] = L.exitDir, sx = t === 'A' ? -1 : 1;
      H[t].doors.push({ id: t + '-dexit', kind: 'exit', a: er.id, b: -1, x: er.x + sx * dc * (5 + CORR / 2), z: er.z + dr * (5 + CORR / 2), axis: dc ? 'x' : 'z', out: { x: sx * dc, z: dr }, lock: null });
    }
    const obsNotes = { A: [], B: [] };

    // 쪽지 놓을 곳 예약 (나중에 자리 배정)
    const note = (team, room, text, hide) => H[team].noteQ.push({ room, text, hide });
    const anyRoomBefore = (k) => ri(r, 0, Math.min(k, n) - 1);

    for (const t of ['A', 'B']) {
      const h = H[t], o = other(t);
      let crossCount = 0;
      const doors = h.doors.filter(d => d.kind !== 'obs');
      doors.forEach(d => {
        const isExit = d.kind === 'exit';
        const k = isExit ? n : d.b; // 이 문을 열기 전에 갈 수 있는 방: 0 ~ k-1
        const no = isExit ? 0 : d.b;
        const label = isExit ? '탈출문' : `${no}번 문`;
        if (!isExit && r() < pKey && !(stage <= 2 && k === 1 && false)) {
          const room = anyRoomBefore(k);
          d.lock = { type: 'key', no, key: t + '-k' + no, text: `🔑 ${label}: 열쇠가 있어야 열려요`, needs: [] };
          h.noteQ.push({ room, box: { key: t + '-k' + no, keyName: `${no}번 열쇠` } });
          return;
        }
        let kind = isExit || r() < pCross ? 'cross' : pk(r, ['split', 'count']);
        if (kind === 'count') {
          const free = [...Array(k).keys()].filter(i => !h.crateRoom.has(i));
          if (!free.length) kind = 'split';
        }
        const lock = { type: 'code', no, digits: D, code: null, needs: [] };
        if (kind === 'cross') {
          crossCount++;
          const tf = { k: pk(r, tfPool), t: ri(r, 1, 4) };
          const sent = Array.from({ length: D }, () => ri(r, 0, 9));
          lock.code = applyTf(tf, sent);
          lock.clue = { kind, tf, sent };
          lock.text = `🔒 ${label} (숫자 ${D}개)\n다른 집 친구가 몸짓으로 알려 줄 숫자를 ${tfText(tf)}`;
          const msg = `📜 ${TEAM_NAME[t]} ${label}에 보낼 숫자\n${sent.join('  ')}`;
          if (r() < 0.35) { obsNotes[o].push(msg); lock.needs.push({ team: o, room: 'obs' }); }
          else { const j = anyRoomBefore(k); note(o, j, msg, r() < pHide); lock.needs.push({ team: o, room: j }); }
        } else if (kind === 'split') {
          lock.code = Array.from({ length: D }, () => ri(r, 0, 9));
          const cut = ri(r, 1, D - 1);
          lock.clue = { kind, a: lock.code.slice(0, cut), b: lock.code.slice(cut) };
          lock.text = `🔒 ${label} (숫자 ${D}개)\n쪽지 두 장에 앞자리와 뒷자리가 나뉘어 있어요`;
          const j1 = anyRoomBefore(k), j2 = anyRoomBefore(k);
          note(t, j1, `📜 ${label} 앞자리\n${lock.clue.a.join('  ')}`, r() < pHide);
          note(t, j2, `📜 ${label} 뒷자리\n${'＿  '.repeat(cut)}${lock.clue.b.join('  ')}`, r() < pHide);
          lock.needs.push({ team: t, room: j1 }, { team: t, room: j2 });
        } else {
          const free = [...Array(k).keys()].filter(i => !h.crateRoom.has(i));
          const j = pk(r, free); h.crateRoom.add(j);
          const colors = shuf(r, Object.keys(COLORS)).slice(0, D);
          lock.code = colors.map(() => ri(r, 1, 6));
          lock.clue = { kind, room: j, colors };
          lock.text = `🔒 ${label} (숫자 ${D}개)\n${h.rooms[j].name}에 있는 상자 개수를 이 순서로:\n${colors.map(c => COLORS[c]).join(' → ')}`;
          lock.needs.push({ team: t, room: j });
          // 상자 놓기 (방 가운데)
          const pos = [];
          for (let gx = -2.1; gx <= 2.11; gx += 0.7) for (let gz = -2.1; gz <= 2.11; gz += 0.7) pos.push([+gx.toFixed(2), +gz.toFixed(2)]);
          const ps = shuf(r, pos); let pi = 0;
          colors.forEach((c, ci) => { for (let q = 0; q < lock.code[ci]; q++) { const [lx, lz] = ps[pi++]; h.objects.push({ id: `${t}-c${no}-${c}${q}`, team: t, room: j, kind: 'crate', color: c, x: h.rooms[j].x + lx, z: h.rooms[j].z + lz }); } });
        }
        d.lock = lock;
      });
      // 교차 힌트가 하나도 없으면 첫 코드 자물쇠를 교차로 바꾸는 대신, 탈출문은 항상 교차라 최소 1개 보장됨
      h.crossCount = crossCount;
    }

    // 쪽지·상자·환풍구 자리 배정
    for (const t of ['A', 'B']) {
      const h = H[t];
      const take = (room) => {
        const s = h.slots[room];
        if (s.wall.length) return s.wall.pop();
        if (!h.crateRoom.has(room) && s.mid.length) return s.mid.pop();
        return null;
      };
      const place = (room, obj) => {
        let rm = room, p = take(rm);
        // 자리가 없으면 그 방보다 앞 번호 방으로 (풀이 가능 유지)
        while (!p && rm > 0) { rm--; p = take(rm); }
        if (!p) return false;
        obj.room = rm; obj.x = h.rooms[rm].x + p[0]; obj.z = h.rooms[rm].z + p[1];
        h.objects.push(obj); return true;
      };
      let oi = 0;
      // 환풍구 먼저
      const nv = Math.max(1, Math.round(n * 0.5));
      shuf(r, h.rooms.map(x => x.id)).slice(0, nv).forEach(room => place(room, { id: `${t}-v${oi++}`, team: t, kind: 'vent' }));
      for (const q of h.noteQ) {
        if (q.box) place(q.room, { id: `${t}-o${oi++}`, team: t, kind: 'box', contains: { key: q.box.key, keyName: q.box.keyName } });
        else if (q.hide) place(q.room, { id: `${t}-o${oi++}`, team: t, kind: 'box', contains: { note: q.text } });
        else place(q.room, { id: `${t}-o${oi++}`, team: t, kind: 'note', text: q.text });
      }
      // 빈 상자 (헷갈리게)
      const empties = Math.round(1 + f * n);
      for (let e = 0; e < empties; e++) place(ri(r, 0, n - 1), { id: `${t}-o${oi++}`, team: t, kind: 'box', contains: null });
      // 자리 기록에 맞춰 needs 보정 (쪽지가 앞 방으로 밀렸을 수 있음) — 밀리면 더 쉬워질 뿐이라 그대로 둠
    }
    // 관찰실 쪽지 (내 쪽 절반에 상대 집 힌트)
    const obs = { A: [], B: [] };
    const OBS_SLOTS = [[3.6, -4.3], [2.0, -4.3], [0.8, -4.3], [3.6, 4.3], [2.0, 4.3], [0.8, 4.3], [4.4, -2.4], [4.4, 2.4]];
    for (const t of ['A', 'B']) {
      const sx = t === 'A' ? -1 : 1;
      obsNotes[t].forEach((text, i) => { const [lx, lz] = OBS_SLOTS[i % OBS_SLOTS.length]; obs[t].push({ id: `${t}-obs${i}`, team: t, room: 'obs', kind: 'poster', text, x: sx * lx, z: lz + (i >= OBS_SLOTS.length ? 0.6 : 0) }); });
    }

    const own = { speed: +(2.2 + 1.4 * f).toFixed(2), chase: +(3.7 + 1.3 * f).toFixed(2), vision: +(5 + 3 * f).toFixed(2) };
    const houses = {};
    for (const t of ['A', 'B']) {
      const h = H[t];
      houses[t] = { team: t, rooms: h.rooms.map(({ id, c, r: rr, parent, name, x, z, shape }) => ({ id, c, r: rr, parent, name, x, z, shape })), doors: h.doors, objects: h.objects, exitRoom: h.exitRoom, owner: Object.assign({ start: n - 1 }, own) };
    }
    return { stage, variant, digits: D, houses, obs };
  }

  const Maps = { generate, applyTf, ROOM_SIZE: S, CORR, PITCH, COLORS, TEAM_NAME };
  root.Maps = Maps;
  if (typeof module !== 'undefined' && module.exports) module.exports = Maps;
})(typeof window !== 'undefined' ? window : globalThis);
