// Reel formats other than "teacher". Same reel.json scenes, very different look.
const capWords = (S, L, since) => { const li = Math.max(0, S.lines.findLastIndex((_, k) => since(k) >= -.05)), w = S.lines[li].cap.replace(/ (\p{Extended_Pictographic})/gu, '\u00a0$1').split(' '), tot = w.reduce((a, x) => a + x.length + 1, 0), pr = since(li) / (L.lines[li].end - L.lines[li].start); let a = 0;
  const now = w.map(x => { const s = a / tot; a += x.length + 1; return { x, s, e: a / tot }; }); return { li, pr, w: now, cur: Math.max(0, now.findLastIndex(q => pr >= q.s)) }; };
const FRAMED = ['intro', 'hook', 'concept', 'cta'];
// notebook: animation sits in a taped photo
function polaroid(S, lt) {
  if (!FRAMED.includes(S.type)) return;
  const k = pop((lt + .1) / .35); g.translate(570, 985); g.rotate((S.type === 'hook' ? 1.3 : -1.3) * Math.PI / 180); g.scale(k, k);
  g.shadowColor = '#0004'; g.shadowBlur = 30; g.shadowOffsetY = 12; g.fillStyle = '#fff'; g.fillRect(-470, -430, 940, 860); g.shadowColor = 'transparent'; g.fillStyle = '#eef6fb'; g.fillRect(-445, -405, 890, 790);
  g.fillStyle = '#ffe14dbb'; g.save(); g.rotate(-.06); g.fillRect(-110, -462, 220, 62); g.restore();
  g.beginPath(); g.rect(-445, -405, 890, 790); g.clip(); g.scale(.83, .83); g.translate(-540, -875);
}
// cinema: slow push in / pull out, alternating, with a shake on each cut
function camera(S, L, i, lt) {
  const p = lt / L.dur, big = FRAMED.includes(S.type), z = big ? (i % 2 ? lerp(1.11, 1.03, ease(p * 1.2)) : lerp(1.02, 1.1, p)) : 1, sh = big ? 16 * Math.exp(-lt * 7) : 0;
  g.translate(540 + sh * Math.sin(lt * 70), (big ? 1000 : 960) + sh * Math.cos(lt * 57)); if (big) g.rotate((i % 2 ? 1 : -1) * lerp(.014, -.008, p)); g.scale(z, z); g.translate(-540, -960);
}
// quiz: animation plays on a TV with chasing bulbs
function tv(S, lt) {
  if (!FRAMED.includes(S.type)) return;
  const k = pop((lt + .1) / .35), w = 470, h = 405; g.translate(540, 970); g.scale(k, k); g.fillStyle = C.gold; g.beginPath(); g.roundRect(-w, -h, 2 * w, 2 * h, 60); g.fill();
  const B = []; for (let i = 0; i < 12; i++) { const x = lerp(-w + 50, w - 50, i / 11); B.push([x, -h + 21], [-x, h - 21]); } for (let i = 1; i < 9; i++) { const y = lerp(-h + 21, h - 21, i / 9); B.push([-w + 21, y], [w - 21, -y]); }
  B.forEach((b, i) => D.dot(g, b, 11, (i + Math.floor(lt * 7)) % 3 ? '#fff' : C.coral)); g.beginPath(); g.roundRect(-w + 42, -h + 42, 2 * w - 84, 2 * h - 84, 34); g.fillStyle = C.ink; g.fill(); g.clip(); g.scale(.815, .815); g.translate(-540, -880);
}
function quiz(S, L, i, lt, since, el, c) {
  $('#cap').innerHTML = c.w.map((q, k) => `<i class="${k === c.cur && c.pr < 1 ? 'now' : k > c.cur ? 'off' : ''}">${q.x}</i>`).join(' ');
  el.style.transform = i ? `translateY(${(1 - pop(lt / .4)) * -500}px)` : ''; el.style.opacity = 1;
  const ans = R.scenes.findIndex(s => s.type === 'answer'), won = i > ans || (i === ans && since(0) > .4); D.text(g, 'SCORE ' + (won ? 10 : 0), [1010, 150], 52, C.gold, 'right', i === ans && won ? 1 + .3 * Math.max(0, 1 - (since(0) - .4) / .4) : 1); D.text(g, 'ROUND 1', [70, 150], 52, '#fff', 'left');
  if (S.type === 'question') { const a = since(S.optionsAt ?? S.lines.length - 1), left = 1 - clamp(a / (L.dur - L.lines.at(-1).start)); if (a > 0) { D.line(g, [[70, 1376], [1010, 1376]], C.ink, 34); D.line(g, [[70, 1376], [70 + 940 * left, 1376]], left < .35 ? C.coral : C.gold, 22); } }
  if (S.type === 'answer') { el.querySelectorAll('.opt').forEach((o, k) => o.style.background = k === okI() && since(0) > .1 ? C.green : ''); const q = since(0) - .2; if (q > 0) for (let k = 0; k < 90; k++) { const a = k * 2.399, v = 500 + (k * 137) % 700, x = 540 + Math.cos(a) * v * q * .6, y = 620 + Math.sin(a) * v * q * .6 + 620 * q * q; g.save(); g.translate(x, y); g.rotate(a + q * 7); g.fillStyle = [C.gold, C.coral, C.sky, C.green][k % 4]; g.fillRect(-13, -8, 26, 16); g.restore(); } }
  if (S.type === 'board') el.querySelectorAll('.step').forEach((x, k) => { const q = since(S.steps[k].at ?? k), p = pop(q / .35); x.style.visibility = q > 0 ? 'visible' : 'hidden'; x.style.transform = `scale(${p}) rotate(${(1 - clamp(q / .35)) * (k % 2 ? 8 : -8)}deg)`; });
}
function after(S, L, i, lt, since, el, f) {
  const c = capWords(S, L, since), cap = $('#cap');
  if (F === 'notebook') {
    document.querySelector('#turb').setAttribute('seed', 1 + Math.floor(f / 5) % 4); el.style.transform = ''; el.style.opacity = 1;   // redraw wobble 6x a second
    cap.innerHTML = c.w.map((q, k) => `<i class="${k === c.cur && c.pr < 1 ? 'now' : k > c.cur ? 'off' : ''}">${q.x}</i>`).join(' ');
    if (S.type === 'answer') { const ok = okI(); el.querySelectorAll('.opt').forEach((o, k) => { // circle the right one, strike the others
      o.style.background = 'none'; o.style.color = ''; o.style.transform = ''; o.style.opacity = 1; o.querySelector('b').style.color = ''; let m = o.querySelector('.mark');
      if (!m) { o.insertAdjacentHTML('beforeend', `<svg class="mark" viewBox="0 0 100 40" preserveAspectRatio="none"><path fill="none" stroke="${k === ok ? C.green : C.coral}" stroke-width="${k === ok ? 8 : 6}" vector-effect="non-scaling-stroke" stroke-linecap="round" d="${k === ok ? 'M20 5 C60 -4 99 4 97 21 C95 39 40 41 14 35 C-4 30 -1 8 30 3' : 'M4 26 L84 14'}"/></svg>`); m = o.querySelector('.mark'); }
      const p = clamp((since(0) - (k === ok ? .1 : .7 + k * .12)) / (k === ok ? .6 : .25)); m.style.clipPath = `inset(-20px ${(1 - p) * 104 - 4}% -20px -20px)`; }); }
    return;
  }
  if (F === 'quiz') return quiz(S, L, i, lt, since, el, c);
  // cinema: three words at a time, title slams, steps punch in
  const a = Math.floor(c.cur / 3) * 3, grp = c.w.slice(a, a + 3), inG = (c.pr - c.w[a].s) * (L.lines[c.li].end - L.lines[c.li].start);
  cap.innerHTML = grp.map((q, k) => `<i class="${a + k === c.cur ? 'now' : ''}">${q.x}</i>`).join(' '); cap.style.transform = `scale(${lerp(1.25, 1, ease(inG / .14))})`; cap.style.opacity = c.pr > 1.6 ? 0 : 1;
  el.style.transform = ''; el.style.opacity = 1;
  const h = el.querySelector('h1,h2'); if (h) { h.querySelectorAll('span').forEach(s => s.style.transform = ''); const p = ease((lt - .05) / .28); h.style.transform = `scale(${lerp(2.4, 1, p)})`; h.style.opacity = p; h.style.filter = p < 1 ? `blur(${(1 - p) * 18}px)` : ''; }
  if (S.type === 'board') { const last = S.steps.findLastIndex((x, k) => since(x.at ?? k) >= 0); el.querySelectorAll('.step').forEach((x, k) => { const p = ease(since(S.steps[k].at ?? k) / .25); x.style.visibility = p > 0 ? 'visible' : 'hidden'; x.style.opacity = p * (k === last ? 1 : .5); x.style.transform = `scale(${lerp(1.7, k === last ? 1.05 : .92, p)})`; }); }
  $('#world').style.clipPath = i && lt < .3 ? `circle(${lerp(4, 115, ease(lt / .3))}% at 50% 50%)` : 'none';
}
// ---------- chat ----------
let IT = [];
function setupChat() {
  const P = R.chat || { name: 'JEE Doubts', sub: 'online' }, face = `<svg viewBox="0 0 100 100"><path d="M8 100 C10 74 30 68 50 68 C70 68 90 74 92 100Z" fill="${C.coral}"/><path d="M22 74 C14 30 28 12 50 12 C72 12 86 30 78 74Z" fill="#2a1a16"/><ellipse cx="50" cy="46" rx="21" ry="25" fill="#d59463"/><path d="M29 42 C32 22 62 18 71 42 C60 38 52 34 46 28 C42 36 36 40 29 42Z" fill="#2a1a16"/><circle cx="42" cy="47" r="3"/><circle cx="58" cy="47" r="3"/><path d="M41 58 Q50 66 59 58" stroke="#5c1a14" stroke-width="3" fill="none"/></svg>`;
  $('#world').insertAdjacentHTML('beforeend', `<div id="chat"><div id="col"></div><div id="top">${face}<div>${P.name}<small id="st">${P.sub}</small></div></div><div id="inp"><div>Message</div></div></div>`);
  IT = []; const add = (at, side, cls, html, x = {}) => IT.push({ at, side, cls, html, ...x }), nq = !R.question.options.length, ops = R.question.options.map(o => o.replace('<br>', ' ')), L4 = nq ? ['Answer'] : ['A', 'B', 'C', 'D'];
  R.scenes.forEach((S, i) => { const L = T.scenes[i], at = k => L.start + L.lines[Math.min(k, L.lines.length - 1)].start - .05;
    if (S.type === 'intro' && S.title) add(L.start - 1, '', 'day', rich(S.title));
    if (S.type === 'question') add(L.start, 'R', 'card', rich(R.question.text));
    if (S.type === 'answer') add(L.start, 'L', 'card poll', (nq ? [R.question.answer] : ops).map((o, k) => `<div class="o"><u></u><b>${L4[k]}</b><span>${rich(o)}</span></div>`).join(''), { poll: 1, scene: i });
    if (S.visual && FRAMED.includes(S.type)) add(at(S.mediaAt || 0) + .01, 'L', 'media', `<canvas width="800" height="${Math.round((S.crop[1] - S.crop[0]) * .7407)}"></canvas>`, { media: S, scene: i });
    S.lines.forEach((l, k) => { const st = (S.steps || []).find((x, j) => (x.at ?? j) === k), w = `<span class="w" data-s="${i}" data-l="${k}"></span>`;
      add(at(k), l.by === 'student' ? 'R' : 'L', '', st ? `<div class="step">${st.tex ? tex('\\displaystyle ' + st.tex) : rich(st.text)}</div><small>${w}</small>` : w, { words: [i, k] });
      if (S.type === 'question' && k === (S.optionsAt ?? S.lines.length - 1)) add(at(k) + .1, 'L', 'card poll', (nq ? ['?'] : ops).map((o, j) => `<div class="o"><b>${L4[j]}</b><span>${rich(o)}</span></div>`).join(''));
      if (S.type === 'answer' && S.tip && k === (S.tipAt ?? 1)) add(at(k) + .1, 'L', 'sticker', rich(S.tip)); }); });
  IT.forEach((m, k) => m.k = k); IT.sort((a, b) => a.at - b.at || a.k - b.k);
  $('#col').innerHTML = IT.map(m => `<div class="m ${m.side} ${m.cls}">${m.html}</div>`).join('');
  return Promise.all(['600 20px Baloo', '800 20px Baloo', '700 20px Kalam'].map(f => document.fonts.load(f))).then(() => { let y = 0; const bad = [];
    [...$('#col').children].forEach((e, k) => { const m = IT[k]; m.el = e; if (m.words) setWords(m, 2); m.h = e.offsetHeight + (IT[k + 1] && IT[k + 1].side !== m.side ? 34 : 18); m.y = y; y += m.h; e.style.top = m.y + 'px'; if (e.scrollWidth > e.clientWidth + 2) bad.push(`chat message ${k + 1} too wide`); }); return bad; });
}
function setWords(m, pr) { const [i, k] = m.words, w = R.scenes[i].lines[k].cap.split(' '), tot = w.reduce((a, x) => a + x.length + 1, 0); let a = 0; m.el.querySelector('.w').innerHTML = w.map(x => { const s = a / tot; a += x.length + 1; return `<i class="${pr >= s ? '' : 'off'}">${x}</i>`; }).join(' '); }
function seekChat(t, f) {
  g.clearRect(0, 0, 1080, 1920); g.save(); g.globalAlpha = .7; C.draw(g, t); g.restore();
  let sc = 0; IT.forEach(m => sc += m.h * ease((t - m.at) / .28)); const off = 1590 - sc; $('#col').style.transform = `translateY(${off}px)`;
  let who = null;
  IT.forEach(m => { const p = pop((t - m.at) / .3), vis = t >= m.at && m.y + m.h + off > 250; m.el.style.visibility = vis ? 'visible' : 'hidden'; if (!vis) return; m.el.style.transform = `scale(${p})`;
    if (m.words) { const [i, k] = m.words, l = T.scenes[i].lines[k], s = T.scenes[i].start + l.start, pr = (t - s) / (l.end - l.start); setWords(m, pr); if (pr >= 0 && pr <= 1) who = R.scenes[i].lines[k].by; }
    if (m.poll) m.el.querySelectorAll('.o').forEach((o, k) => { const ok = k === okI(), q = ease((t - m.at - .25) / .7); o.firstChild.style.width = q * (ok ? 100 : [22, 0, 14, 9][k] || 12) + '%'; o.style.outline = ok ? `6px solid ${C.green}` : ''; o.style.opacity = ok ? 1 : 1 - .45 * q; if (ok) { o.firstChild.style.background = C.green; o.firstChild.style.opacity = .55; } });
    if (m.media) { const S = m.media, L = T.scenes[m.scene], lt = Math.min(t - L.start, L.dur), c = m.el.querySelector('canvas'), x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = C.bg; x.fillRect(0, 0, 800, 2000); x.scale(.7407, .7407); x.translate(0, -S.crop[0]); VISUALS[S.visual.name](x, { t: lt, dur: L.dur, since: k => lt - (L.lines[k] ? L.lines[k].start : Infinity), lines: L.lines }, S.visual); } });
  $('#st').textContent = who === 'student' ? 'online' : who === null ? 'typing...' : 'speaking...'; $('#bar').style.width = f / (T.frames - 1) * 1080 + 'px';
}
