// Drawing helpers + reusable animations. A reel adds its own in reels/<slug>/visuals.js:
//   VISUALS.name = (g, s, opt) => { ...draw on canvas context g... }
// s.t = seconds into scene, s.dur = scene length, s.since(i) = seconds since spoken line i began (negative before).
// Keep drawings inside x 60..1020, y 520..1320. Use only s for timing, never clocks or Math.random.
const C = { bg:'#10231f', chalk:'#f6f0dd', gold:'#ffb52e', coral:'#ff6f59', sky:'#79d3e8', green:'#7ddc8a', dim:'#f6f0dd55' };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => 1 - Math.pow(1 - clamp(x), 3);
const pop = x => { x = clamp(x); return x === 0 ? 0 : 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2); };
const lerp = (a, b, k) => a + (b - a) * k;
const D = {
  line(g, pts, color = C.chalk, w = 8, dash = []) {
    if (pts.length < 2) return;
    g.save(); g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.setLineDash(dash);
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); g.restore();
  },
  arrow(g, a, b, color = C.gold, w = 9) {
    const th = Math.atan2(b[1] - a[1], b[0] - a[0]), h = 30, e = [b[0] - Math.cos(th) * h * .7, b[1] - Math.sin(th) * h * .7];
    D.line(g, [a, e], color, w); g.save(); g.fillStyle = color; g.translate(...b); g.rotate(th);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-h, -h * .55); g.lineTo(-h, h * .55); g.fill(); g.restore();
  },
  dot(g, p, r = 22, color = C.gold) { g.fillStyle = color; g.beginPath(); g.arc(...p, r, 0, 7); g.fill(); },
  text(g, str, p, size = 52, color = C.chalk, align = 'center', scale = 1) {
    if (scale <= 0) return;
    g.save(); g.translate(...p); g.scale(scale, scale); g.font = `${D.font === 'Kalam' ? 700 : 800} ${size}px ${D.font || 'Baloo'}`; g.textAlign = align;
    g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(str, 0, 0); g.restore();
  },
  arc(g, p, r, a0, a1, color = C.chalk, w = 6) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(...p, r, a0, a1, a1 < a0); g.stroke(); },
};
const VISUALS = {
  // Plot curves: opt {x:[min,max], y:[min,max], xlabel, ylabel, curves:[{f:"x*x", color, at:lineIndex, label, area:[a,b]}], points:[{x,y,label,at}]}
  graph(g, s, o) {
    const B = [130, 560, 980, 1260], X = x => lerp(B[0], B[2], (x - o.x[0]) / (o.x[1] - o.x[0])), Y = y => lerp(B[3], B[1], (y - o.y[0]) / (o.y[1] - o.y[0]));
    const k = ease(s.t / .6), x0 = X(clamp(0, ...o.x)), y0 = Y(clamp(0, ...o.y));
    D.arrow(g, [B[0] - 20, y0], [lerp(B[0], B[2] + 30, k), y0], C.chalk, 6); D.arrow(g, [x0, B[3] + 20], [x0, lerp(B[3], B[1] - 30, k)], C.chalk, 6);
    D.text(g, o.xlabel || 'x', [B[2] + 20, y0 + 48], 46); D.text(g, o.ylabel || 'y', [x0 + 52, B[1] - 26], 46);
    g.save(); g.beginPath(); g.rect(B[0] - 20, B[1] - 40, B[2] - B[0] + 60, B[3] - B[1] + 80); g.clip();
    for (const c of o.curves || []) {
      const f = new Function('x', 'with(Math){return ' + c.f + '}'), p = ease(s.since(c.at || 0) / 1.3), pts = [];
      if (p <= 0) continue;
      const end = lerp(o.x[0], o.x[1], p);
      for (let i = 0; i <= 240; i++) { const x = lerp(o.x[0], end, i / 240), y = f(x); if (isFinite(y)) pts.push([X(x), Y(y)]); }
      if (c.area) { const q = ease((s.since(c.at || 0) - 1) / 1), b = lerp(c.area[0], c.area[1], q);
        g.save(); g.globalAlpha = .35; g.fillStyle = c.color || C.gold; g.beginPath(); g.moveTo(X(c.area[0]), y0);
        for (let i = 0; i <= 120; i++) { const x = lerp(c.area[0], b, i / 120); g.lineTo(X(x), Y(f(x))); } g.lineTo(X(b), y0); g.fill(); g.restore(); }
      D.line(g, pts, c.color || C.gold, 10); if (p < 1 && pts.length) D.dot(g, pts.at(-1), 15, C.chalk);
    }
    g.restore();
    for (const p of o.points || []) { const q = pop(s.since(p.at || 0) / .4); if (q > 0) { D.dot(g, [X(p.x), Y(p.y)], 17 * q, C.coral); D.text(g, p.label || '', [X(p.x), Y(p.y) - 52], 46, C.chalk, 'center', q); } }
  },
};
