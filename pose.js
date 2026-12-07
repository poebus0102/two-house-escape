// 숫자 자세 (게임 화면과 소개 홈페이지가 같이 씀, THREE 필요 없음)
// 팔 각도(도): 0 = 아래로, 90 = 옆으로, 180 = 위로. R = 노란 장갑 팔, L = 맨손 팔
// 캐릭터를 앞에서 보면 노란 장갑 팔이 보는 사람의 오른쪽에 있다
const POSES = [
  { L: 90, R: 90 }, { L: 0, R: 45 }, { L: 0, R: 90 }, { L: 0, R: 135 }, { L: 0, R: 180 },
  { L: 180, R: 180 }, { L: 45, R: 0 }, { L: 90, R: 0 }, { L: 135, R: 0 }, { L: 180, R: 0 },
];
const GLOVE = '#ffd21f';
// 자세표용 작은 사람 그림 (앞을 보고 있음 → 노란 장갑 팔은 그림의 오른쪽)
function drawPose(g, cx, cy, s, n) {
  const p = POSES[n];
  g.lineCap = 'round';
  g.strokeStyle = '#2a2440'; g.lineWidth = 5 * s;
  g.beginPath(); g.moveTo(cx, cy - 14 * s); g.lineTo(cx, cy + 14 * s); g.stroke(); // 몸
  g.beginPath(); g.moveTo(cx, cy + 14 * s); g.lineTo(cx - 8 * s, cy + 34 * s); g.moveTo(cx, cy + 14 * s); g.lineTo(cx + 8 * s, cy + 34 * s); g.stroke(); // 다리
  g.fillStyle = '#f0c9a0'; g.beginPath(); g.arc(cx, cy - 24 * s, 9 * s, 0, Math.PI * 2); g.fill(); g.stroke();
  const arm = (side, deg, glove) => {
    const a = deg * Math.PI / 180, len = 24 * s;
    const sx = cx + side * 3 * s, sy = cy - 10 * s;
    const ex = sx + side * Math.sin(a) * len, ey = sy + Math.cos(a) * len;
    g.strokeStyle = '#2a2440'; g.lineWidth = 5 * s; g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
    g.fillStyle = glove ? GLOVE : '#f0c9a0'; g.beginPath(); g.arc(ex, ey, (glove ? 6 : 4.5) * s, 0, Math.PI * 2); g.fill();
    g.lineWidth = 2 * s; g.stroke();
  };
  arm(1, p.R, true); arm(-1, p.L, false);
}
