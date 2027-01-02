const FAM = [
  { n: 15, name: 'Pnicogen', c: 'coral', el: ['N', 'P', 'As', 'Sb', 'Bi', 'Mc'], z: [7, 15, 33, 51, 83, 115] },
  { n: 16, name: 'Chalcogen', c: 'gold', el: ['O', 'S', 'Se', 'Te', 'Po', 'Lv'], z: [8, 16, 34, 52, 84, 116] },
  { n: 17, name: 'Halogen', c: 'green', el: ['F', 'Cl', 'Br', 'I', 'At', 'Ts'], z: [9, 17, 35, 53, 85, 117] },
  { n: 18, name: 'Noble gas', c: 'sky', el: ['Ne', 'Ar', 'Kr', 'Xe', 'Rn', 'Og'], z: [10, 18, 36, 54, 86, 118] }];
function tile(g, x, y, w, h, sym, z, color, o = {}) { // x,y = centre
  const k = o.k ?? 1; if (k <= 0) return; g.save(); g.translate(x, y); g.rotate(o.r || 0); g.scale(k, k); g.globalAlpha *= o.a ?? 1;
  g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h * .16); g.fillStyle = o.hollow ? C.bg : color; g.fill(); g.strokeStyle = color; g.lineWidth = 6; g.stroke();
  const ink = o.hollow ? color : C.ink; D.text(g, sym, [z ? w * .06 : 0, h * .06], Math.min(h * .58, w * .48), ink); if (z) D.text(g, String(z), [-w / 2 + h * .12, -h / 2 + h * .2], h * (h > 200 ? .2 : .27), ink, 'left'); g.restore();
}
const COLX = i => 165 + i * 250;
// The group 15-18 corner of the periodic table. mode intro: tiles rain in. mode teach: follows the spoken lines.
VISUALS.table = (g, s, o) => {
  const teach = o.mode === 'teach', y0 = teach ? 620 : 700, dy = teach ? 118 : 112;
  FAM.forEach((f, i) => {
    const c = C[f.c], on = teach ? clamp((s.since(0) - i * .4) / .25) : 1;
    if (teach) { D.text(g, f.name, [COLX(i), 490], 50, c, 'center', pop((s.since(0) - i * .4) / .3)); D.text(g, 'Group ' + f.n, [COLX(i), 540], 34, C.chalk, 'center', on); }
    f.el.forEach((e, r) => {
      const last = r === 5, y = y0 + r * dy;
      if (!teach) { const p = clamp((s.t - (5 - r) * .13 - i * .06 + .3) / .45); tile(g, lerp(COLX(i) + 1100, COLX(i), ease(p)), y, 200, 96, last ? '?' : e, f.z[r], c, { hollow: !last, k: last ? 1 + .05 * Math.sin(s.t * 8 + i) : 1 }); return; }
      if (!last) return tile(g, COLX(i), y, 200, 100, e, f.z[r], c, { hollow: true, a: lerp(.35, 1, on) * (s.since(1) > 0 ? lerp(1, .4, clamp(s.since(1) / .4)) : 1) });
      const num = pop((s.since(1) - .2 - i * .3) / .35), rev = s.since(2) - i * .28, flip = clamp(rev / .3);
      if (num > 0) { g.save(); g.translate(COLX(i), y + 8); g.scale(Math.max(.02, Math.abs(Math.cos(flip * Math.PI))), 1); tile(g, 0, 0, 218, 116, flip > .5 ? e : '?', f.z[r], c, { k: num * (1 + .03 * Math.sin(s.t * 6 + i)) }); g.restore(); }
    });
  });
};
// Hook: four mystery tiles in the question's shuffled order
VISUALS.mystery = (g, s) => [[2, 'Ts'], [3, 'Og'], [1, 'Lv'], [0, 'Mc']].forEach(([f, e], i) => {
  const y = 960 + 26 * Math.sin(s.t * 3.2 + i * 1.3), k = pop((s.t - i * .16 + .1) / .35);
  tile(g, COLX(i), y, 218, 230, e, 0, C[FAM[f].c], { k, r: .06 * Math.sin(s.t * 2.6 + i * 2) });
  D.text(g, '?', [COLX(i), y - 215], 150, C.chalk, 'center', pop((s.since(1) - i * .14) / .35));
  const w = 150 + 40 * Math.sin(s.t * 3.2 + i * 1.3); g.fillStyle = '#0005'; g.beginPath(); g.ellipse(COLX(i), 1200, w * .5 * k, 13, 0, 0, 7); g.fill();
});
// Strip: ask = shuffled and wobbling, fill = lands one per spoken line, show = all in order
VISUALS.strip = (g, s, o) => {
  const y = o.y || 1235, h = o.h || 120;
  (o.mode === 'ask' ? [2, 3, 1, 0] : [0, 1, 2, 3]).forEach((fi, i) => {
    const f = FAM[fi], c = C[f.c];
    if (o.mode === 'ask') return tile(g, COLX(i), y + 6 * Math.sin(s.t * 5 + i), 200, h, f.el[5], 0, c, { r: .04 * Math.sin(s.t * 4 + i * 2) });
    if (o.mode === 'fill') { D.text(g, String(f.n), [COLX(i), y - h / 2 - 40], 48, c); tile(g, COLX(i), y, 204, h, '', 0, c, { hollow: true, a: .5 }); const p = clamp((s.since(i) - .7) / .35); if (p > 0) tile(g, COLX(i), lerp(y - 260, y, p * p), 204, h, f.el[5], f.z[5], c, { a: p }); return; }
    tile(g, COLX(i), y - 14 * Math.abs(Math.sin(s.t * 4 - i * .7)), 204, h, f.el[5], f.z[5], c);
  });
};
VISUALS.next = (g, s) => {
  [[3, 'Og', 118], [null, '?', 119]].forEach(([f, e, z], i) => { const c = f === null ? C.coral : C[FAM[f].c], x = 290 + i * 500; tile(g, x, 890, 330, 330, e, z, c, { k: pop((s.t - i * .5) / .4) * (i ? 1 + .05 * Math.sin(s.t * 6) : 1), hollow: !i }); });
  const q = ease((s.t - .35) / .4); if (q > 0) D.arrow(g, [475, 890], [475 + 125 * q, 890], C.chalk, 12);
  [['Halogen', 'green'], ['Noble gas', 'sky'], ['Alkali metal', 'gold']].forEach(([n, c], i) => D.text(g, n + '?', [[190, 510, 850][i], 1190 + 12 * Math.sin(s.t * 3 + i)], 58, C[c], 'center', pop((s.t - 1.2 - i * .2) / .3)));
};
