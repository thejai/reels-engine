// A theme = colours + a moving backdrop, chosen by reel.json "theme". Keep backdrops faint: text sits on top.
// A reel can add its own in visuals.js: THEMES.name = { bg, chalk, gold, coral, sky, green, ink, shirt, draw(g, t) {...} }
const wave = (g, y, amp, len, sp, t, color, w) => { const p = []; for (let x = -20; x <= 1100; x += 12) p.push([x, y + amp * Math.sin(x / len + t * sp)]); D.line(g, p, color, w); };
const each = (n, f) => { for (let i = 0; i < n; i++) f(i, (i * 0.6180339) % 1, (i * 0.7548776) % 1); };
const GRID = (g, color, step = 60) => { g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); for (let y = step; y < 1920; y += step) { g.moveTo(0, y); g.lineTo(1080, y); } for (let x = step; x < 1080; x += step) { g.moveTo(x, 0); g.lineTo(x, 1920); } g.stroke(); };
const THEMES = {
  board: { bg: '#10231f', chalk: '#f6f0dd', gold: '#ffb52e', coral: '#ff6f59', sky: '#79d3e8', green: '#7ddc8a', ink: '#17302a', shirt: '#d9533c', draw(g) { GRID(g, '#f6f0dd0d'); } },
  // mechanics: floodlit cricket ground. Ground line is y = 1314.
  stadium: { bg: '#14213d', chalk: '#fdf8ea', gold: '#ffc933', coral: '#ff6b5e', sky: '#8fdcff', green: '#8be08f', ink: '#14213d', shirt: '#2f7fd6', draw(g, t) {
    for (const [x, d] of [[70, 1], [1010, -1]]) { g.fillStyle = '#fff6c21a'; g.beginPath(); g.moveTo(x, 150); g.lineTo(x + d * 250, 1314); g.lineTo(x + d * 900, 1314); g.fill(); D.line(g, [[x, 150], [x, 1200]], '#2b3d66', 12); for (let i = 0; i < 6; i++) D.dot(g, [x - 30 + (i % 3) * 30, 120 + (i > 2) * 32], 12, '#fff3b8'); }
    g.fillStyle = '#1d2e54'; g.beginPath(); g.moveTo(0, 1190); g.quadraticCurveTo(540, 1130, 1080, 1190); g.lineTo(1080, 1314); g.lineTo(0, 1314); g.fill();
    each(150, (i, a, b) => D.dot(g, [a * 1080, 1196 + b * 100 + 4 * Math.sin(t * 6 + i)], 7, ['#ff6b5e55', '#ffc93355', '#8fdcff55', '#fdf8ea44'][i % 4]));
    g.fillStyle = '#2c7a4b'; g.fillRect(0, 1314, 1080, 606); g.fillStyle = '#348a56'; for (let i = 0; i < 5; i++) g.fillRect(i * 240, 1314, 120, 606); } },
  // current, magnetism: glowing circuit tracks with moving charges
  circuit: { bg: '#1c1433', chalk: '#f7f3ff', gold: '#ffe14d', coral: '#ff7a8a', sky: '#7fe0ff', green: '#8ff0b0', ink: '#1c1433', shirt: '#7a4fd0', draw(g, t) {
    for (let r = 0; r < 7; r++) { const y = 150 + r * 260, m = 200 + (r * 233) % 640, h = r % 2 ? 90 : -90; D.line(g, [[0, y], [m, y], [m + 60, y + h], [1080, y + h]], '#4a3a78', 6); D.dot(g, [m, y], 14, '#4a3a78');
      for (let k = 0; k < 3; k++) { const x = ((t * 190 + k * 380 + r * 90) % 1140), yy = x < m ? y : x < m + 60 ? y + h * (x - m) / 60 : y + h; D.dot(g, [x, yy], 9, '#ffe14daa'); } } } },
  // SHM, sound, waves
  ocean: { bg: '#06283d', chalk: '#effaff', gold: '#ffd166', coral: '#ff8066', sky: '#6fe3ff', green: '#7ef0c0', ink: '#06283d', shirt: '#0fa3a3', draw(g, t) { for (let i = 0; i < 9; i++) wave(g, 170 + i * 210, 26 + i * 3, 90 + i * 9, 1.4 - i * .08, t, '#4fc3e826', 8); } },
  // ray optics, interference
  optics: { bg: '#17171f', chalk: '#ffffff', gold: '#ffd84a', coral: '#ff6a6a', sky: '#6ecbff', green: '#79e88c', ink: '#17171f', shirt: '#e0568a', draw(g, t) { const o = [150, 700]; ['#ff5a5a', '#ff9d3c', '#ffe14d', '#62e07a', '#4db8ff', '#9a7bff'].forEach((c, i) => { const y = 480 + i * 190 + 26 * Math.sin(t * .8); g.fillStyle = c + '1c'; g.beginPath(); g.moveTo(...o); g.lineTo(1080, y); g.lineTo(1080, y + 190); g.fill(); }); D.line(g, [[0, 860], o], '#ffffff33', 10); } },
  // thermodynamics, heat
  furnace: { bg: '#331313', chalk: '#fff4e6', gold: '#ffc145', coral: '#ff7d4d', sky: '#8fd8ff', green: '#a8e88a', ink: '#331313', shirt: '#e8702a', draw(g, t) { each(60, (i, a, b) => { const y = 1920 - ((t * (70 + 120 * b) + b * 1920) % 1920); D.dot(g, [a * 1080 + 26 * Math.sin(t * 2 + i), y], 5 + 12 * b, `rgba(255,${120 + 80 * a | 0},50,${.28 * y / 1920})`); }); } },
  // gravitation, modern physics
  space: { bg: '#0d0d26', chalk: '#f5f3ff', gold: '#ffcf5c', coral: '#ff7f9f', sky: '#86d5ff', green: '#92efb4', ink: '#0d0d26', shirt: '#5661d6', draw(g, t) { each(110, (i, a, b) => D.dot(g, [a * 1080, b * 1920], 2 + 3 * ((i * .37) % 1), `rgba(255,255,255,${.25 + .22 * Math.sin(t * 2 + i)})`)); g.fillStyle = '#ff9d5c22'; g.beginPath(); g.arc(960, 330, 150, 0, 7); g.fill(); g.strokeStyle = '#ffcf5c2e'; g.lineWidth = 14; g.beginPath(); g.ellipse(960, 330, 250, 54, -.35, 0, 7); g.stroke(); } },
  // all chemistry: bubbles and drifting hexagon molecules
  lab: { bg: '#0c2e2b', chalk: '#f2fff8', gold: '#e8f05a', coral: '#ff8a70', sky: '#7de8ee', green: '#8df0a0', ink: '#0c2e2b', shirt: '#eef4f1', draw(g, t) { each(9, (i, a, b) => { const c = [a * 1080, b * 1800 + 20 * Math.sin(t + i)], r = 62, p = []; for (let k = 0; k <= 6; k++) p.push([c[0] + r * Math.sin(k * Math.PI / 3 + t * .15 + i), c[1] + r * Math.cos(k * Math.PI / 3 + t * .15 + i)]); D.line(g, p, '#7de8ee24', 7); p.slice(1).forEach((q, k) => k % 2 && D.dot(g, q, 11, '#7de8ee2e')); }); each(26, (i, a, b) => D.arc(g, [b * 1080, 1920 - ((t * (60 + 90 * a) + a * 1920) % 1920)], 8 + 16 * b, 0, 7, '#e8f05a2e', 4)); } },
  // game show, for the quiz format
  arcade: { bg: '#4a1fb8', chalk: '#ffffff', gold: '#ffd60a', coral: '#ff6b9d', sky: '#4ddcff', green: '#4be08a', ink: '#1d0b4f', shirt: '#ff6b9d', draw(g, t) { g.save(); g.translate(540, 860); g.rotate(t * .12); g.fillStyle = '#5b2bd4'; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-190, -1500); g.lineTo(190, -1500); g.fill(); } g.restore(); } },
  // light paper, for the notebook format
  paper: { bg: '#fcf7ea', chalk: '#25304f', gold: '#d97706', coral: '#d6336c', sky: '#2f7fd6', green: '#2b9348', ink: '#fffdf6', shirt: '#2f7fd6', draw(g) { for (let y = 130; y < 1920; y += 74) D.line(g, [[0, y], [1080, y]], '#7fa8d92e', 3); D.line(g, [[92, 0], [92, 1920]], '#e0506a66', 4); for (let y = 90; y < 1920; y += 120) { D.dot(g, [40, y], 17, '#25304f22'); } } },
  // a light comic page, for the story format
  comic: { bg: '#fff3d1', chalk: '#1b1b1f', gold: '#d97706', coral: '#d6283b', sky: '#1f6fd1', green: '#23803d', ink: '#ffffff', shirt: '#1f6fd1', draw(g, t) { g.save(); g.translate(540, 900); g.rotate(t * .03); g.fillStyle = '#ffe08f'; for (let i = 0; i < 14; i++) { g.rotate(Math.PI / 7); g.beginPath(); g.moveTo(0, 0); g.lineTo(-150, -1500); g.lineTo(150, -1500); g.fill(); } g.restore(); } },
  // a detective's board, for the mistake format
  noir: { bg: '#1d1815', chalk: '#fbf5ea', gold: '#ffc24d', coral: '#ff6b6b', sky: '#8fd3ff', green: '#86e09a', ink: '#1d1815', shirt: '#d92f3a', draw(g, t) { const x = 540 + 260 * Math.sin(t * .35), q = g.createRadialGradient(x, 700, 60, x, 800, 1000); q.addColorStop(0, '#5a4636'); q.addColorStop(1, '#1d181500'); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920); each(90, (i, a, b) => D.dot(g, [a * 1080, b * 1920], 3, '#ffffff0d')); } },
  // an instrument panel, for the formula format
  console: { bg: '#07212c', chalk: '#e9fbff', gold: '#ffd45e', coral: '#ff8a7a', sky: '#37d5ff', green: '#6df0a8', ink: '#07212c', shirt: '#37d5ff', draw(g, t) { GRID(g, '#37d5ff10', 45); GRID(g, '#37d5ff1c', 225); for (let i = 0; i < 5; i++) { const y = ((t * 90 + i * 400) % 2000) - 40; D.line(g, [[45 + i * 225, y - 90], [45 + i * 225, y]], '#37d5ff40', 5); } } },
  // computer based test, for the exam format
  exam: { bg: '#eef2f8', chalk: '#1d2433', gold: '#c26a00', coral: '#d6283b', sky: '#1d5fd0', green: '#23803d', ink: '#ffffff', shirt: '#1d3f8f', draw(g) { GRID(g, '#1d3f8f0a', 54); } },
  // all maths: graph paper with a travelling curve
  graphpaper: { bg: '#1b2a6b', chalk: '#ffffff', gold: '#ffd23f', coral: '#ff8c7a', sky: '#8fe3ff', green: '#94f0a6', ink: '#1b2a6b', shirt: '#f0764a', draw(g, t) { GRID(g, '#ffffff12', 54); GRID(g, '#ffffff1a', 270); wave(g, 960, 330, 170, .5, t, '#ffd23f1c', 14); } },
};
