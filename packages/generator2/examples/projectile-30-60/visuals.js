// Cricket version of projectile motion. Ground is y = 1314 in the stadium theme. Paths are the real equations (no air drag).
const Y0 = 1286, rad = d => d * Math.PI / 180, SHOTS = [[60, 'coral'], [30, 'sky']];
const path = (x0, R, d, k) => [x0 + R * k, Y0 - R * Math.tan(rad(d)) * k * (1 - k)];
const ball = (g, p, r, c, spin = 0) => { D.dot(g, p, r, c); g.save(); g.translate(...p); g.rotate(spin); for (const e of [-.16, .16]) D.line(g, [[e * r, -r * .9], [e * r, r * .9]], '#fff', r * .09, [r * .13, r * .2]); g.restore(); };
const batter = (g, x, sw, k = 1) => { // sw 0..1 = swing progress
  g.save(); g.translate(x, 1314); g.scale(k, k);
  D.line(g, [[-16, 0], [-8, -62], [14, 0]], '#fff', 17); D.line(g, [[-8, -62], [-4, -122]], C.shirt, 32); D.dot(g, [0, -160], 22, '#d59463');
  g.fillStyle = C.shirt; g.beginPath(); g.arc(0, -165, 25, Math.PI, 0); g.fill(); D.line(g, [[0, -165], [34, -165]], C.shirt, 7);
  const a = lerp(2.5, -.75, sw), h = [28 * Math.cos(a) + 4, -100 + 28 * Math.sin(a)]; D.line(g, [[-4, -114], h], '#d59463', 13);
  D.line(g, [h, [h[0] + 88 * Math.cos(a), h[1] + 88 * Math.sin(a)]], '#e8c48a', 20); g.restore(); };
// Intro: a six hit straight at the camera
VISUALS.bigSix = (g, s) => {
  const hit = .3, k = clamp((s.t - hit) / (s.dur - hit)), sw = ease((s.t - .12) / .3);
  batter(g, 200, sw, 2);
  const p = [lerp(330, 780, ease(k)), 1100 - 370 * Math.sin(k * 2.0)];
  for (let i = 1; i < 9; i++) { const q = k - i * .025; if (q > 0) { g.globalAlpha = .3 - i * .03; D.dot(g, [lerp(330, 780, ease(q)), 1100 - 370 * Math.sin(q * 2.0)], 18 + 130 * q * q, C.gold); g.globalAlpha = 1; } }
  if (s.t > .12) ball(g, p, 20 + 150 * k * k, '#d8342b', s.t * 9);
};
VISUALS.twoBalls = (g, s, o) => {
  const x0 = 150, R = 800, T = d => 1.75 * Math.sin(rad(d)) / Math.sin(rad(60)); // flight times 1 : 1.732
  const t = o.mode === 'tease' ? .85 * Math.pow(clamp((s.t - .05) / (s.dur - .3)), .7) : o.mode === 'loop' ? (s.t * .8) % 2.6 : .85 + s.t * .9;
  batter(g, 90, ease(t / .15));
  for (const [d, cn] of SHOTS) {
    const c = C[cn], k = clamp(t / T(d)), pts = []; for (let i = 0; i <= 80; i++) pts.push(path(x0, R, d, k * i / 80));
    D.line(g, pts, c, 9, [4, 20]); ball(g, path(x0, R, d, k), d === 60 ? 42 : 26, c, t * 8);
    if (k > .5) { const top = path(x0, R, d, .5); D.text(g, d + '°', [top[0], top[1] - 56], 64, c); }
    if (k >= 1) { const q = clamp((t - T(d)) / .4); g.globalAlpha = 1 - q; D.arc(g, [x0 + R, Y0], 40 + 100 * q, Math.PI, 2 * Math.PI, c, 10); g.globalAlpha = 1; }
  }
  if (o.mode === 'tease') D.text(g, '?', [x0 + R, Y0 - 100], 180, C.gold, 'center', pop(s.since(1) / .4) * (1 + .06 * Math.sin(s.t * 7)));
  if (o.mode === 'reveal') {
    const q = ease(s.since(1) / .7), m = x0 + R / 2; if (q > 0) for (const e of [1, -1]) D.arrow(g, [m, Y0 + 72], [m + e * R / 2 * q, Y0 + 72], C.gold);
    [['30°', 280, C.sky, 0], ['+', 410, C.chalk, .5], ['60°', 540, C.coral, .5], ['=', 670, C.chalk, 1], ['90°', 810, C.gold, 1]].forEach(([a, x, c, w]) => D.text(g, a, [x, 560], 110, c, 'center', pop((s.since(1) - w) / .35)));
  }
};
// Small height comparison under the question / answer
VISUALS.heights = (g, s, o) => {
  const show = o.mode === 'show', R = show ? 480 : 400, x0 = show ? 300 : 340, p = ease((s.t - .3) / 1.4), loop = (s.t * .45) % 1;
  for (const [d, cn] of SHOTS) {
    const c = C[cn], pts = []; for (let i = 0; i <= 60; i++) pts.push(path(x0, R, d, p * i / 60)); D.line(g, pts, c, 7, [3, 15]);
    if (p >= 1) ball(g, path(x0, R, d, loop), 17, c, s.t * 8);
    const x = d === 60 ? x0 - 70 : x0 + R + 70, top = path(x0, R, d, .5)[1], q = ease((s.t - .9) / .5);
    if (q > 0) { D.line(g, [[x0 + R / 2, top], [x, top]], c + '66', 4, [10, 12]); D.arrow(g, [x, Y0 + 10], [x, lerp(Y0 + 10, top, q)], c, 7); D.text(g, show ? (d === 60 ? '3h' : 'h') : 'H?', [x + (d === 60 ? -75 : 70), (Y0 + top) / 2], 62, c, 'center', q); }
  }
};
// Board: bars grow in the true ratio 1 : 3 when the last step is spoken
VISUALS.bars = (g, s) => {
  const q = ease((s.since(3) - .1) / 1);
  if (q > 0) for (const [x, h, cn, d, r] of [[868, 100, 'sky', '30°', '1'], [985, 300, 'coral', '60°', '3']]) { g.fillStyle = C[cn]; g.beginPath(); g.roundRect(x - 48, 1314 - h * q, 96, h * q, [16, 16, 0, 0]); g.fill(); D.text(g, r, [x, 1314 - h * q / 2], 64, C.ink, 'center', q); D.text(g, d, [x, 1270 - h * q], 52, C[cn], 'center', q); }
};
