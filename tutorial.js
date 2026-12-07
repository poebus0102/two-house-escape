// ===== 튜토리얼 (혼자 하는 연습판) =====
// 진짜 게임과 달리 여기서는 할 일을 차례로 알려 준다. 연습 친구 펭귄(컴퓨터)이 관찰실 건너편에서 몸짓을 주고받는다.
const Tutorial = {
  STEPS: [
    { text: 'WASD로 걸어 보세요. 화면을 한 번 클릭하면 마우스로 둘러볼 수 있어요.', done: (T, ev) => ev === 'tick' && T.moved > 4 },
    { text: '방에 있는 것들을 E로 살펴보세요. 문 앞에서 E를 누르면 자물쇠가 보여요. 자물쇠 그림을 잘 보고 방 안에서 답을 찾아 넣으세요.', hint: '도움말: 자물쇠의 색 네모 순서대로, 그 색 상자가 방에 몇 개 있는지 세어 넣어요.', done: (T, ev, d) => ev === 'door' && d.id === 'A-d1' },
    { text: '옆방으로 가 보세요. 물건은 가구 위에 놓여 있기도 해요. 찾으면 E로 주워요. 주운 것은 Q로 가방에서 볼 수 있어요.', hint: '도움말: 탁자 위를 잘 보세요.', done: (T, ev, d) => ev === 'take' && d.kind === 'key' },
    { text: '열쇠 구멍 색이 열쇠 색과 같은 것을 찾아 E로 열어 보세요.', done: (T, ev, d) => ev === 'cont' && d.id === 'A-b0' },
    { text: '보라 불빛 손전등을 얻었어요! F로 켜고 벽을 비춰 보세요. 눈 그림 자물쇠의 답이 어딘가 숨어 있어요.', hint: '도움말: 벽에 가까이 가서 비춰야 보여요.', done: (T, ev, d) => ev === 'door' && d.id === 'A-d2' },
    { text: '벽에 걸린 기호 표를 찾아, 금고에 그려진 기호를 숫자로 바꿔 넣어 보세요.', hint: '도움말: 표에서 같은 기호를 찾아 그 아래 숫자를 읽어요.', done: (T, ev, d) => ev === 'cont' && d.id === 'A-b1' },
    { text: '카드를 얻었어요 (Q로 보기). 카드의 기호가 붙은 문은 우리 집에 없어요 — 상대 집 문이에요! 관찰실(유리방)로 가서, 숫자키로 카드의 숫자를 하나씩 몸짓해 친구에게 알려 주세요. 왼쪽 아래 표를 보세요.', chart: true, done: (T, ev) => ev === 'sent' },
    { text: '친구가 알아들었어요! 이번엔 친구가 우리 탈출문 숫자를 몸짓으로 보여 줘요. 표를 보고 읽은 다음, 탈출문 자물쇠 그림(기호 옆 예시)대로 바꿔서 넣으세요.\n⚠ 집주인이 깨어났어요! 앞쪽만 보니 큰 가구 뒤로 돌아가 피하거나, 환풍구에 E로 숨으세요. 관찰실에는 못 들어와요.', hint: '도움말: 예시 그림 "1 2 3 → 3 2 1" 은 순서를 거꾸로 넣으라는 뜻이에요.', chart: true, owner: true, done: (T, ev, d) => ev === 'door' && d.id === 'A-dexit' },
    { text: '탈출문이 열렸어요! 문 밖으로 나가면 연습 끝!', chart: true, owner: true, done: () => false },
  ],
  start(game) {
    this.G = game; this.step = -1; this.moved = 0; this.ownerAwake = false; this.showWake = false; this.poses = []; this.npcT = 0; this.npcK = 0;
    this.last = { x: game.av[game.me].pos.x, z: game.av[game.me].pos.z };
    this.npc = new Avatar('#e05a47', '연습 친구'); this.npc.g.position.set(2.4, 0, 0.6); this.npc.g.rotation.y = -Math.PI / 2; G.scene.add(this.npc.g);
    if (game.owners) { game.owners.A.timer = 1e9; game.owners.B.timer = 1e9; }
    this.el = h('div', { class: 'tutor panel dark' });
    const chart = h('canvas', { width: 800, height: 170, class: 'chart' }), g = chart.getContext('2d');
    for (let n = 0; n < 10; n++) {
      const cx = 40 + n * 80; g.fillStyle = '#ece6f7'; roundRect(g, cx - 36, 6, 72, 124, 12); g.fill(); drawPose(g, cx, 72, 1.3, n);
      g.font = '30px Jua, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(String(n), cx, 162);
    }
    this.chart = h('div', { class: 'chartbox panel dark hidden' }, h('div', { class: 'cap' }, '숫자 자세표 (연습에서만 보여요) · 노란 장갑 = 보는 쪽에서 오른쪽'), chart);
    $('#hud').append(this.el, this.chart);
    this.next();
  },
  next() {
    this.step++; this.stepT = 0; this.hintOn = false;
    const S = this.STEPS[this.step]; if (!S) return;
    this.el.innerHTML = '';
    this.el.append(h('div', { class: 'cap' }, `연습 ${this.step + 1} / ${this.STEPS.length}`), h('div', { class: 'ttext' }, S.text));
    this.chart.classList.toggle('hidden', !S.chart);
    if (S.owner && !this.ownerAwake) this.wakeOwner();
  },
  wakeOwner() {
    this.ownerAwake = true;
    const o = this.G.owners && this.G.owners.A; if (!o) return;
    const rm = this.G.map.houses.A.rooms[1]; o.x = rm.x; o.z = rm.z + 3; o.mode = 'patrol'; o.timer = 0; o.path = [];
  },
  event(ev, d) {
    const S = this.STEPS[this.step]; if (!S) return;
    if (ev === 'pose' && d.zone === 'obs' && this.step === 6) {
      this.poses.push(d.n); if (this.poses.length > 3) this.poses.shift();
      if (this.poses.join() === '2,9,6') {
        this.npc.pose = -1; this.npcHop = 0.8; toast('연습 친구: (고개를 끄덕여요) 알아들었어요!');
        Net.emit({ t: 'unlock', team: 'B', lock: 'LB' });
        ev = 'sent';
      }
    }
    if (S.done(this, ev, d)) this.next();
  },
  update(dt) {
    const g = this.G, p = g.av[g.me].pos;
    this.moved += Math.hypot(p.x - this.last.x, p.z - this.last.z); this.last = { x: p.x, z: p.z };
    this.stepT += dt;
    const S = this.STEPS[this.step];
    if (S && S.hint && !this.hintOn && this.stepT > 45) { this.hintOn = true; this.el.append(h('div', { class: 'thint' }, S.hint)); }
    this.event('tick');
    // 연습 친구: 관찰실에서 우리 쪽을 봄. 7단계에서는 숫자 1·5·8을 천천히 되풀이
    const n = this.npc;
    n.g.rotation.y = -Math.PI / 2;
    if (this.npcHop > 0) { this.npcHop -= dt; n.g.position.y = Math.abs(Math.sin(this.npcHop * 12)) * 0.25; } else n.g.position.y = 0;
    if (this.step === 7) {
      this.npcT -= dt;
      if (this.npcT <= 0) {
        const seq = [1, 5, 8];
        if (this.npcK < seq.length) { n.setPose(seq[this.npcK]); n.poseT = 1.8; this.npcT = 2.4; this.npcK++; }
        else { this.npcK = 0; this.npcT = 2.5; }
      }
    }
    n.animate(dt);
  },
  stop() { if (this.el) this.el.remove(); if (this.chart) this.chart.remove(); if (this.npc && this.npc.g.parent) this.npc.g.parent.remove(this.npc.g); this.npc = null; },
};
