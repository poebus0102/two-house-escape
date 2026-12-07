// ===== 시작 화면 · 로비 =====
const App = {
  lobby: [], stage: 1, inGame: false,
  init() {
    G.init();
    this.menuScene();
    let nm = ''; try { nm = localStorage.getItem('coopesc-name') || ''; } catch (e) { }
    $('#my-name').value = nm || ('플레이어' + Math.floor(Math.random() * 90 + 10));
    $('#btn-host').onclick = () => this.host();
    $('#btn-tut').onclick = () => this.startTutorial();
    $('#btn-join').onclick = () => this.join();
    $('#join-code').addEventListener('keydown', e => { if (e.key === 'Enter') this.join(); });
    $('#btn-start').onclick = () => this.startGame();
    $('#btn-leave').onclick = () => this.toMenu();
    $('#stage-sel').onchange = () => { this.stage = +$('#stage-sel').value; this.pushLobby(); };
    this.solo = /[?&]solo=1/.test(location.search); // 혼자 시험용 (숨은 기능)
    showScreen('start');
  },
  cleared() { try { return +localStorage.getItem('coopesc-clear') || 0; } catch (e) { return 0; } },
  name() { const n = ($('#my-name').value.trim() || '플레이어').slice(0, 8); try { localStorage.setItem('coopesc-name', n); } catch (e) { } return n; },
  msg(t) { $('#lobby-msg').textContent = t || ''; },

  // 시작 화면 배경: 숫자 자세를 차례로 보여 주는 캐릭터
  menuScene() {
    const s = G.newScene('#14101c');
    const f = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshLambertMaterial({ color: '#2c2540' }));
    f.rotation.x = -Math.PI / 2; s.add(f);
    const a = new Avatar('#3f7fd6', null); s.add(a.g);
    let n = -1, t = 0;
    G.camYaw = 0; G.camPitch = 0.25; G.camDist = 6.5;
    G.onKey = null;
    G.update = dt => {
      t -= dt;
      if (t <= 0) {
        n = (n + 1) % 10; t = 1.6; a.setPose(n); a.poseT = 1.5;
        const old = s.children.find(c => c.userData.num); if (old) s.remove(old); const sp = textSprite(String(n), { scale: 0.9 }); sp.position.set(0, 3.2, 0); sp.userData.num = 1; s.add(sp);
      }
      a.animate(dt); G.follow(a.pos, dt);
    };
  },

  host() {
    const name = this.name(); this.msg('방을 만드는 중…');
    Net.create(code => {
      this.lobby = [{ id: Net.myId, name }];
      this.stage = Math.min(Maps.MAX_STAGE, this.cleared() + 1);
      $('#room-code').textContent = code;
      Net.onMsg = m => this.lobbyMsg(m);
      this.showRoom(true); this.pushLobby(); this.msg('');
      Net.onJoin = (id, meta, c) => {
        if (this.inGame || this.lobby.length >= 10) { try { c.send({ t: 'full', why: this.inGame ? '이미 게임이 시작됐어요' : '방이 꽉 찼어요 (최대 10명)' }); } catch (e) { } setTimeout(() => { try { c.close(); } catch (e) { } }, 300); return; }
        this.lobby.push({ id, name: String(meta.name || '손님').slice(0, 8) }); this.pushLobby();
      };
      Net.onLeave = id => { this.lobby = this.lobby.filter(p => p.id !== id); this.pushLobby(); };
    }, err => this.msg(err));
  },
  join() {
    const code = $('#join-code').value.trim().toUpperCase();
    if (code.length !== 5) { this.msg('참가 코드 5글자를 넣어 주세요'); return; }
    this.msg('연결하는 중…');
    Net.onMsg = m => this.lobbyMsg(m);
    Net.join(code, this.name(), () => { $('#room-code').textContent = code; this.showRoom(false); this.msg(''); Net.onMsg = m => this.lobbyMsg(m); Net.onHostLost = () => { toast('방장과 연결이 끊어졌어요'); this.toMenu(); }; }, err => this.msg(err));
  },
  showRoom(isHost) {
    showScreen('lobby');
    $('#host-ctrl').classList.toggle('hidden', !isHost);
    $('#guest-wait').classList.toggle('hidden', isHost);
  },
  teams(list) { return list.map((p, i) => Object.assign({}, p, { team: i % 2 === 0 ? 'A' : 'B', color: PCOLORS[i % PCOLORS.length] })); },
  pushLobby() { if (Net.isHost) Net.emit({ t: 'lobby', players: this.lobby, stage: this.stage, max: Math.min(Maps.MAX_STAGE, this.cleared() + 1) }); },
  lobbyMsg(m) {
    if (m.t === 'lobby') {
      const ps = this.teams(m.players);
      $('#player-list').innerHTML = '';
      for (const t of ['A', 'B']) $('#player-list').append(h('div', { class: 'tcol' }, h('div', { class: 'tname' }, Maps.TEAM_NAME[t]), ps.filter(p => p.team === t).map(p => h('div', { class: 'pl' }, h('i', { style: 'background:' + p.color }), p.name + (p.id === Net.myId ? ' (나)' : '')))));
      $('#lobby-count').textContent = `${ps.length}/10명`;
      const sel = $('#stage-sel');
      if (Net.isHost) {
        if (sel.options.length !== m.max) { sel.innerHTML = ''; for (let s = 1; s <= m.max; s++) sel.append(h('option', { value: s }, s + '단계')); }
        sel.value = m.stage;
        $('#btn-start').disabled = ps.length < 2 && !this.solo;
        $('#start-tip').textContent = ps.length < 2 ? '친구가 1명 이상 들어와야 시작할 수 있어요' : '';
      }
      $('#stage-show').textContent = `${m.stage}단계`;
    } else if (m.t === 'start') { this.inGame = true; showScreen(null); Game.start(m); }
    else if (m.t === 'full') { this.msg(m.why); Net.close(); showScreen('start'); }
  },
  startGame() {
    if (!Net.isHost) return;
    const ps = this.teams(this.lobby);
    if (ps.length < 2 && !this.solo) return;
    Net.emit({ t: 'start', stage: this.stage, variant: Math.floor(Math.random() * 5), players: ps });
  },
  // 게임이 끝나면 같은 방 로비로 돌아감
  backToRoom() {
    Game.stop(); this.inGame = false;
    if (!Net.peer) { this.toMenu(); return; }
    this.menuScene();
    Net.onMsg = m => this.lobbyMsg(m);
    if (Net.isHost) {
      Net.onLeave = id => { this.lobby = this.lobby.filter(p => p.id !== id); this.pushLobby(); };
      this.stage = Math.min(Maps.MAX_STAGE, Math.max(this.stage, this.cleared() + 1) );
      this.showRoom(true); this.pushLobby();
    } else { this.showRoom(false); Net.onHostLost = () => { toast('방장과 연결이 끊어졌어요'); this.toMenu(); }; }
  },
  // 혼자 하는 연습판: 인터넷 연결 없이 내 컴퓨터에서만 돌아감
  startTutorial() {
    Net.close(); Net.isHost = true; Net.myId = 'me'; Net.conns = {};
    this.inGame = true; showScreen(null);
    Game.start({ tutorial: true, stage: 0, variant: 0, players: [{ id: 'me', name: this.name(), team: 'A', color: PCOLORS[0] }] });
  },
  endTutorial() { Game.stop(); this.inGame = false; Net.isHost = false; Net.myId = null; this.menuScene(); showScreen('start'); },
  toMenu() {
    if (this.inGame) Game.stop();
    this.inGame = false; Net.close(); this.menuScene(); showScreen('start');
  },
};
addEventListener('load', () => App.init());
