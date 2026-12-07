// ===== 게임 진행: 이동 · 상호작용 · 몸짓 · 환풍구 · 집주인 · 유령 · 승패 =====
const VENT_MAX = 30, VENT_CD = 10;
const Game = {
  start(d) {
    this.d = d; this.P = d.players; this.over = false; this._escSent = false;
    this.map = Maps.generate(d.stage, d.variant);
    this.me = this.P.findIndex(p => p.id === Net.myId);
    this.myTeam = this.P[this.me].team;
    this.st = this.P.map(() => ({ s: 'alive', vent: null, ventAt: 0, ventOut: -99 }));
    this.boxes = {}; this.inv = { A: [], B: [] };
    this.now = 0; this.sendT = 0; this.ownT = 0; this.dlg = null; this.noteEl = null; this.poseEl = null; this.spec = this.me;

    World.build(this.map);
    const s = G.scene;
    // 1인칭 + 손전등
    G.fpMode = true; G.lookPitch = -0.05;
    s.add(G.camera);
    const fl = new THREE.SpotLight('#fff1d6', 0.8, 17, 0.5, 0.55, 1.4); fl.position.set(0.25, -0.25, 0);
    const ft = new THREE.Object3D(); ft.position.set(0, -0.15, -1); G.camera.add(fl, ft); fl.target = ft; this.flash = fl;
    // 캐릭터
    const cnt = { A: 0, B: 0 };
    this.av = this.P.map((p, i) => {
      const a = new Avatar(p.color, p.name); s.add(a.g);
      const r0 = this.map.houses[p.team].rooms[0], k = cnt[p.team]++;
      a.g.position.set(r0.x + ((k % 3) - 1) * 1.3, 0, r0.z + Math.floor(k / 3) * 1.3 - 0.8);
      a.g.rotation.y = p.team === 'A' ? Math.PI / 2 : -Math.PI / 2;
      return a;
    });
    // 집주인 모습
    this.ownAv = {};
    for (const t of ['A', 'B']) {
      const H = this.map.houses[t], st = H.rooms[H.owner.start];
      const a = new Avatar('#2a2233', null, { owner: true }); a.g.position.set(st.x, 0, st.z); s.add(a.g); this.ownAv[t] = a;
    }
    // 방장만 집주인 AI 실행
    if (Net.isHost) {
      this.owners = {};
      for (const t of ['A', 'B']) {
        const n = this.P.filter(p => p.team === t).length;
        this.owners[t] = new Owner(t, this.map.houses[t], n >= 4 ? 1.08 : 1);
      }
    }
    this.ctrl = new Controller(this.av[this.me], (ox, oz, x, z) => World.constrain(this.myTeam, ox, oz, x, z));
    G.camYaw = this.myTeam === 'A' ? -Math.PI / 2 : Math.PI / 2;
    G.onCanvasClick = () => Sound.start();
    this.buildHud();

    Net.onMsg = m => this.onMsg(m);
    Net.onHostMsg = null;
    Net.onLeave = id => { const i = this.P.findIndex(p => p.id === id); if (i >= 0 && !this.over) Net.emit({ t: 'left', i }); };
    Net.onHostLost = () => { if (!this.over) { this.over = true; toast('방장과 연결이 끊어졌어요.', 3000); setTimeout(() => App.toMenu(), 2000); } };
    G.onKey = e => this.onKey(e);
    G.update = dt => this.update(dt);
    toast('화면을 클릭하면 마우스로 둘러볼 수 있어요 · 관찰실(유리방)에서 몸짓으로 숫자를 주고받으세요 · 집주인은 5분 뒤 깨어나요', 6000);
  },

  // ---------- HUD ----------
  buildHud() {
    const hud = $('#hud'); hud.innerHTML = ''; hud.classList.remove('hidden');
    this.hInfo = h('div', { class: 'info panel dark' });
    this.hInv = h('div', { class: 'inv panel dark' });
    this.hPrompt = h('div', { class: 'prompt hidden' });
    this.hVent = h('div', { class: 'ventbar hidden' });
    this.hWake = h('div', { class: 'wake' }); this.wakeTxt = '';
    const chart = h('canvas', { width: 800, height: 170, class: 'chart' });
    const g = chart.getContext('2d');
    for (let n = 0; n < 10; n++) {
      const cx = 40 + n * 80; drawPose(g, cx, 72, 1.3, n);
      g.font = '30px Jua, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(String(n), cx, 162);
    }
    this.hChart = h('div', { class: 'chartbox panel dark' }, h('div', { class: 'cap' }, '숫자 자세표 · 숫자키 0~9로 자세 (노란 장갑 = 보는 쪽에서 오른쪽)'), chart);
    hud.append(this.hWake, this.hInfo, this.hInv, this.hPrompt, this.hVent, this.hChart,
      this.hMyPose = h('div', { class: 'mypose hidden' }),
      h('div', { class: 'cross' }),
      h('div', { class: 'keys' }, h('b', null, 'WASD'), ' 이동  ', h('b', null, '마우스'), ' 둘러보기(화면 클릭)  ', h('b', null, '←→'), ' 돌기  ', h('b', null, 'E'), ' 조사/열기  ', h('b', null, '0~9'), ' 숫자 자세  ', h('b', null, 'Tab'), ' 관전 대상 바꾸기'));
    this.refreshInfo(); this.refreshInv();
  },
  refreshInfo() {
    const icon = s => ({ alive: '🙂', ghost: '👻', out: '🚪', left: '❌' })[s];
    const team = t => h('div', { class: 'team' }, h('div', { class: 'tname' }, Maps.TEAM_NAME[t] + (t === this.myTeam ? ' (우리 집)' : '')),
      this.P.map((p, i) => p.team === t ? h('div', { class: 'pl' + (i === this.me ? ' me' : '') }, h('i', { style: 'background:' + p.color }), `${icon(this.st[i].s)} ${p.name}`) : null));
    this.hInfo.innerHTML = '';
    this.hInfo.append(h('div', { class: 'stage' }, `${this.d.stage}단계 · 맵 ${this.d.variant + 1}`), team('A'), team('B'));
  },
  refreshInv() {
    const ks = this.inv[this.myTeam];
    this.hInv.innerHTML = '';
    this.hInv.append(h('div', { class: 'cap' }, '우리 집 열쇠'), ks.length ? ks.map(k => h('div', null, '🔑 ' + k.name)) : h('div', { class: 'dim' }, '없음'));
  },
  showNote(text, title = '쪽지') {
    this.closeNote();
    this.setUi(true);
    this.noteEl = h('div', { class: 'notepanel panel' }, h('h3', null, title), h('div', { class: 'ntext' }, text), h('div', { class: 'small-tip' }, 'E 또는 Esc로 닫기'));
    $('#hud').append(this.noteEl);
  },
  closeNote() { if (this.noteEl) { this.noteEl.remove(); this.noteEl = null; this.setUi(false); } },
  setUi(open) { G.uiOpen = open; if (open) G.releaseMouse(); },

  // ---------- 입력 ----------
  alive() { return this.st[this.me].s === 'alive'; },
  onKey(e) {
    if (this.over) return;
    if (this.dlg && this.dlg.key(e)) return;
    if (e.code === 'Escape') { this.closeNote(); return; }
    if (e.code === 'Tab') { this.nextSpec(); return; }
    if (!this.alive()) return;
    const dm = /^(Digit|Numpad)(\d)$/.exec(e.code);
    if (dm) { this.doPose(+dm[2]); return; }
    if (e.code === 'KeyE') { if (this.noteEl) { this.closeNote(); return; } this.interact(); }
  },
  doPose(n) {
    if (this.st[this.me].vent || this.poseCd > 0) return;
    this.poseCd = 0.4;
    const a = this.av[this.me];
    let ry = a.g.rotation.y;
    if (World.zone(this.myTeam, a.pos.x, a.pos.z) === 'obs') ry = this.myTeam === 'A' ? Math.PI / 2 : -Math.PI / 2; // 유리벽 쪽 보기
    a.g.rotation.y = ry;
    Net.emit({ t: 'pose', i: this.me, n, ry });
    // 1인칭이라 내 자세는 화면 위에 작게 보여 줌
    this.hMyPose.innerHTML = ''; const cv = h('canvas', { width: 90, height: 110 }); drawPose(cv.getContext('2d'), 45, 50, 1.4, n);
    this.hMyPose.append(h('div', null, '내 자세'), cv, h('div', { class: 'big' }, String(n))); this.hMyPose.classList.remove('hidden');
    clearTimeout(this._mp); this._mp = setTimeout(() => this.hMyPose.classList.add('hidden'), 3000);
  },
  // 가까운 조사 대상
  targets() {
    const t = this.myTeam, H = this.map.houses[t], list = [];
    for (const o of H.objects) if (o.kind !== 'crate') list.push({ o, x: o.x, z: o.z, r: 1.5 });
    for (const o of this.map.obs[t]) list.push({ o, x: o.x, z: o.z, r: 1.5 });
    for (const d of H.doors) if (d.lock && !World.doorMesh[d.id].open) list.push({ d, x: d.x, z: d.z, r: 1.7 });
    return list;
  },
  // 가까이 있고 바라보는 쪽에 있는 것
  nearest() {
    const p = this.av[this.me].pos, fx = -Math.sin(G.camYaw), fz = -Math.cos(G.camYaw); let best = null, bd = 1e9;
    for (const it of this.targets()) {
      const dx = it.x - p.x, dz = it.z - p.z, dd = Math.hypot(dx, dz);
      if (dd > it.r + 0.4 || (dd > 0.9 && (dx * fx + dz * fz) / dd < 0.45)) continue;
      if (dd < bd) { bd = dd; best = it; }
    }
    return best;
  },
  promptText(it) {
    if (this.st[this.me].vent) return 'E: 환풍구에서 나가기';
    if (!it) return '';
    if (it.d) return it.d.lock.type === 'key' ? `E: ${it.d.lock.no}번 문 열쇠로 열기` : `E: ${it.d.kind === 'exit' ? '탈출문' : it.d.lock.no + '번 문'} 비밀번호 넣기`;
    const o = it.o;
    if (o.kind === 'note' || o.kind === 'poster') return 'E: 쪽지 읽기';
    if (o.kind === 'box') return this.boxes[o.id] ? 'E: 상자 다시 보기' : 'E: 상자 열기';
    if (o.kind === 'vent') return 'E: 환풍구에 숨기';
    return '';
  },
  interact() {
    const me = this.st[this.me];
    if (me.vent) { this.ventOut(); return; }
    const it = this.nearest(); if (!it) return;
    if (it.d) return this.useDoor(it.d);
    const o = it.o;
    if (o.kind === 'note' || o.kind === 'poster') this.showNote(o.text, o.kind === 'poster' ? '관찰실 쪽지' : '쪽지');
    else if (o.kind === 'box') {
      if (!this.boxes[o.id]) Net.emit({ t: 'took', obj: o.id, team: this.myTeam, by: this.me });
      else this.showBox(o);
    } else if (o.kind === 'vent') this.ventIn(o);
  },
  showBox(o) {
    const c = o.contains;
    if (!c) toast('빈 상자예요');
    else if (c.key) toast(`🔑 ${c.keyName} — 우리 집 열쇠 목록에 들어갔어요`);
    else this.showNote(c.note, '상자 속 쪽지');
  },
  useDoor(d) {
    const L = d.lock;
    if (L.type === 'key') {
      if (this.inv[this.myTeam].some(k => k.key === L.key)) Net.emit({ t: 'open', door: d.id, team: this.myTeam });
      else { toast(`${L.no}번 열쇠가 필요해요`); }
      return;
    }
    this.ctrl.locked = true;
    this.dlg = codeDialog({
      title: d.kind === 'exit' ? '🚪 탈출문' : `🔒 ${L.no}번 문`, text: L.text, count: L.digits,
      onTry: v => {
        if (v.every((x, k) => x === L.code[k])) { Net.emit({ t: 'open', door: d.id, team: this.myTeam }); return true; }
        const p = this.av[this.me].pos; Net.emit({ t: 'noise', team: this.myTeam, x: p.x, z: p.z });
        return '틀렸어요! 쿵… 집주인이 소리를 들었을지도 몰라요';
      },
      onClose: () => { this.dlg = null; this.ctrl.locked = false; this.setUi(false); },
    });
    this.setUi(true);
  },
  ventIn(o) {
    const me = this.st[this.me];
    const left = me.ventOut + VENT_CD - this.now;
    if (left > 0) { toast(`환풍구 쿨타임 ${Math.ceil(left)}초`); return; }
    Net.emit({ t: 'vent', i: this.me, v: o.id, x: o.x, z: o.z, team: this.myTeam });
  },
  ventOut() { Net.emit({ t: 'unvent', i: this.me }); },
  nextSpec() {
    if (this.alive()) return;
    const n = this.P.length;
    for (let k = 1; k <= n; k++) { const j = (this.spec + k) % n; if (this.st[j].s === 'alive') { this.spec = j; toast(`👀 ${this.P[j].name} 관전 중`); return; } }
  },

  // ---------- 메시지 ----------
  onMsg(m) {
    if (this.over && m.t !== 'end') return;
    const st = this.st;
    switch (m.t) {
      case 'pos': if (m.i !== this.me) this.av[m.i].target = m; break;
      case 'pose': { const a = this.av[m.i]; a.setPose(m.n); if (m.i !== this.me) { a.g.rotation.y = m.ry; if (a.target) a.target.ry = m.ry; } break; }
      case 'open':
        if (!World.doorMesh[m.door] || World.doorMesh[m.door].open) break;
        World.setDoorOpen(m.door, true);
        if (m.team === this.myTeam) toast(World.doorMesh[m.door].d.kind === 'exit' ? '🚪 탈출문이 열렸어요! 밖으로 나가세요' : '🔓 문이 열렸어요!');
        if (Net.isHost) this.checkEnd();
        break;
      case 'took': {
        if (this.boxes[m.obj]) break;
        this.boxes[m.obj] = true; World.openBox(m.obj);
        const o = this.map.houses[m.team].objects.find(x => x.id === m.obj);
        if (o && o.contains && o.contains.key && !this.inv[m.team].some(k => k.key === o.contains.key)) { this.inv[m.team].push({ key: o.contains.key, name: o.contains.keyName }); this.refreshInv(); }
        if (m.by === this.me) this.showBox(o);
        break;
      }
      case 'noise': if (Net.isHost) this.owners[m.team].hear(m.x, m.z); break;
      case 'vent':
        if (st[m.i].s !== 'alive' || st[m.i].vent) break;
        st[m.i].vent = { id: m.v, x: m.x, z: m.z }; st[m.i].ventAt = this.now;
        if (m.i === this.me) { this.av[m.i].g.position.set(m.x, 0, m.z); this.ctrl.locked = true; toast('환풍구에 숨었어요 (최대 30초)'); }
        if (Net.isHost) this.owners[m.team].onVent(m.i, m.x, m.z);
        break;
      case 'unvent':
        if (!st[m.i].vent) break;
        st[m.i].vent = null; st[m.i].ventOut = this.now;
        if (m.i === this.me) { this.ctrl.locked = !!this.dlg; }
        break;
      case 'own':
        for (const t of ['A', 'B']) { const a = this.ownAv[t]; a.target = { x: m[t][0], z: m[t][1], ry: m[t][2], y: 0 }; }
        break;
      case 'caught':
        if (st[m.i].s !== 'alive') break;
        st[m.i].s = 'ghost'; st[m.i].vent = null;
        if (m.i === this.me) { toast('👻 집주인에게 잡혔어요! 유령이 되어 관전해요 (Tab으로 대상 바꾸기)', 4500); this.closeAll(); this.nextSpec(); }
        else toast(`👻 ${this.P[m.i].name} 님이 잡혔어요`);
        this.refreshInfo(); if (Net.isHost) this.checkEnd();
        break;
      case 'esc':
        if (st[m.i].s !== 'alive') break;
        st[m.i].s = 'out'; st[m.i].vent = null;
        if (m.i === this.me) { toast('🎉 탈출했어요! 다른 친구들을 관전해요 (Tab)', 4000); this.closeAll(); this.nextSpec(); }
        else toast(`🚪 ${this.P[m.i].name} 님이 탈출했어요`);
        this.refreshInfo(); if (Net.isHost) this.checkEnd();
        break;
      case 'left':
        if (st[m.i].s === 'alive') st[m.i].s = 'left';
        toast(`${this.P[m.i].name} 님이 나갔어요`); this.refreshInfo(); if (Net.isHost) this.checkEnd();
        break;
      case 'end': this.finish(m); break;
    }
  },
  closeAll() { if (this.dlg) this.dlg.close(); this.closeNote(); this.ctrl.locked = true; },

  // 방장: 끝났는지 확인
  checkEnd() {
    if (this.over) return;
    const teams = ['A', 'B'].filter(t => this.P.some(p => p.team === t));
    for (const t of teams) {
      const ids = this.P.map((p, i) => i).filter(i => this.P[i].team === t);
      if (ids.every(i => this.st[i].s === 'ghost' || this.st[i].s === 'left')) {
        Net.emit({ t: 'end', win: false, why: `${Maps.TEAM_NAME[t]} 사람들이 모두 집주인에게 잡혔어요` }); return;
      }
    }
    const exitsOpen = teams.length === 2 && teams.every(t => World.doorMesh[t + '-dexit'].open);
    const nobodyInside = this.st.every(s => s.s !== 'alive');
    if (exitsOpen && nobodyInside) Net.emit({ t: 'end', win: true, why: '두 집 모두 탈출했어요!' });
  },
  finish(m) {
    if (this.over) return; this.over = true;
    this.closeAll();
    if (m.win) { try { const c = +localStorage.getItem('coopesc-clear') || 0; if (this.d.stage > c) localStorage.setItem('coopesc-clear', this.d.stage); } catch (e) { } }
    $('#result-title').textContent = m.win ? `🎉 ${this.d.stage}단계 성공!` : '💀 실패';
    $('#result-sub').textContent = m.why;
    $('#result').classList.remove('hidden');
    setTimeout(() => { $('#result').classList.add('hidden'); App.backToRoom(); }, 6000);
  },

  // ---------- 매 프레임 ----------
  update(dt) {
    this.now += dt; this.poseCd = (this.poseCd || 0) - dt;
    this.showWake();
    const me = this.st[this.me], myAv = this.av[this.me];
    // 내 캐릭터
    if (me.s === 'alive') {
      if (!me.vent) this.ctrl.update(dt); else myAv.animate(dt);
      if (me.vent && this.now - me.ventAt >= VENT_MAX) { this.ventOut(); me.ventAt = this.now + 999; toast('30초가 지나 환풍구에서 나왔어요'); }
      this.sendT -= dt;
      if (this.sendT <= 0) { this.sendT = 0.1; const p = myAv.pos; Net.emit({ t: 'pos', i: this.me, x: +p.x.toFixed(2), z: +p.z.toFixed(2), ry: +myAv.g.rotation.y.toFixed(2) }); }
      if (!this.over && World.doorMesh[this.myTeam + '-dexit'].open && World.beyondExit(this.myTeam, myAv.pos.x, myAv.pos.z)) { if (!this._escSent) { this._escSent = true; Net.emit({ t: 'esc', i: this.me }); } }
    }
    this.av.forEach((a, i) => { if (i !== this.me) { a.netUpdate(dt); a.animate(dt); } });
    // 방장: 집주인
    if (Net.isHost && !this.over) {
      for (const t of ['A', 'B']) {
        const ps = [];
        this.P.forEach((p, i) => {
          if (p.team !== t || this.st[i].s !== 'alive') return;
          const q = i === this.me ? this.av[i].pos : (this.av[i].target || this.av[i].pos);
          ps.push({ i, x: q.x, z: q.z, zone: World.zone(t, q.x, q.z), hidden: !!this.st[i].vent });
        });
        const caught = this.owners[t].update(dt, ps);
        caught.forEach(i => Net.emit({ t: 'caught', i }));
      }
      this.ownT -= dt;
      if (this.ownT <= 0) { this.ownT = 0.1; const o = this.owners; Net.emit({ t: 'own', A: [+o.A.x.toFixed(2), +o.A.z.toFixed(2), +o.A.ry.toFixed(2)], B: [+o.B.x.toFixed(2), +o.B.z.toFixed(2), +o.B.ry.toFixed(2)] }); }
    }
    for (const t of ['A', 'B']) { const a = this.ownAv[t]; a.netUpdate(dt); a.animate(dt); }
    // 누구 눈으로 볼지
    if (this.st[this.spec].s !== 'alive' && this.spec !== this.me) this.nextSpec();
    const vi = me.s === 'alive' ? this.me : this.spec;
    const vt = this.P[vi].team, vp = this.av[vi].pos, vz = World.zone(vt, vp.x, vp.z);
    World.setView(vt);
    this.av.forEach((a, i) => {
      const s = this.st[i];
      let vis = s.s === 'alive' && !s.vent;
      if (vis && this.P[i].team !== vt) vis = vz === 'obs' && World.zone(this.P[i].team, a.pos.x, a.pos.z) === 'obs';
      if (i === vi) vis = false; // 1인칭: 내 눈(또는 관전 대상의 눈)으로 보니 그 몸은 숨김
      a.g.visible = vis;
    });
    const awake = this.ownersAwake(); this.ownAv.A.g.visible = awake && vt === 'A'; this.ownAv.B.g.visible = awake && vt === 'B'; // 집주인은 깨어난 뒤에만 보임
    World.tick(dt);
    if (vi !== this.me) G.camYaw = this.av[vi].g.rotation.y - Math.PI;
    G.firstPerson(vp, vi === this.me && me.vent ? 0.35 : 1.6);
    // 안내 문구 · 환풍구 표시
    if (me.s === 'alive') {
      const txt = this.dlg ? '' : this.promptText(this.nearest());
      this.hPrompt.textContent = txt; this.hPrompt.classList.toggle('hidden', !txt);
      if (me.vent) { this.hVent.textContent = `🫥 환풍구 속 · ${Math.max(0, Math.ceil(VENT_MAX - (this.now - me.ventAt)))}초 남음`; this.hVent.classList.remove('hidden'); }
      else if (me.ventOut + VENT_CD > this.now) { this.hVent.textContent = `환풍구 쿨타임 ${Math.ceil(me.ventOut + VENT_CD - this.now)}초`; this.hVent.classList.remove('hidden'); }
      else this.hVent.classList.add('hidden');
      // 집주인이 가까우면 경고
      const o = this.ownAv[this.myTeam].pos, dd = Math.hypot(o.x - myAv.pos.x, o.z - myAv.pos.z);
      const danger = dd < 7 && this.ownersAwake() && World.zone(this.myTeam, myAv.pos.x, myAv.pos.z) !== 'obs';
      document.body.classList.toggle('danger', danger && !me.vent);
      this.beatT = (this.beatT || 0) - dt;
      if (danger && this.beatT <= 0) { Sound.heartbeat(); this.beatT = 0.45 + dd * 0.08; }
    } else { this.hPrompt.classList.add('hidden'); this.hVent.classList.add('hidden'); document.body.classList.remove('danger'); }
  },
  // 화면 위: 집주인이 나오기까지 남은 시간
  showWake() {
    const left = Math.ceil(Owner.WAKE - this.now);
    let txt, cls = 'wake';
    if (Owner.calm) txt = '집주인이 잠들어 있어요 (시험 모드)';
    else if (left > 0) { txt = `집주인이 나오기까지 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (left <= 30) cls += ' soon'; }
    else { txt = '집주인이 돌아다니고 있어요!'; cls += ' awake'; }
    if (txt !== this.wakeTxt) { this.wakeTxt = txt; this.hWake.textContent = txt; this.hWake.className = cls; }
  },
  ownersAwake() { return this.now > Owner.WAKE && !Owner.calm; },
  stop() { if (Sound.droneGain) Sound.droneGain.gain.value = 0; G.fpMode = false; G.uiOpen = false; G.releaseMouse(); G.onCanvasClick = null; G.update = null; G.onKey = null; document.body.classList.remove('danger'); $('#hud').classList.add('hidden'); $('#hud').innerHTML = ''; },
};

// ===== 소리: 집주인이 가까우면 심장 소리 (첫 클릭 뒤에 켜짐) =====
const Sound = {
  ctx: null,
  start() { if (this.ctx) { if (this.droneGain) this.droneGain.gain.value = 0.025; return; } try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.drone(); } catch (e) { } },
  beat(at, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(70, at); o.frequency.exponentialRampToValueAtTime(38, at + 0.16);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    o.connect(g).connect(c.destination); o.start(at); o.stop(at + 0.22);
  },
  heartbeat() { if (!this.ctx) return; const t = this.ctx.currentTime; this.beat(t, 0.5); this.beat(t + 0.17, 0.35); },
  // 낮게 웅웅거리는 집 소리
  drone() {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0.025; g.connect(c.destination);
    for (const f of [41, 61.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; o.connect(lp).connect(g); o.start(); }
    this.droneGain = g;
  },
};
