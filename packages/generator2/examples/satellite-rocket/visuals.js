function earth(g, x, y, R, t) {
  g.save(); const h = g.createRadialGradient(x, y, R * .9, x, y, R * 1.25); h.addColorStop(0, '#5fb8ff66'); h.addColorStop(1, '#5fb8ff00'); g.fillStyle = h; g.beginPath(); g.arc(x, y, R * 1.25, 0, 7); g.fill();
  g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = '#2b7fd4'; g.fill(); g.clip(); g.fillStyle = '#4fb56a';
  for (let i = 0; i < 7; i++) { const px = x - R * 1.6 + ((i * .53 * R + t * R * .16) % (3.2 * R)), py = y + R * [-.5, .25, -.1, .6, -.75, .1, .45][i]; g.beginPath(); g.ellipse(px, py, R * (.24 + .05 * (i % 3)), R * (.15 + .04 * (i % 2)), i, 0, 7); g.fill(); }
  g.fillStyle = '#0003'; g.beginPath(); g.arc(x + R * .5, y + R * .35, R * 1.25, 0, 7); g.arc(x, y, R * 1.6, 0, 7, true); g.fill('evenodd'); g.restore();
}
function sat(g, x, y, k, rot = 0) { // orange nose = the rocket, still attached
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); for (const e of [-1, 1]) { g.fillStyle = '#5b8cff'; g.fillRect(e > 0 ? 26 : -86, -17, 60, 34); D.line(g, [[e * 56, -17], [e * 56, 17]], '#fff', 3); }
  g.fillStyle = C.chalk; g.beginPath(); g.roundRect(-25, -29, 50, 58, 9); g.fill(); D.dot(g, [0, 0], 12, C.gold); g.restore();
}
function rocket(g, x, y, k, rot, t, burn = 1) { // points along +x before rot
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); if (burn) { g.fillStyle = C.gold; g.beginPath(); g.moveTo(-26, -11); g.lineTo(-58 - 16 * Math.sin(t * 40), 0); g.lineTo(-26, 11); g.fill(); }
  g.fillStyle = C.coral; g.beginPath(); g.moveTo(-26, -14); g.lineTo(12, -14); g.quadraticCurveTo(38, -8, 44, 0); g.quadraticCurveTo(38, 8, 12, 14); g.lineTo(-26, 14); g.fill(); D.dot(g, [8, 0], 7, C.chalk); g.restore();
}
const ring = (g, x, y, r, c, q = 1) => { g.save(); g.setLineDash([6, 20]); g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * q); g.stroke(); g.restore(); };
// Launch -> stop at height R (2R from centre) -> eject -> circular orbit. Rocket leaves up and backwards, as momentum requires.
VISUALS.launch = (g, s, o) => {
  const x = o.x || 540, R = o.R || 165, y = o.y || 965, k = o.k || 1, a = o.rise ? o.rise[0] : -9, d = o.rise ? o.rise[1] : 1;
  const e = o.ejectAt != null ? s.lines[o.ejectAt].start + (o.after || 0) : o.eject ?? 1e9, up = clamp((s.t - a) / d), h = R * (2 * up - up * up), q = s.t - e, top = y - 2 * R;
  ring(g, x, y, 2 * R, C.gold + 'aa', o.ring === 0 ? clamp(q / 1.2) : 1); earth(g, x, y, R, s.t);
  if (q < 0) { D.line(g, [[x, y - R], [x, y - R - h]], C.sky, 6, [3, 16]); if (up < 1 && up > 0) { g.fillStyle = C.gold; g.beginPath(); g.moveTo(x - 13 * k, y - R - h + 30 * k); g.lineTo(x, y - R - h + (70 + 14 * Math.sin(s.t * 40)) * k); g.lineTo(x + 13 * k, y - R - h + 30 * k); g.fill(); }
    rocket(g, x, y - R - h - 38 * k, .62 * k, -Math.PI / 2, s.t, 0); sat(g, x, y - R - h, k); }
  else { const th = -Math.PI / 2 + q * (o.w || 1.1); sat(g, x + 2 * R * Math.cos(th), y + 2 * R * Math.sin(th), k, th + Math.PI / 2);
    const rx = x - q * 330 * k, ry = top - q * (o.lift ?? 120) * k; if (rx > -80) rocket(g, rx, ry, k, Math.PI + .35, s.t);
    if (q < .45) { g.globalAlpha = 1 - q / .45; D.arc(g, [x, top], 30 + 260 * k * q, 0, 7, C.gold, 12 * k); g.globalAlpha = 1; } }
  if (o.height && up >= 1) { const p = ease((s.t - a - d) / .4), hx = x + 60; if (q < .3 || o.height === 2) { D.arrow(g, [hx, y - R], [hx, lerp(y - R, top + 8, p)], C.green, 6); D.text(g, 'R', [hx + 44, y - R * 1.5], 58, C.green, 'center', p); } }
  if (o.q != null) D.text(g, '?', [x + 235, top + 40], 190, C.coral, 'center', pop(s.since(o.q) / .4) * (1 + .06 * Math.sin(s.t * 7)));
};
// Small labelled diagram: v (up) and v0 (sideways) at 2R
VISUALS.speeds = (g, s) => {
  const x = 875, y = 1195, R = 58; ring(g, x, y, 2 * R, C.gold + 'aa'); earth(g, x, y, R, s.t); const top = y - 2 * R; sat(g, x, top, .55);
  const p = ease((s.since(1) - .2) / .6), q = ease((s.since(2) - .2) / .6);
  if (p > .05) { D.arrow(g, [x, top - 22], [x, top - 22 - 110 * p], C.sky, 8); D.text(g, 'v', [x - 44, top - 90], 56, C.sky, 'center', p); }
  if (q > .05) { D.arrow(g, [x + 52, top], [x + 52 + 130 * q, top], C.gold, 8); D.text(g, 'v₀', [x + 130, top + 52], 56, C.gold, 'center', q); }
  D.text(g, '2R', [x - 190, y], 50, C.chalk, 'center', 1);
};
// Rocket velocity components
VISUALS.parts = (g, s) => {
  const x = 900, y = 1290, a = ease(s.since(0) / .7), b = ease(s.since(1) / .7), c = ease((s.since(2) - .2) / .7);
  if (a > .05) { D.arrow(g, [x, y], [x - 270 * a, y], C.gold, 9); D.text(g, '9v₀', [x - 340, y - 6], 58, C.gold, 'center', a); }
  if (b > .05) { D.arrow(g, [x, y], [x, y - 130 * b], C.sky, 9); D.text(g, '10v', [x + 80, y - 80], 58, C.sky, 'center', b); }
  if (c > .05) D.arrow(g, [x, y], [x - 270 * c, y - 130 * c], C.coral, 9); rocket(g, x, y, .75, Math.PI + .45, s.t, c > .5);
};
// Strip under the options: rocket and satellite part ways
VISUALS.split = (g, s, o) => { if (o.until != null) g.globalAlpha *= 1 - clamp(s.since(o.until) / .2 + 1); const y = o.y || 1270, u = (s.t * .5) % 1.35, k = .62; if (u < .35) { sat(g, 540, y, k); rocket(g, 505, y, k * .8, Math.PI, s.t, 0); } else { const q = u - .35; sat(g, 540 + q * 110, y, k); rocket(g, 505 - q * 560, y - q * 20, k * .8, Math.PI, s.t); if (q < .2) { g.save(); g.globalAlpha *= 1 - q * 5; D.arc(g, [520, y], 20 + q * 200, 0, 7, C.gold, 8); g.restore(); } } };
// Closing question: orbit at the surface vs at height R, true speed ratio (angular rate 2^1.5 : 1)
VISUALS.two = (g, s) => { const x = 540, y = 930, R = 175; earth(g, x, y, R - 24, s.t); ring(g, x, y, R, C.coral); ring(g, x, y, 2 * R, C.gold);
  const w = .62; [[R, w * Math.SQRT2 * 2, .55, 1], [2 * R, w, .85, 2]].forEach(([r, om, k]) => { const th = -1.2 + s.t * om; sat(g, x + r * Math.cos(th), y + r * Math.sin(th), k, th + Math.PI / 2); });
  D.text(g, 'R', [x, y + R + 44], 52, C.coral); D.text(g, '2R', [x + 2 * R + 60, y], 56, C.gold); };
