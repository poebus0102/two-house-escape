// ===== 게임 진행: 이동 · 살펴보기 · 자물쇠 · 가방 · 몸짓 · 환풍구 · 집주인 · 유령 · 승패 =====
const VENT_MAX = 30, VENT_CD = 10;
const Game = {
  start(d) {
    this.d = d; this.P = d.players; this.over = false; this._escSent = false;
    this.map = d.tutorial ? Maps.tutorial() : Maps.generate(d.stage, d.variant);
    this.me = this.P.findIndex(p => p.id === Net.myId);
    this.myTeam = this.P[this.me].team;
    this.st = this.P.map(() => ({ s: 'alive', vent: null, ventAt: 0, ventOut: -99 }));
    this.solved = { A: new Set(), B: new Set() }; this.inv = { A: [], B: [] }; this.taken = new Set();
    this.now = 0; this.sendT = 0; this.ownT = 0; this.panel = null; this.spec = this.me; this.uv = false;

    World.build(this.map);
    const s = G.scene;
    G.fpMode = true; G.lookPitch = -0.05;
    s.add(G.camera);
    const fl = new THREE.SpotLight('#fff1d6', 0.7, 16, 0.5, 0.55, 1.4); fl.position.set(0.25, -0.25, 0);
    const ft = new THREE.Object3D(); ft.position.set(0, -0.15, -1); G.camera.add(fl, ft); fl.target = ft; this.flash = fl;
    const cnt = { A: 0, B: 0 };
    this.av = this.P.map(p => {
      const a = new Avatar(p.color, p.name); s.add(a.g);
      const r0 = this.map.houses[p.team].rooms[0], k = cnt[p.team]++;
      a.g.position.set(r0.x + ((k % 3) - 1) * 1.2, 0, r0.z + Math.floor(k / 3) * 1.2 - 0.6);
      a.g.rotation.y = p.team === 'A' ? Math.PI / 2 : -Math.PI / 2;
      return a;
    });
    this.ownAv = {};
    for (const t of ['A', 'B']) {
      const H = this.map.houses[t], st = H.rooms[H.owner.start];
      const a = new Avatar('#2a2233', null, { owner: true }); a.g.position.set(st.x, 0, st.z); s.add(a.g); this.ownAv[t] = a;
    }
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
    this.tut = d.tutorial ? Tutorial : null;
    if (this.tut) this.tut.start(this);
    else toast('화면을 클릭하면 마우스로 둘러볼 수 있어요 · 집주인은 5분 뒤 깨어나요', 5000);
  },
  house(t = this.myTeam) { return this.map.houses[t]; },
  fire(ev, data) { if (this.tut) this.tut.event(ev, data); },

  // ---------- HUD ----------
  buildHud() {
    const hud = $('#hud'); hud.innerHTML = ''; hud.classList.remove('hidden');
    this.hInfo = h('div', { class: 'info panel dark' });
    this.hInv = h('div', { class: 'inv panel dark' });
    this.hPrompt = h('div', { class: 'prompt hidden' });
    this.hVent = h('div', { class: 'ventbar hidden' });
    this.hWake = h('div', { class: 'wake' }); this.wakeTxt = '';
    this.hKeys = h('div', { class: 'keys' });
    hud.append(this.hWake, this.hInfo, this.hInv, this.hPrompt, this.hVent,
      this.hMyPose = h('div', { class: 'mypose hidden' }), h('div', { class: 'cross' }), this.hKeys);
    this.refreshInfo(); this.refreshInv();
  },
  refreshKeys() {
    const k = (a, b) => [h('b', null, a), ' ' + b + '  '];
    this.hKeys.innerHTML = '';
    this.hKeys.append(...k('WASD', '이동'), ...k('마우스', '둘러보기(화면 클릭)'), ...k('E', '살펴보기'), ...k('Q', '가방'),
      ...(this.hasUV() ? k('F', '보라 불빛') : []), ...k('0~9', '몸짓'), ...k('Tab', '관전'));
  },
  refreshInfo() {
    const icon = s => ({ alive: '🙂', ghost: '👻', out: '🚪', left: '❌' })[s];
    const team = t => h('div', { class: 'team' }, h('div', { class: 'tname' }, Maps.TEAM_NAME[t] + (t === this.myTeam ? ' (우리 집)' : '')),
      this.P.map((p, i) => p.team === t ? h('div', { class: 'pl' + (i === this.me ? ' me' : '') }, h('i', { style: 'background:' + p.color }), `${icon(this.st[i].s)} ${p.name}`) : null));
    this.hInfo.innerHTML = '';
    this.hInfo.append(h('div', { class: 'stage' }, this.d.tutorial ? '연습' : `${this.d.stage}단계 · 맵 ${this.d.variant + 1}`), team('A'), ...(this.P.some(p => p.team === 'B') ? [team('B')] : []));
  },
  itemCanvas(it, w = 120, hh = 60) { return Clues.canvas(w, hh, (g, cw, ch) => Clues.drawItem(g, cw, ch, it)); },
  refreshInv() {
    const H = this.house(), ids = this.inv[this.myTeam];
    this.hInv.innerHTML = '';
    this.hInv.append(h('div', { class: 'cap' }, '우리 집 가방 (Q)'));
    if (!ids.length) this.hInv.append(h('div', { class: 'dim' }, '비어 있음'));
    else this.hInv.append(h('div', { class: 'invrow' }, ids.map(id => this.itemCanvas(H.items[id], 84, 42))));
    this.refreshKeys();
  },
  hasUV() { const H = this.house(); return this.inv[this.myTeam].some(id => H.items[id].kind === 'uv'); },
  setUi(open) { G.uiOpen = open; if (open) G.releaseMouse(); this.ctrl.locked = open || !!this.st[this.me].vent; },
  closePanel() { if (this.panel) { const p = this.panel; this.panel = null; p.el.remove(); this.setUi(false); } },
  openPanel(el, key) { this.closePanel(); $('#hud').append(el); this.panel = { el, key }; this.setUi(true); },

  // 크게 보기 (벽 그림 · 가방 속 물건)
  inspect(canvas, extra) {
    canvas.classList.add('bigcv');
    this.openPanel(h('div', { class: 'inspect panel' }, canvas, extra || null, h('div', { class: 'small-tip' }, 'E 또는 Esc로 닫기')), null);
  },
  openBag() {
    const H = this.house(), ids = this.inv[this.myTeam];
    const list = ids.length ? ids.map(id => { const it = H.items[id], cv = this.itemCanvas(it, 320, 160); return h('div', { class: 'bagitem', onclick: () => this.inspect(this.itemCanvas(it, 720, 360)) }, cv); }) : [h('div', { class: 'dim' }, '아직 아무것도 없어요')];
    this.openPanel(h('div', { class: 'bag panel' }, h('h3', null, '우리 집 가방'), h('div', { class: 'baggrid' }, list), h('div', { class: 'small-tip' }, '눌러서 크게 보기 · Q 또는 Esc로 닫기')), null);
  },

  // ---------- 자물쇠 창 ----------
  // host: 문 또는 상자·금고. 자물쇠 그림 + 입력 장치. 설명 글은 없음
  openLocks(host) {
    const H = this.house(), team = this.myTeam, solved = this.solved[team];
    const box = h('div', { class: 'panel lock-ui' });
    const widgets = [];
    const msg = h('div', { class: 'msg' });
    const render = () => {
      box.innerHTML = '';
      widgets.length = 0;
      for (const id of host.locks) {
        const L = H.locks[id], done = solved.has(id);
        const glyph = Clues.canvas(520, 200, (g, w, hh) => { g.fillStyle = '#e9e0cc'; Clues.rr(g, 0, 0, w, hh, 18); g.fill(); Clues.drawLock(g, w, hh, L, H); });
        glyph.className = 'glyph';
        const sec = h('div', { class: 'lsec' + (done ? ' done' : '') }, glyph);
        if (done) sec.append(h('div', { class: 'okmark' }, '✓'));
        else { const w = this.widget(L, () => this.tryLock(L, w, msg, box)); widgets.push(w); sec.append(w.el); }
        box.append(sec);
      }
      if (host.items && host.locks.every(id => solved.has(id))) box.append(h('div', { class: 'dim' }, '비어 있어요'));
      box.append(msg, h('div', { class: 'btn-row' }, h('button', { class: 'wbtn', onclick: () => this.closePanel() }, '닫기 (Esc)')));
    };
    render();
    this.lockView = { host, render };
    this.openPanel(box, e => { const w = widgets[0]; return w ? w.key(e) : false; });
  },
  tryLock(L, w, msg, box) {
    const v = w.value();
    if (L.type === 'key') {
      const H = this.house(), ok = this.inv[this.myTeam].some(id => H.items[id].kind === 'key' && H.items[id].color === L.code[0]);
      if (ok) { Net.emit({ t: 'unlock', team: this.myTeam, lock: L.id }); return; }
    } else if (v.length === L.code.length && v.every((x, k) => x === L.code[k])) { Net.emit({ t: 'unlock', team: this.myTeam, lock: L.id }); return; }
    const p = this.av[this.me].pos; Net.emit({ t: 'noise', team: this.myTeam, x: p.x, z: p.z });
    msg.textContent = '덜컥… (소리가 났어요)'; box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
  },
  // 입력 장치: 숫자 다이얼 / 방향 버튼 / 색 버튼 / 열쇠 구멍
  widget(L, submit) {
    const n = L.code.length;
    if (L.type === 'digits') {
      const vals = Array(n).fill(0), nums = []; let cur = 0;
      const mark = () => nums.forEach((x, i) => x.classList.toggle('cur', i === cur));
      const set = (i, v) => { vals[i] = (v + 10) % 10; nums[i].textContent = vals[i]; };
      const el = h('div', null, h('div', { class: 'dials' }, vals.map((v, i) => {
        const x = h('div', { class: 'num', onclick: () => { cur = i; mark(); } }, '0'); nums.push(x);
        return h('div', { class: 'dial' }, h('button', { onclick: () => set(i, vals[i] + 1) }, '▲'), x, h('button', { onclick: () => set(i, vals[i] - 1) }, '▼'));
      })), h('div', { class: 'btn-row' }, h('button', { class: 'wbtn green', onclick: submit }, '열기 (Enter)')));
      mark();
      return {
        el, value: () => vals.slice(),
        key: e => {
          const m = /^(Digit|Numpad)(\d)$/.exec(e.code);
          if (m) { set(cur, +m[2]); cur = Math.min(n - 1, cur + 1); mark(); return true; }
          if (e.code === 'Backspace' || e.code === 'ArrowLeft') { cur = Math.max(0, cur - 1); mark(); return true; }
          if (e.code === 'ArrowRight') { cur = Math.min(n - 1, cur + 1); mark(); return true; }
          if (e.code === 'ArrowUp') { set(cur, vals[cur] + 1); return true; }
          if (e.code === 'ArrowDown') { set(cur, vals[cur] - 1); return true; }
          if (e.code === 'Enter' || e.code === 'NumpadEnter') { submit(); return true; }
          return false;
        },
      };
    }
    if (L.type === 'dir' || L.type === 'color') {
      const seq = [], slots = h('div', { class: 'slots' });
      const ARW = { U: '↑', D: '↓', L: '←', R: '→' };
      const draw = () => { slots.innerHTML = ''; for (let i = 0; i < n; i++) { const v = seq[i]; slots.append(L.type === 'dir' ? h('div', { class: 'slot' }, v ? ARW[v] : '') : h('div', { class: 'slot', style: v ? 'background:' + Clues.COL[v] : '' })); } };
      const add = v => { if (seq.length < n) seq.push(v); draw(); };
      const opts = L.type === 'dir' ? ['U', 'L', 'D', 'R'] : Object.keys(Clues.COL);
      const btns = h('div', { class: 'pad ' + L.type }, opts.map(v => L.type === 'dir' ? h('button', { class: 'pbtn', onclick: () => add(v) }, ARW[v]) : h('button', { class: 'pbtn cbtn', style: 'background:' + Clues.COL[v], onclick: () => add(v) })));
      draw();
      const el = h('div', null, slots, btns, h('div', { class: 'btn-row' }, h('button', { class: 'wbtn', onclick: () => { seq.length = 0; draw(); } }, '지우기'), h('button', { class: 'wbtn green', onclick: submit }, '열기 (Enter)')));
      const KEY = { ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D', ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R' };
      return {
        el, value: () => seq.slice(),
        key: e => {
          if (L.type === 'dir' && KEY[e.code]) { add(KEY[e.code]); return true; }
          const m = /^Digit([1-5])$/.exec(e.code); if (L.type === 'color' && m) { add(opts[+m[1] - 1]); return true; }
          if (e.code === 'Backspace') { seq.pop(); draw(); return true; }
          if (e.code === 'Enter' || e.code === 'NumpadEnter') { submit(); return true; }
          return false;
        },
      };
    }
    // 열쇠
    const el = h('div', { class: 'btn-row' }, h('button', { class: 'wbtn green', onclick: submit }, '열쇠 넣기 (Enter)'));
    return { el, value: () => [], key: e => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { submit(); return true; } return false; } };
  },

  // ---------- 입력 ----------
  alive() { return this.st[this.me].s === 'alive'; },
  onKey(e) {
    if (this.over) return;
    if (this.panel) {
      if (this.panel.key && this.panel.key(e)) return;
      if (e.code === 'Escape' || e.code === 'KeyE' || (e.code === 'KeyQ' && this.panel.el.classList.contains('bag'))) this.closePanel();
      return;
    }
    if (e.code === 'Tab') { this.nextSpec(); return; }
    if (!this.alive()) return;
    const dm = /^(Digit|Numpad)(\d)$/.exec(e.code);
    if (dm) { this.doPose(+dm[2]); return; }
    if (e.code === 'KeyE') this.interact();
    else if (e.code === 'KeyQ') this.openBag();
    else if (e.code === 'KeyF' && this.hasUV()) { this.uv = !this.uv; this.flash.color.set(this.uv ? '#c070ff' : '#fff1d6'); this.flash.intensity = this.uv ? 1.4 : 0.7; this.fire('uv', this.uv); }
  },
  doPose(n) {
    if (this.st[this.me].vent || this.poseCd > 0) return;
    this.poseCd = 0.4;
    const a = this.av[this.me];
    let ry = a.g.rotation.y;
    if (World.zone(this.myTeam, a.pos.x, a.pos.z) === 'obs') ry = this.myTeam === 'A' ? Math.PI / 2 : -Math.PI / 2; // 유리벽 쪽 보기
    a.g.rotation.y = ry;
    Net.emit({ t: 'pose', i: this.me, n, ry });
    this.hMyPose.innerHTML = ''; const cv = h('canvas', { width: 90, height: 110 }); drawPose(cv.getContext('2d'), 45, 50, 1.4, n);
    this.hMyPose.append(h('div', null, '내 자세'), cv, h('div', { class: 'big' }, String(n))); this.hMyPose.classList.remove('hidden');
    clearTimeout(this._mp); this._mp = setTimeout(() => this.hMyPose.classList.add('hidden'), 3000);
    this.fire('pose', { n, zone: World.zone(this.myTeam, a.pos.x, a.pos.z) });
  },
  // 가까운 살펴볼 것
  targets() {
    const t = this.myTeam, H = this.house(), list = [], solved = this.solved[t];
    for (const d of H.decor) if (d.kind !== 'uvtext' || this.uv) list.push({ decor: d, x: d.x, z: d.z, r: 1.9 });
    for (const id in H.items) { const it = H.items[id]; if (it.in === undefined && it.room !== undefined && !this.taken.has(id)) list.push({ item: it, x: it.x, z: it.z, r: 1.7 }); }
    for (const c of H.containers) list.push({ cont: c, x: c.x, z: c.z, r: 1.6 });
    for (const d of H.doors) if (d.locks.length && !World.doorMesh[d.id].open) list.push({ door: d, x: d.x, z: d.z, r: 1.8 });
    for (const v of H.vents) list.push({ vent: v, x: v.x, z: v.z, r: 1.4 });
    return list;
  },
  nearest() {
    const p = this.av[this.me].pos, fx = -Math.sin(G.camYaw), fz = -Math.cos(G.camYaw); let best = null, bs = 1e9;
    for (const it of this.targets()) {
      const dx = it.x - p.x, dz = it.z - p.z, dd = Math.hypot(dx, dz);
      if (dd > it.r) continue;
      const dot = dd > 0.01 ? (dx * fx + dz * fz) / dd : 1;
      if (dd > 0.8 && dot < 0.5) continue;
      const sc = dd - dot * 1.5;
      if (sc < bs) { bs = sc; best = it; }
    }
    return best;
  },
  promptText(it) {
    if (this.st[this.me].vent) return 'E: 환풍구에서 나가기';
    if (!it) return '';
    if (it.vent) return 'E: 환풍구에 숨기';
    return 'E: 살펴보기';
  },
  interact() {
    const me = this.st[this.me];
    if (me.vent) { this.ventOut(); return; }
    const it = this.nearest(); if (!it) return;
    const H = this.house();
    if (it.decor) { const [w, hh] = Clues.DECOR_SIZE[it.decor.kind], sc = 560 / Math.max(w, hh); this.inspect(Clues.canvas(Math.round(w * sc), Math.round(hh * sc), (g, cw, ch) => { if (it.decor.kind === 'uvtext') { g.fillStyle = '#1a1024'; g.fillRect(0, 0, cw, ch); } Clues.drawDecor(g, cw, ch, it.decor, H, true); })); this.fire('look', it.decor); }
    else if (it.item) Net.emit({ t: 'take', team: this.myTeam, item: it.item.id, by: this.me });
    else if (it.cont) { this.openLocks(it.cont); this.fire('lookLock', it.cont); }
    else if (it.door) { this.openLocks(it.door); this.fire('lookLock', it.door); }
    else if (it.vent) this.ventIn(it.vent);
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
  giveItem(team, id) {
    if (this.inv[team].includes(id)) return false;
    this.inv[team].push(id); if (team === this.myTeam) this.refreshInv();
    return true;
  },

  // ---------- 메시지 ----------
  onMsg(m) {
    if (this.over && m.t !== 'end') return;
    const st = this.st;
    switch (m.t) {
      case 'pos': if (m.i !== this.me) this.av[m.i].target = m; break;
      case 'pose': { const a = this.av[m.i]; a.setPose(m.n); if (m.i !== this.me) { a.g.rotation.y = m.ry; if (a.target) a.target.ry = m.ry; } break; }
      case 'unlock': {
        const S = this.solved[m.team]; if (S.has(m.lock)) break;
        S.add(m.lock);
        const H = this.map.houses[m.team];
        for (const d of H.doors) if (d.locks.includes(m.lock) && d.locks.every(l => S.has(l)) && !World.doorMesh[d.id].open) {
          World.setDoorOpen(d.id, true);
          if (m.team === this.myTeam) { toast(d.kind === 'exit' ? '🚪 바깥 공기가 느껴져요!' : '철컥! 문이 열렸어요'); this.fire('door', d); }
        }
        for (const c of H.containers) if (c.locks.includes(m.lock) && c.locks.every(l => S.has(l))) {
          World.openContainer(c.id);
          const got = c.items.filter(id => this.giveItem(m.team, id));
          if (m.team === this.myTeam) { toast(got.length ? '덜컹! 안에 무언가 있었어요 — 가방(Q)에 넣었어요' : '덜컹! 열렸어요'); this.fire('cont', c); }
        }
        if (this.panel && this.lockView && this.panel.el.classList.contains('lock-ui') && m.team === this.myTeam) {
          const host = this.lockView.host;
          if (host.locks.every(l => S.has(l))) this.closePanel(); else this.lockView.render();
        }
        if (Net.isHost) this.checkEnd();
        break;
      }
      case 'take': {
        if (this.taken.has(m.item)) break;
        this.taken.add(m.item); World.removeItem(m.item); this.giveItem(m.team, m.item);
        if (m.by === this.me) { toast('가방(Q)에 넣었어요'); this.fire('take', this.map.houses[m.team].items[m.item]); }
        break;
      }
      case 'noise': if (Net.isHost && this.owners[m.team]) this.owners[m.team].hear(m.x, m.z); break;
      case 'vent':
        if (st[m.i].s !== 'alive' || st[m.i].vent) break;
        st[m.i].vent = { id: m.v, x: m.x, z: m.z }; st[m.i].ventAt = this.now;
        if (m.i === this.me) { this.av[m.i].g.position.set(m.x, 0, m.z); this.ctrl.locked = true; toast('환풍구에 숨었어요 (최대 30초)'); this.fire('vent'); }
        if (Net.isHost) this.owners[m.team].onVent(m.i, m.x, m.z);
        break;
      case 'unvent':
        if (!st[m.i].vent) break;
        st[m.i].vent = null; st[m.i].ventOut = this.now;
        if (m.i === this.me) this.ctrl.locked = !!this.panel;
        break;
      case 'own':
        for (const t of ['A', 'B']) { const a = this.ownAv[t]; a.target = { x: m[t][0], z: m[t][1], ry: m[t][2], y: 0 }; a.chasing = m[t][3]; }
        break;
      case 'caught':
        if (st[m.i].s !== 'alive') break;
        st[m.i].s = 'ghost'; st[m.i].vent = null;
        if (m.i === this.me) { toast('👻 집주인에게 잡혔어요! 유령이 되어 관전해요 (Tab으로 대상 바꾸기)', 4500); this.closeAll(); this.nextSpec(); this.fire('caught'); }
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
  closeAll() { this.closePanel(); this.ctrl.locked = true; if (this.uv) { this.uv = false; this.flash.color.set('#fff1d6'); } },

  checkEnd() {
    if (this.over) return;
    const teams = ['A', 'B'].filter(t => this.P.some(p => p.team === t));
    for (const t of teams) {
      const ids = this.P.map((p, i) => i).filter(i => this.P[i].team === t);
      if (ids.every(i => this.st[i].s === 'ghost' || this.st[i].s === 'left')) {
        Net.emit({ t: 'end', win: false, why: `${Maps.TEAM_NAME[t]} 사람들이 모두 집주인에게 잡혔어요` }); return;
      }
    }
    const exitsOpen = teams.length >= 1 && teams.every(t => World.doorMesh[t + '-dexit'].open) && (teams.length === 2 || this.d.tutorial);
    const nobodyInside = this.st.every(s => s.s !== 'alive');
    if (exitsOpen && nobodyInside) Net.emit({ t: 'end', win: true, why: this.d.tutorial ? '연습 끝! 이제 친구들과 진짜 게임을 해 보세요' : '두 집 모두 탈출했어요!' });
  },
  finish(m) {
    if (this.over) return; this.over = true;
    this.closeAll();
    if (m.win && !this.d.tutorial) { try { const c = +localStorage.getItem('coopesc-clear') || 0; if (this.d.stage > c) localStorage.setItem('coopesc-clear', this.d.stage); } catch (e) { } }
    if (this.d.tutorial) { try { localStorage.setItem('coopesc-tut', '1'); } catch (e) { } }
    $('#result-title').textContent = m.win ? (this.d.tutorial ? '🎉 연습 성공!' : `🎉 ${this.d.stage}단계 성공!`) : '💀 실패';
    $('#result-sub').textContent = m.why;
    $('#result').classList.remove('hidden');
    setTimeout(() => { $('#result').classList.add('hidden'); if (this.d.tutorial) App.endTutorial(); else App.backToRoom(); }, 6000);
  },

  // ---------- 매 프레임 ----------
  update(dt) {
    this.now += dt; this.poseCd = (this.poseCd || 0) - dt;
    if (!this.d.tutorial || this.tut.showWake) this.showWake(); else this.hWake.classList.add('hidden');
    const me = this.st[this.me], myAv = this.av[this.me];
    if (me.s === 'alive') {
      if (!me.vent) this.ctrl.update(dt); else myAv.animate(dt);
      if (me.vent && this.now - me.ventAt >= VENT_MAX) { this.ventOut(); me.ventAt = this.now + 999; toast('30초가 지나 환풍구에서 나왔어요'); }
      this.sendT -= dt;
      if (this.sendT <= 0) { this.sendT = 0.1; const p = myAv.pos; Net.emit({ t: 'pos', i: this.me, x: +p.x.toFixed(2), z: +p.z.toFixed(2), ry: +myAv.g.rotation.y.toFixed(2) }); }
      if (!this.over && World.doorMesh[this.myTeam + '-dexit'].open && World.beyondExit(this.myTeam, myAv.pos.x, myAv.pos.z)) { if (!this._escSent) { this._escSent = true; Net.emit({ t: 'esc', i: this.me }); } }
    }
    this.av.forEach((a, i) => { if (i !== this.me) { a.netUpdate(dt); a.animate(dt); } });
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
      if (this.ownT <= 0) { this.ownT = 0.1; const o = this.owners, f = q => [+q.x.toFixed(2), +q.z.toFixed(2), +q.ry.toFixed(2), q.mode === 'chase' ? 1 : 0]; Net.emit({ t: 'own', A: f(o.A), B: f(o.B) }); }
    }
    for (const t of ['A', 'B']) { const a = this.ownAv[t]; a.netUpdate(dt); a.animate(dt); }
    if (this.st[this.spec].s !== 'alive' && this.spec !== this.me) this.nextSpec();
    const vi = me.s === 'alive' ? this.me : this.spec;
    const vt = this.P[vi].team, vp = this.av[vi].pos, vz = World.zone(vt, vp.x, vp.z);
    World.setView(vt);
    this.av.forEach((a, i) => {
      const s = this.st[i];
      let vis = s.s === 'alive' && !s.vent;
      if (vis && this.P[i].team !== vt) vis = vz === 'obs' && World.zone(this.P[i].team, a.pos.x, a.pos.z) === 'obs';
      if (i === vi) vis = false;
      a.g.visible = vis;
    });
    const awake = this.ownersAwake(); this.ownAv.A.g.visible = awake && vt === 'A'; this.ownAv.B.g.visible = awake && vt === 'B';
    if (this.tut) this.tut.update(dt);
    if (vi !== this.me) G.camYaw = this.av[vi].g.rotation.y - Math.PI;
    G.firstPerson(vp, vi === this.me && me.vent ? 0.35 : 1.6);
    World.showUV(this.uv && vi === this.me, vp, vt);
    if (me.s === 'alive') {
      const txt = this.panel ? '' : this.promptText(this.nearest());
      this.hPrompt.textContent = txt; this.hPrompt.classList.toggle('hidden', !txt);
      if (me.vent) { this.hVent.textContent = `🫥 환풍구 속 · ${Math.max(0, Math.ceil(VENT_MAX - (this.now - me.ventAt)))}초 남음`; this.hVent.classList.remove('hidden'); }
      else if (me.ventOut + VENT_CD > this.now) { this.hVent.textContent = `환풍구 쿨타임 ${Math.ceil(me.ventOut + VENT_CD - this.now)}초`; this.hVent.classList.remove('hidden'); }
      else this.hVent.classList.add('hidden');
      const o = this.ownAv[this.myTeam].pos, dd = Math.hypot(o.x - myAv.pos.x, o.z - myAv.pos.z);
      const danger = dd < 8 && this.ownersAwake() && World.zone(this.myTeam, myAv.pos.x, myAv.pos.z) !== 'obs';
      document.body.classList.toggle('danger', danger && !me.vent);
      this.beatT = (this.beatT || 0) - dt;
      if (danger && this.beatT <= 0) { Sound.heartbeat(); this.beatT = 0.45 + dd * 0.08; }
    } else { this.hPrompt.classList.add('hidden'); this.hVent.classList.add('hidden'); document.body.classList.remove('danger'); }
  },
  showWake() {
    this.hWake.classList.remove('hidden');
    const left = Math.ceil(Owner.WAKE - this.now);
    let txt, cls = 'wake';
    if (Owner.calm) txt = '집주인이 잠들어 있어요 (시험 모드)';
    else if (left > 0) { txt = `집주인이 나오기까지 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (left <= 30) cls += ' soon'; }
    else { txt = '집주인이 돌아다니고 있어요!'; cls += ' awake'; }
    if (txt !== this.wakeTxt) { this.wakeTxt = txt; this.hWake.textContent = txt; this.hWake.className = cls; }
  },
  ownersAwake() { if (this.d.tutorial) return !!(this.tut && this.tut.ownerAwake); return this.now > Owner.WAKE && !Owner.calm; },
  stop() { if (Sound.droneGain) Sound.droneGain.gain.value = 0; this.closePanel(); G.fpMode = false; G.uiOpen = false; G.releaseMouse(); G.onCanvasClick = null; G.update = null; G.onKey = null; document.body.classList.remove('danger'); $('#hud').classList.add('hidden'); $('#hud').innerHTML = ''; if (this.tut) this.tut.stop(); this.tut = null; },
};

// ===== 소리: 집주인이 가까우면 심장 소리 (첫 클릭 뒤에 켜짐) =====
const Sound = {
  ctx: null,
  start() { if (this.ctx) { if (this.droneGain) this.droneGain.gain.value = 0.02; return; } try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.drone(); } catch (e) { } },
  beat(at, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(70, at); o.frequency.exponentialRampToValueAtTime(38, at + 0.16);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    o.connect(g).connect(c.destination); o.start(at); o.stop(at + 0.22);
  },
  heartbeat() { if (!this.ctx) return; const t = this.ctx.currentTime; this.beat(t, 0.5); this.beat(t + 0.17, 0.35); },
  drone() {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0.02; g.connect(c.destination);
    for (const f of [41, 61.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; o.connect(lp).connect(g); o.start(); }
    this.droneGain = g;
  },
};
