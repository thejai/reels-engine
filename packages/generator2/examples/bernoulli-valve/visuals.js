// Pipe + valve + pressure gauge. The valve starts opening at time a and takes d seconds.
const flow = (t, a, d = .9) => { const q = t - a; return { open: clamp(q / d), run: q < 0 ? 0 : q < d ? q * q / 2 / d : q - d / 2, q }; };
const WATER = '#2f9fe0';
function pipe(g, y, h, f, t, k = 1) { // y = centre, h = bore, k = detail scale
  const x0 = -20, vx = 730, x1 = 870, top = y - h / 2, bot = y + h / 2, end = 1312;
  g.fillStyle = '#0b3a57'; g.fillRect(x0, top, x1 - x0, h);
  g.fillStyle = WATER; g.fillRect(x0, top, vx - x0, h);
  if (f.open > 0) {
    const thick = h * f.open; g.fillRect(vx, bot - thick, x1 - vx, thick);
    const p = clamp((f.q - .15) / .5), dx = 40 + 110 * f.open, up = [], lo = [];
    for (let i = 0; i <= 24; i++) { const u = p * i / 24, wob = 4 * k * Math.sin(u * 14 - t * 22); up.push([x1 + dx * u + 14 * k * u, Math.min(end, bot - thick + (end - bot + thick) * u * u + wob)]); lo.push([x1 + dx * u * .72, Math.min(end, bot + (end - bot) * u * u - wob)]); }
    g.beginPath(); up.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); lo.reverse().forEach(q => g.lineTo(...q)); g.fill();
    if (p >= 1) for (let i = 0; i < 9; i++) { const u = (t * 1.9 + i * .37) % 1, s = (i % 2 ? 1 : -1) * (20 + i * 9); D.dot(g, [Math.min(1060, x1 + dx + s * u), end - 4 * 62 * k * u * (1 - u)], 8 * k + 2, '#a9e4ff'); }
  }
  for (let i = 0; i < 30; i++) { // drifting bubbles show the flow speed
    const x = x0 + ((i * 67.3 + f.run * 420) % (x1 - x0)), yy = top + h * (.16 + .68 * ((i * .618) % 1)); if (x > vx && f.open < .5) continue;
    const tail = 34 * f.open * k; if (tail > 1) D.line(g, [[x - tail, yy], [x, yy]], '#d6f3ff99', 5 * k); D.dot(g, [x, yy], 6 * k + 1, '#d6f3ff'); }
  D.line(g, [[x0, top], [x1, top]], C.chalk, 13 * k); D.line(g, [[x0, bot], [x1, bot]], C.chalk, 13 * k);
  D.line(g, [[vx, top], [vx, lerp(bot, top, f.open)]], C.coral, 22 * k); // gate lifts
  const wy = top - 62 * k; D.line(g, [[vx, top], [vx, wy]], C.chalk, 14 * k); g.save(); g.translate(vx, wy); g.scale(1, .42); g.rotate(f.open * 7);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; D.line(g, [[-66 * k * Math.cos(a), -66 * k * Math.sin(a)], [66 * k * Math.cos(a), 66 * k * Math.sin(a)]], C.coral, 14 * k); } D.arc(g, [0, 0], 68 * k, 0, 7, C.coral, 18 * k); g.restore();
}
function gauge(g, x, y, r, pipeTop, val, label, t) { // val 0..1
  D.line(g, [[x, y + r], [x, pipeTop]], C.chalk, r * .2); D.dot(g, [x, y], r, C.chalk); D.dot(g, [x, y], r * .87, C.ink);
  const A = v => Math.PI * (.8 + 1.4 * v);
  D.arc(g, [x, y], r * .72, A(0), A(.5), C.green, r * .1); D.arc(g, [x, y], r * .72, A(.5), A(.75), C.gold, r * .1); D.arc(g, [x, y], r * .72, A(.75), A(1), C.coral, r * .1);
  const a = A(val + .012 * Math.sin(t * 19)); D.line(g, [[x, y], [x + r * .62 * Math.cos(a), y + r * .62 * Math.sin(a)]], C.chalk, r * .08); D.dot(g, [x, y], r * .11, C.chalk);
  D.text(g, label, [x, y + r * .55], r * .42, C.gold);
}
VISUALS.tap = (g, s, o) => {
  // when does the valve open? seconds, or start of spoken line "openAt"
  const a = o.openAt != null ? s.lines[o.openAt].start + (o.after || .1) : (o.start ?? .15), f = flow(s.t, a, o.d);
  const y = 1080, h = 130, val = lerp(.86, .3, ease(f.open)), low = f.open > .55;
  pipe(g, y, h, f, s.t);
  gauge(g, 360, o.big ? 780 : 830, o.big ? 175 : 140, y - h / 2, val, low ? 'P₂' : 'P₁', s.t);
  if (o.q) D.text(g, '?', [600, 760], 210, C.coral, 'center', pop(s.since(o.q) / .4) * (1 + .06 * Math.sin(s.t * 7)));
  if (f.open > .3 && o.speed) { D.text(g, 'speed v', [540, 1215], 58, C.gold, 'center', ease((f.open - .3) / .7)); D.arrow(g, [650, 1215], [650 + 150 * f.open, 1215], C.gold); }
  if (o.energy) { // total stays equal: pressure share turns into motion share
    const W = 940, x = 70, yb = 430, k = .42 * ease(f.open), w1 = W * (1 - k), q = ease(s.t / .5); g.save(); g.globalAlpha *= q;
    g.fillStyle = C.sky; g.fillRect(x, yb, w1, 108); g.fillStyle = C.coral; g.fillRect(x + w1, yb, W - w1, 108); g.strokeStyle = C.chalk; g.lineWidth = 7; g.strokeRect(x, yb, W, 108);
    D.text(g, 'Pressure', [x + w1 / 2, yb + 58], 60, C.ink); if (k > .3) D.text(g, 'Speed', [x + w1 + (W - w1) / 2, yb + 58], 60, C.ink); g.restore();
  }
  if (o.times) { D.text(g, 'P₁ − P₂', [70, 535], 76, C.sky, 'left', pop((s.t - .3) / .4)); D.text(g, '× 4', [360, 535], 92, C.sky, 'left', pop((s.t - .7) / .4)); D.text(g, 'speed × ?', [1010, 535], 92, C.gold, 'right', pop((s.t - 1.5) / .4) * (1 + .03 * Math.sin(s.t * 6))); }
};
// Slim version for question, board and answer scenes
VISUALS.slim = (g, s, o) => { const f = flow(s.t, o.start ?? .8); pipe(g, 1270, 44, f, s.t, .42); if (o.gauge) gauge(g, o.gx || 360, 1165, 58, 1248, lerp(.86, .3, ease(f.open)), f.open > .55 ? 'P₂' : 'P₁', s.t); };
