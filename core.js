// ===== 공통 도구 · 3D 엔진 · 캐릭터(숫자 자세) · 입력 · 네트워크 =====
// 파티게임(게임/js/core.js)에서 가져와 이 게임에 맞게 고침
const $ = s => document.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'style') e.style.cssText = attrs[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
    else if (k === 'html') e.innerHTML = attrs[k];
    else e.setAttribute(k, attrs[k]);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const PCOLORS = ['#e05a47', '#3f7fd6', '#4fae4a', '#f0b429', '#9b59b6', '#ff8fb1', '#2bb3b3', '#f07f2a', '#8d6e63', '#e8e8e8'];

function toast(msg, ms = 2400) {
  let t = $('#toast');
  if (!t) { t = h('div', { id: 'toast', class: 'toast' }); document.body.append(t); }
  t.textContent = msg; t.style.opacity = 1;
  clearTimeout(t._h); t._h = setTimeout(() => t.style.opacity = 0, ms);
}
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  if (id) $('#screen-' + id).classList.remove('hidden');
}

// ---------- 텍스처 · 글자 그림 ----------
function woodTexture(base = '#b07a45', dark = '#7a4f2a', planks = 6, w = 256) {
  const c = document.createElement('canvas'); c.width = c.height = w;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, w);
  const ph = w / planks;
  for (let p = 0; p < planks; p++) {
    g.fillStyle = `rgba(0,0,0,${0.04 + (p % 3) * 0.04})`; g.fillRect(0, p * ph, w, ph);
    for (let i = 0; i < 10; i++) {
      g.strokeStyle = `rgba(60,35,15,${0.12 + Math.random() * 0.15})`; g.lineWidth = 1 + Math.random();
      g.beginPath(); const y = p * ph + Math.random() * ph; g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 2.5);
      g.stroke();
    }
    g.fillStyle = dark; g.fillRect(0, p * ph, w, 2);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function roundRect(g, x, y, w, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function canvasSprite(drawFn, w = 256, hgt = 256, scale = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = hgt;
  drawFn(c.getContext('2d'), w, hgt);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scale * w / hgt, scale, 1);
  return sp;
}
function textSprite(text, { bg = 'rgba(20,16,30,.75)', color = '#fff', size = 40, scale = 0.45 } = {}) {
  const pad = 14; const tmp = document.createElement('canvas').getContext('2d');
  tmp.font = `${size}px Jua, sans-serif`; const tw = Math.ceil(tmp.measureText(text).width) + pad * 2;
  return canvasSprite((g, w, hh) => {
    if (bg) { g.fillStyle = bg; roundRect(g, 0, 0, w, hh, 16); g.fill(); }
    g.font = `${size}px Jua, sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, hh / 2 + 2);
  }, tw, size + 22, scale);
}

// ---------- 3D 엔진 ----------
const G = {
  renderer: null, scene: null, camera: null, update: null, last: 0,
  camYaw: 0, camPitch: 0.95, camDist: 10, camTarget: new THREE.Vector3(), fpMode: false, lookPitch: 0, uiOpen: false,
  init() {
    this.renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
    const rs = () => { this.renderer.setSize(innerWidth, innerHeight, false); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); };
    addEventListener('resize', rs); rs();
    const loop = t => {
      const dt = Math.min(0.05, (t - this.last) / 1000 || 0); this.last = t;
      if (this.update) { try { this.update(dt); } catch (e) { console.error(e); } }
      if (this.scene) this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    // 1인칭: 화면을 클릭하면 마우스가 잠기고, 마우스를 움직여 둘러봄
    $('#c').addEventListener('click', () => { if (this.fpMode && !this.uiOpen && document.pointerLockElement !== $('#c')) { try { $('#c').requestPointerLock(); } catch (e) { } } if (this.onCanvasClick) this.onCanvasClick(); });
    addEventListener('mousemove', e => {
      if (!this.fpMode || document.pointerLockElement !== $('#c')) return;
      this.camYaw -= e.movementX * 0.0024;
      this.lookPitch = Math.max(-1.3, Math.min(1.3, this.lookPitch - e.movementY * 0.0024));
    });
  },
  newScene(bg = '#14101c', dark = false) {
    const s = new THREE.Scene(); s.background = new THREE.Color(bg);
    if (dark) {
      // 집 안: 밝게 (멀리만 살짝 흐리게)
      s.fog = new THREE.FogExp2(bg, 0.012);
      s.add(new THREE.HemisphereLight(0xfff8ec, 0x6a6070, 1.05));
      s.add(new THREE.AmbientLight(0xffffff, 0.25));
      this.renderer.shadowMap.enabled = false;
      this.scene = s; return s;
    }
    s.add(new THREE.HemisphereLight(0xe8e0ff, 0x302838, 0.75));
    const d = new THREE.DirectionalLight(0xfff4e0, 0.6); d.position.set(10, 30, 8); d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048); const sc = d.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.far = 120;
    s.add(d);
    this.scene = s; return s;
  },
  follow(pos, dt) {
    this.camTarget.lerp(new THREE.Vector3(pos.x, (pos.y || 0) + 1.2, pos.z), Math.min(1, dt * 10));
    const t = this.camTarget, d = this.camDist;
    this.camera.position.set(t.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * d, t.y + Math.sin(this.camPitch) * d, t.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * d);
    this.camera.lookAt(t);
  },
  // 1인칭: 눈 위치에서 camYaw/lookPitch 방향을 봄
  firstPerson(pos, eye = 1.6) {
    const c = this.camera, y = this.camYaw, p = this.lookPitch;
    c.position.set(pos.x, (pos.y || 0) + eye, pos.z);
    c.lookAt(pos.x - Math.sin(y) * Math.cos(p), (pos.y || 0) + eye + Math.sin(p), pos.z - Math.cos(y) * Math.cos(p));
  },
  releaseMouse() { if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) { } },
};

// ---------- 입력 ----------
const Keys = {};
const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); };
addEventListener('keydown', e => {
  if (typing()) return;
  Keys[e.code] = true;
  if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
  if (G.onKey) G.onKey(e);
});
addEventListener('keyup', e => { Keys[e.code] = false; });
addEventListener('blur', () => { for (const k in Keys) Keys[k] = false; });

// ---------- 캐릭터 ----------
class Avatar {
  constructor(color, name, { owner = false } = {}) {
    this.g = new THREE.Group();
    if (!owner) { this.penguin(color, name); return; }
    const mat = new THREE.MeshLambertMaterial({ color });
    const skin = new THREE.MeshLambertMaterial({ color: owner ? '#4a4458' : '#e9c39b' });
    const dark = new THREE.MeshLambertMaterial({ color: owner ? '#120e18' : '#2a1a0e' });
    const glove = new THREE.MeshLambertMaterial({ color: owner ? '#4a4458' : GLOVE });
    this.mats = [mat, skin, dark, glove];
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.9, 16), mat); body.position.y = 0.98; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), skin); head.position.y = 1.66; head.castShadow = true;
    const eyeM = owner ? new THREE.MeshBasicMaterial({ color: '#ff2a2a' }) : dark;
    const eyeG = new THREE.SphereGeometry(owner ? 0.06 : 0.045, 8, 8);
    const e1 = new THREE.Mesh(eyeG, eyeM); e1.position.set(-0.1, 1.7, 0.27);
    const e2 = new THREE.Mesh(eyeG, eyeM); e2.position.set(0.1, 1.7, 0.27);
    this.head = new THREE.Group(); this.head.add(head, e1, e2);
    if (!owner) { const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.18, 16), mat); hat.position.y = 1.9; this.head.add(hat); }
    else { const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 16), dark); hat.position.y = 1.92; const top = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 16), dark); top.position.y = 2.15; this.head.add(hat, top); }
    // 팔: 어깨에서 돌림. 길고 굵게 만들어 멀리서도 자세가 보이게
    const arm = (side, handMat) => {
      const p = new THREE.Group(); p.position.set(side * 0.46, 1.36, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), mat); m.position.y = -0.36; m.castShadow = true;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(handMat === glove ? 0.15 : 0.11, 10, 10), handMat); hand.position.y = -0.76;
      p.add(m, hand); return p;
    };
    const leg = (side) => {
      const p = new THREE.Group(); p.position.set(side * 0.17, 0.56, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), dark); m.position.y = -0.28; m.castShadow = true;
      p.add(m); return p;
    };
    this.armL = arm(-1, skin); this.armR = arm(1, glove); this.legL = leg(-1); this.legR = leg(1);
    this.g.add(body, this.head, this.armL, this.armR, this.legL, this.legR);
    if (name) { this.tag = textSprite(name, { scale: 0.4 }); this.tag.position.y = 2.45; this.g.add(this.tag); }
    if (owner) this.g.scale.setScalar(1.3);
    this.pose = -1; this.poseT = 0; this.walkT = 0; this.target = null; this.moving = false;
  }
  // 플레이어: 둥글고 단순한 펭귄. 털모자·목도리 색으로 누군지 구분
  penguin(color, name) {
    const black = new THREE.MeshLambertMaterial({ color: '#2d3240' });
    const white = new THREE.MeshLambertMaterial({ color: '#f7f5ef' });
    const orange = new THREE.MeshLambertMaterial({ color: '#ffaa3c' });
    const team = new THREE.MeshLambertMaterial({ color });
    const glove = new THREE.MeshLambertMaterial({ color: GLOVE });
    const eyeM = new THREE.MeshBasicMaterial({ color: '#15151a' });
    const pink = new THREE.MeshBasicMaterial({ color: '#ffb3b3', transparent: true, opacity: 0.6 });
    this.mats = [black, white, orange, team, glove];
    const sph = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
    // 몸 = 머리까지 이어진 콩 모양 하나
    const prof = [[0, 0], [0.3, 0.04], [0.46, 0.18], [0.54, 0.45], [0.53, 0.75], [0.47, 1.05], [0.41, 1.3], [0.36, 1.48], [0.26, 1.66], [0.12, 1.75], [0, 1.77]].map(([r, y]) => new THREE.Vector2(r, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 32), black);
    const b = this.b = new THREE.Group(); this.g.add(b);
    b.add(body);
    b.add(sph(0.44, white, 0, 0.68, 0.17, 0.95, 1.2, 0.8));        // 배
    b.add(sph(0.29, white, 0, 1.4, 0.2, 1.05, 0.9, 0.75));          // 얼굴
    b.add(sph(0.055, eyeM, -0.12, 1.45, 0.4), sph(0.055, eyeM, 0.12, 1.45, 0.4));
    b.add(sph(0.018, white, -0.105, 1.47, 0.45), sph(0.018, white, 0.135, 1.47, 0.45));
    b.add(sph(0.05, pink, -0.2, 1.34, 0.36, 1, 0.6, 0.4), sph(0.05, pink, 0.2, 1.34, 0.36, 1, 0.6, 0.4));
    b.add(sph(0.085, orange, 0, 1.33, 0.44, 1.3, 0.7, 1.1));       // 부리
    // 털모자 + 목도리
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), team); hat.position.set(0, 1.56, -0.01); hat.scale.set(1.05, 0.9, 1.05);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 28), team); brim.rotation.x = Math.PI / 2; brim.position.set(0, 1.57, -0.01);
    b.add(hat, brim, sph(0.08, white, 0, 1.86, -0.02));
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.07, 10, 28), team); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.16; scarf.scale.set(1, 1.02, 1);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.32, 0.05), team); tail.position.set(0.2, 1.0, 0.4); tail.rotation.z = 0.15;
    b.add(scarf, tail);
    this.head = new THREE.Group(); b.add(this.head);
    // 날개(팔): 어깨에서 돌림. 숫자 자세가 멀리서도 보이게 길쭉하게
    const wing = (side, tipMat, tipR) => {
      const p = new THREE.Group(); p.position.set(side * 0.5, 1.12, 0);
      p.add(sph(0.2, black, 0, -0.36, 0, 0.42, 2.0, 0.85));
      p.add(sph(tipR, tipMat, 0, -0.74, 0));
      return p;
    };
    this.armL = wing(-1, black, 0.09); this.armR = wing(1, glove, 0.15);
    const foot = side => { const p = new THREE.Group(); p.position.set(side * 0.2, 0.04, 0.12); p.add(sph(0.13, orange, 0, 0, 0.06, 1, 0.35, 1.5)); return p; };
    this.legL = foot(-1); this.legR = foot(1);
    b.add(this.armL, this.armR); this.g.add(this.legL, this.legR);
    if (name) { this.tag = textSprite(name, { scale: 0.4 }); this.tag.position.y = 2.25; this.g.add(this.tag); }
    this.pose = -1; this.poseT = 0; this.walkT = 0; this.idleT = Math.random() * 6; this.target = null; this.moving = false;
  }
  get pos() { return this.g.position; }
  setPose(n) { this.pose = n; this.poseT = 3; }
  setGhost(v) { this.mats.forEach(m => { m.transparent = v; m.opacity = v ? 0.3 : 1; }); }
  netUpdate(dt) {
    if (!this.target) return;
    const p = this.g.position, t = this.target;
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
    if (d > 6) { p.x = t.x; p.z = t.z; } else { p.x += dx * Math.min(1, dt * 10); p.z += dz * Math.min(1, dt * 10); }
    p.y += ((t.y || 0) - p.y) * Math.min(1, dt * 12);
    let dr = t.ry - this.g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    this.g.rotation.y += dr * Math.min(1, dt * 10);
    this.moving = d > 0.05;
  }
  animate(dt) {
    this.walkT += dt * (this.moving ? 10 : 0);
    const sw = this.moving ? Math.sin(this.walkT) * 0.6 : 0;
    this.legL.rotation.x = sw; this.legR.rotation.x = -sw;
    let aL = { x: -sw * 0.8, z: -0.08 }, aR = { x: sw * 0.8, z: 0.08 };
    if (this.b) {
      // 펭귄: 뒤뚱뒤뚱 좌우로 흔들고, 서 있을 때는 숨 쉬듯 살짝
      this.idleT += dt;
      const L2 = (a, b) => a + (b - a) * Math.min(1, dt * 10);
      this.b.rotation.z = L2(this.b.rotation.z, this.moving ? Math.sin(this.walkT) * 0.13 : 0);
      this.b.position.y = this.moving ? Math.abs(Math.cos(this.walkT)) * 0.05 : 0;
      const br = 1 + Math.sin(this.idleT * 2.2) * 0.012; this.b.scale.set(1 / Math.sqrt(br), br, 1 / Math.sqrt(br));
      aL = { x: 0, z: -0.18 - Math.abs(sw) * 0.25 }; aR = { x: 0, z: 0.18 + Math.abs(sw) * 0.25 };
      this.legL.position.y = 0.04 + Math.max(0, sw) * 0.08; this.legR.position.y = 0.04 + Math.max(0, -sw) * 0.08;
      this.legL.rotation.x = this.legR.rotation.x = 0;
    }
    if (this.pose >= 0 && this.poseT > 0) {
      this.poseT -= dt;
      const p = POSES[this.pose], rad = d => d * Math.PI / 180;
      aR = { x: 0, z: rad(p.R) }; aL = { x: 0, z: -rad(p.L) };
      if (this.poseT <= 0) this.pose = -1;
    }
    const L = (a, b) => a + (b - a) * Math.min(1, dt * 12);
    this.armL.rotation.x = L(this.armL.rotation.x, aL.x); this.armL.rotation.z = L(this.armL.rotation.z, aL.z);
    this.armR.rotation.x = L(this.armR.rotation.x, aR.x); this.armR.rotation.z = L(this.armR.rotation.z, aR.z);
  }
}

// 내 캐릭터 조종 (WASD)
class Controller {
  constructor(av, constrain, speed = 4.6) { this.av = av; this.constrain = constrain; this.speed = speed; this.locked = false; }
  update(dt) {
    const av = this.av, p = av.g.position;
    let f = 0, s = 0;
    if (!this.locked) {
      if (Keys.KeyW || Keys.ArrowUp) f += 1; if (Keys.KeyS || Keys.ArrowDown) f -= 1;
      if (Keys.KeyD || (!G.fpMode && Keys.ArrowRight)) s += 1; if (Keys.KeyA || (!G.fpMode && Keys.ArrowLeft)) s -= 1;
    }
    if (G.fpMode && !this.locked) { if (Keys.ArrowLeft) G.camYaw += 2.2 * dt; if (Keys.ArrowRight) G.camYaw -= 2.2 * dt; }
    const y = G.camYaw;
    let mx = -Math.sin(y) * f + Math.cos(y) * s, mz = -Math.cos(y) * f - Math.sin(y) * s;
    const len = Math.hypot(mx, mz);
    av.moving = len > 0;
    if (len > 0) {
      mx /= len; mz /= len;
      const n = this.constrain(p.x, p.z, p.x + mx * this.speed * dt, p.z + mz * this.speed * dt);
      p.x = n.x; p.z = n.z;
      if (av.pose < 0 && !G.fpMode) { let dr = Math.atan2(mx, mz) - av.g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); av.g.rotation.y += dr * Math.min(1, dt * 12); }
    }
    if (G.fpMode && av.pose < 0) av.g.rotation.y = G.camYaw + Math.PI; // 몸은 보는 방향
    av.animate(dt);
  }
}

// ---------- 네트워크 (PeerJS, 방장 중심) ----------
// 연결: 먼저 컴퓨터끼리 바로 연결(PeerJS)을 시도하고, 인터넷 환경 때문에 막히면
// 공개 중계 서버(MQTT)를 거쳐서 주고받는다. 게임 쪽에서는 둘의 차이를 몰라도 된다.
const RELAY_URLS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
function relayConnect(opts, ok, fail, i = 0) {
  if (typeof mqtt === 'undefined' || i >= RELAY_URLS.length) { fail(); return; }
  let done = false;
  const c = mqtt.connect(RELAY_URLS[i], Object.assign({ connectTimeout: 6000, reconnectPeriod: 2000, clean: true }, opts));
  const next = () => { if (done) return; done = true; try { c.end(true); } catch (e) { } relayConnect(opts, ok, fail, i + 1); };
  const to = setTimeout(next, 7000);
  c.on('connect', () => { if (done) return; done = true; clearTimeout(to); ok(c); });
  c.on('error', () => { if (!done) { clearTimeout(to); next(); } });
}
const Net = {
  peer: null, mq: null, isHost: false, conns: {}, hostConn: null, myId: null, prefix: 'coopesc26kr-', via: '',
  onMsg: null, onHostMsg: null, onJoin: null, onLeave: null, onHostLost: null,
  code() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; },
  topic(code) { return 'coopesc26kr/' + code; },
  create(ok, fail) {
    this.close(); const code = this.code(), base = this.topic(code), me = this.prefix + code;
    if (typeof Peer === 'undefined' && typeof mqtt === 'undefined') { fail('인터넷 연결이 필요해요 (연결 도구를 못 불러왔어요)'); return; }
    this.isHost = true; this.myId = me;
    let opened = false, failed = 0;
    const success = () => { if (!opened) { opened = true; clearTimeout(to); ok(code); } };
    const bad = msg => { if (++failed >= 2 && !opened) { clearTimeout(to); fail(msg); } };
    const to = setTimeout(() => { if (!opened) fail('연결 서버가 응답하지 않아요. 인터넷을 확인해 주세요.'); }, 15000);
    // 1) 바로 연결
    if (typeof Peer !== 'undefined') {
      const peer = this.peer = new Peer(me, { config: ICE });
      peer.on('open', success);
      peer.on('connection', c => {
        c.on('open', () => { this.conns[c.peer] = c; this.onJoin && this.onJoin(c.peer, c.metadata || {}, c); });
        c.on('data', d => this._fromClient(c.peer, d));
        c.on('close', () => { if (this.conns[c.peer] === c) { delete this.conns[c.peer]; this.onLeave && this.onLeave(c.peer); } });
      });
      let tries = 0; peer.on('disconnected', () => { if (opened && tries++ < 3) setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) { } }, 2000); });
      peer.on('error', e => {
        if (e.type === 'unavailable-id' && !opened) { clearTimeout(to); this.close(); this.create(ok, fail); return; }
        if (!opened) bad('연결 오류: ' + e.type);
      });
    } else failed++;
    // 2) 중계 서버
    relayConnect({ will: { topic: base + '/hl', payload: '1', qos: 1 } }, mq => {
      if (!this.isHost || this.myId !== me) { try { mq.end(true); } catch (e) { } return; }
      this.mq = mq;
      mq.subscribe(base + '/h', { qos: 1 });
      mq.on('message', (tp, buf) => {
        let p; try { p = JSON.parse(buf.toString()); } catch (e) { return; }
        if (p.k === 'hello') {
          if (this.conns[p.id]) return;
          const conn = { relay: true, send: m => mq.publish(base + '/c/' + p.id, JSON.stringify(m)), close: () => { delete this.conns[p.id]; } };
          this.conns[p.id] = conn; this.onJoin && this.onJoin(p.id, { name: p.name }, conn);
        } else if (p.k === 'd' && this.conns[p.id] && this.conns[p.id].relay) this._fromClient(p.id, p.m);
        else if (p.k === 'bye' && this.conns[p.id] && this.conns[p.id].relay) { delete this.conns[p.id]; this.onLeave && this.onLeave(p.id); }
      });
      success();
    }, () => bad('연결 서버에 닿지 않아요. 인터넷을 확인해 주세요.'));
  },
  join(code, name, ok, fail) {
    this.close(); code = code.toUpperCase();
    const base = this.topic(code);
    const me = 'g' + Math.random().toString(36).slice(2, 10);
    this.myId = me; this.isHost = false;
    let state = 'p2p';
    const finish = () => { clearTimeout(to); state = 'done'; ok(); };
    const giveUp = msg => { if (state === 'done' || state === 'failed') return; state = 'failed'; clearTimeout(to); this.close(); fail(msg); };
    // 2) 바로 연결이 안 되면 중계 서버로
    const tryRelay = () => {
      if (state !== 'p2p') return; state = 'relay';
      if (this.peer) { try { this.peer.destroy(); } catch (e) { } this.peer = null; this.hostConn = null; }
      relayConnect({ will: { topic: base + '/h', payload: JSON.stringify({ k: 'bye', id: me }), qos: 1 } }, mq => {
        if (state !== 'relay') { try { mq.end(true); } catch (e) { } return; }
        this.mq = mq; this.via = 'relay';
        const conn = this.hostConn = { relay: true, send: m => mq.publish(base + '/h', JSON.stringify({ k: 'd', id: me, m })) };
        mq.subscribe([base + '/c/' + me, base + '/all', base + '/hl'], { qos: 1 }, () => {
          mq.publish(base + '/h', JSON.stringify({ k: 'hello', id: me, name }), { qos: 1 });
        });
        mq.on('message', (tp, buf) => {
          if (tp === base + '/hl') { if (this.hostConn === conn) this.onHostLost && this.onHostLost(); return; }
          let m; try { m = JSON.parse(buf.toString()); } catch (e) { return; }
          if (state === 'relay') finish();
          this._handle(m);
        });
        setTimeout(() => { if (state === 'relay') giveUp('그 코드의 방을 찾을 수 없어요. 코드를 확인해 주세요.'); }, 8000);
      }, () => giveUp('방에 연결하지 못했어요. 인터넷을 확인해 주세요.'));
    };
    const to = setTimeout(() => giveUp('방에 연결하지 못했어요. 코드를 확인하고 다시 눌러 주세요.'), 30000);
    // 1) 바로 연결
    if (typeof Peer === 'undefined' || /[?&]relay=1/.test(location.search)) { tryRelay(); return; } // relay=1: 중계 서버 시험용
    const peer = this.peer = new Peer(me, { config: ICE });
    let p2pTimer = setTimeout(tryRelay, 4000); // 연결 서버가 4초 안에 답이 없으면 중계로
    peer.on('open', () => {
      if (state !== 'p2p') return;
      clearTimeout(p2pTimer); p2pTimer = setTimeout(tryRelay, 6000); // 바로 연결이 6초 안에 안 되면 중계로
      const c = this.hostConn = peer.connect(this.prefix + code, { metadata: { name }, reliable: true });
      c.on('open', () => { if (state !== 'p2p') return; clearTimeout(p2pTimer); this.via = 'p2p'; finish(); });
      c.on('data', d => this._handle(d));
      c.on('close', () => { if (this.hostConn === c) this.onHostLost && this.onHostLost(); });
    });
    peer.on('error', () => { if (state === 'p2p') { clearTimeout(p2pTimer); tryRelay(); } });
  },
  // 모두에게 (나 포함). 손님은 방장에게 보내고 방장이 다시 모두에게 돌려줌
  emit(msg) {
    if (this.isHost) {
      this._handle(msg); let relayed = false;
      for (const id in this.conns) { const c = this.conns[id]; if (c.relay) { relayed = true; continue; } try { c.send(msg); } catch (e) { } }
      if (relayed && this.mq) try { this.mq.publish(this.topic(this.myId.slice(this.prefix.length)) + '/all', JSON.stringify(msg)); } catch (e) { }
    }
    else if (this.hostConn) { try { this.hostConn.send(msg); } catch (e) { } }
  },
  sendTo(id, msg) { if (this.isHost && this.conns[id]) try { this.conns[id].send(msg); } catch (e) { } },
  _fromClient(id, msg) {
    msg._from = id;
    if (this.onHostMsg && this.onHostMsg(id, msg)) return; // 방장이 처리하고 끝
    this.emit(msg);
  },
  _handle(msg) { if (this.onMsg) try { this.onMsg(msg); } catch (e) { console.error(e); } },
  close() {
    const p = this.peer, mq = this.mq, wasHost = this.isHost, id = this.myId, hc = this.hostConn;
    this.peer = null; this.mq = null; this.hostConn = null; this.conns = {}; this.isHost = false; this.via = '';
    this.onMsg = this.onHostMsg = this.onJoin = this.onLeave = this.onHostLost = null;
    if (p) try { p.destroy(); } catch (e) { }
    if (mq) try {
      if (wasHost) mq.publish(this.topic(id.slice(this.prefix.length)) + '/hl', '1');
      else if (hc && hc.relay) hc.send && mq.publish(mq.options.will.topic, mq.options.will.payload);
      setTimeout(() => { try { mq.end(true); } catch (e) { } }, 200);
    } catch (e) { }
  },
};

// ---------- 비밀번호 자물쇠 창 ----------
function codeDialog({ title, text, count, onTry, onClose }) {
  const vals = Array(count).fill(0), nums = [];
  let cur = 0;
  const msg = h('div', { class: 'msg' });
  const mark = () => nums.forEach((n, i) => n.classList.toggle('cur', i === cur));
  const set = (i, v) => { vals[i] = (v + 10) % 10; nums[i].textContent = vals[i]; };
  const box = h('div', { class: 'panel lock-ui' },
    h('h3', null, title),
    h('div', { class: 'lock-text' }, text),
    h('div', { class: 'dials' }, vals.map((v, i) => {
      const n = h('div', { class: 'num', onclick: () => { cur = i; mark(); } }, '0'); nums.push(n);
      return h('div', { class: 'dial' },
        h('button', { onclick: () => set(i, vals[i] + 1) }, '▲'), n, h('button', { onclick: () => set(i, vals[i] - 1) }, '▼'));
    })),
    h('div', { class: 'btn-row' },
      h('button', { class: 'wbtn green', onclick: () => submit() }, '열기 (Enter)'),
      h('button', { class: 'wbtn', onclick: () => close() }, '닫기 (Esc)')),
    msg, h('div', { class: 'small-tip' }, '숫자키로 바로 입력할 수 있어요'));
  function submit() { const r = onTry(vals.slice()); if (r === true) close(); else if (r) fail(r); }
  function fail(t) { msg.textContent = t; box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
  function key(e) {
    if (/^Digit\d$/.test(e.code) || /^Numpad\d$/.test(e.code)) { set(cur, +e.code.slice(-1)); cur = Math.min(count - 1, cur + 1); mark(); return true; }
    if (e.code === 'Backspace') { cur = Math.max(0, cur - 1); mark(); return true; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { submit(); return true; }
    if (e.code === 'Escape') { close(); return true; }
    return false;
  }
  function close() { box.remove(); onClose && onClose(); }
  $('#hud').append(box); mark();
  return { close, key, fail, el: box };
}
