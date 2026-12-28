const $ = s => document.querySelector(s), g = $('#cv').getContext('2d');
let R, T, els, F;
// English version of a reel: words that belong to a pattern or a drawing are swapped where they are shown
let swap = s => s;
function useLabels(labels) {
  const L = Object.entries(labels || {}).filter(([a]) => a).sort((a, b) => b[0].length - a[0].length); if (!L.length) return;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(L.map(([a]) => (/^\w/.test(a) ? '\\b' : '') + esc(a) + (/\w$/.test(a) ? '\\b' : '')).join('|'), 'g'), to = Object.fromEntries(L);
  swap = s => String(s).replace(re, m => to[m]);
  for (const k of ['fillText', 'strokeText', 'measureText']) { const f = CanvasRenderingContext2D.prototype[k]; CanvasRenderingContext2D.prototype[k] = function (s, ...a) { return f.call(this, swap(s), ...a); }; }
}
const tex = (s, d) => katex.renderToString(s, { displayMode: !!d, throwOnError: true });
const rich = s => s.replace(/\$([^$]+)\$/g, (_, m) => tex(m)).replace(/\*([^*]+)\*/g, '<em>$1</em>');
const words = s => s.replace(/\*([^*]+)\*/g, (_, m) => m.split(' ').map(w => `*${w}*`).join(' ')).split(' ').map(w => `<span>${rich(w)}</span>`).join(' ');
// index of the right option; a numerical question has no options and shows one 'Answer' box instead
const okI = () => R.question.options.length ? 'ABCD'.indexOf(R.question.answer) : 0;
const opts = (q, show) => !q.options.length ? `<div class="opts one num"><div class="opt" data-i="0"><b>Answer</b><span>= ${show ? rich(q.answer) : '?'}</span></div></div>` : `<div class="opts${q.optionCols === 1 ? ' one' : ''}">${q.options.map((o, i) => `<div class="opt" data-i="${i}"${q.optionSize ? ` style="font-size:${q.optionSize}px;line-height:1.15"` : ''}><b>${'ABCD'[i]}</b><span>${rich(o)}</span></div>`).join('')}</div>`;

window.setup = async (reel, timeline) => {
  R = reel; T = timeline; useLabels(R.labels);
  const th = THEMES[R.theme || 'board']; if (!th) return ['unknown theme ' + R.theme];
  Object.assign(C, th); for (const k of ['bg', 'chalk', 'gold', 'coral', 'sky', 'green', 'ink', 'shirt']) document.documentElement.style.setProperty('--' + k, th[k]);
  F = R.format || 'teacher'; document.body.className = 'f-' + F; if (F === 'chat') return [...await setupChat(), ...setupEnd()]; if (F === 'notebook') D.font = 'Kalam';
  $('#scenes').innerHTML = R.scenes.map(s => {
    const h = s.title ? (['intro', 'hook'].includes(s.type) || s.type === 'cta' ? `<h1>${words(s.title)}</h1>` : `<h2>${words(s.title)}</h2>`) : '';
    let b = '';
    if (s.type === 'question') b = `<div class="q">${rich(R.question.text)}</div>${opts(R.question)}`;
    if (s.type === 'answer') b = opts(R.question, true) + (s.tip ? `<div class="tip">${rich(s.tip)}</div>` : '');
    if (s.type === 'board') b = s.steps.map(x => `<div class="step ${x.hl ? 'hl' : ''}">${x.tex ? tex('\\displaystyle ' + x.tex) : rich(x.text)}</div>`).join('');
    return `<section class="scene ${s.type}">${h}${b}</section>`;
  }).join('');
  els = [...document.querySelectorAll('.scene')]; if (NEW.includes(F)) setupNew();
  await Promise.all(['600 20px Baloo', '800 20px Baloo', '400 20px Kalam', '700 20px Kalam'].map(f => document.fonts.load(f)));
  await document.fonts.ready;
  // Shrink any board line that is too wide, and report anything that spills out of its area.
  const problems = [];
  els.forEach((e, i) => {
    e.style.display = 'block';
    e.querySelectorAll('.step').forEach(x => { x.style.maxWidth = 'none'; x.style.whiteSpace = 'nowrap'; const w = x.scrollWidth, max = Math.min(950, e.clientWidth - 25); if (w > max) { x.style.zoom = max / w; if (max / w < .62) problems.push(`scene ${i + 1}: board line too long, split it`); } });
    for (let z = .96; e.scrollHeight > 1130 && z > .72; z -= .04) e.querySelectorAll('.q,.step,.tip').forEach(x => x.style.zoom = (x.z0 ??= +x.style.zoom || 1) * z);   // long text: shrink to fit
    if (e.scrollHeight > 1130) problems.push(`scene ${i + 1} (${R.scenes[i].type}): too tall by ${e.scrollHeight - 1120}px`);
    const h = e.querySelector('h1,h2'); if (R.scenes[i].visual && h && h.offsetHeight > (R.scenes[i].type === 'intro' ? 420 : 300)) problems.push(`scene ${i + 1}: title too long, covers the animation`);
    if (R.scenes[i].visual && !VISUALS[R.scenes[i].visual.name]) problems.push(`scene ${i + 1}: unknown visual ${R.scenes[i].visual.name}`);
    e.querySelectorAll('.opt').forEach(o => { if (o.scrollWidth > o.clientWidth + 2) problems.push(`scene ${i + 1}: option text too wide`); });
    e.style.display = 'none';
  });
  return [...problems, ...setupEnd()];
};

// Closing call to action: a full-screen card in the colours of the pattern, over the last spoken line
const ICON = { say: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>', save: '<path d="M6 3h12v18l-6-5-6 5z"/>', share: '<path d="M21 3 3 10l7 3 3 7z"/><path d="M10 13 21 3"/>', link: '<path d="M10 14a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l1-1"/>' };
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${ICON[k]}</svg>`;
function setupEnd() {
  const c = R.cta || {}, more = c.more || [], bio = more.findIndex(l => l.show === 'bio'); $('#end').classList.toggle('many', !!more.length);
  $('#end').innerHTML = `<h1>${rich(c.headline || '')}</h1><div id="fb"></div>${c.keyword && c.offer ? `<div class="ask">${svg('say')}<div>Comment <b>${c.keyword}</b><small>${rich(c.offer)}</small></div></div>` : ''}${bio < 0 ? '' : `<div class="ask" data-line="${bio + 1}">${svg('link')}<div>${swap('Link in <b>bio</b>')}<small>${rich(more[bio].offer || '')}</small></div></div>`}<div class="two"><div>${svg('save')}${swap('Save karo')}</div><div>${svg('share')}${swap('Dost ko bhejo')}</div></div>`;
  $('#end').style.display = 'flex'; const bad = [...$('#end').querySelectorAll('h1,.ask')].some(x => x.scrollWidth > x.clientWidth + 2) || $('#end').lastChild.getBoundingClientRect().bottom > 1560; $('#end').style.display = 'none';
  return bad ? ['cta: headline or offer is too long'] : [];
}
function end(t) {
  const i = R.scenes.length - 1, k = R.scenes[i].lines.findIndex(l => l.end), L = T.scenes[i], q = k < 0 ? -1 : t - L.start - L.lines[k].start + .1, e = $('#end'), at = n => L.lines[k + n] ? L.lines[k + n].start - L.lines[k].start : 0; e.style.display = q > 0 ? 'flex' : 'none'; if (q <= 0) return;
  e.style.clipPath = `circle(${ease(q / .4) * 125}% at 50% 45%)`; const tap = 1.3, on = q > tap, b = $('#fb'), m = 1 - ease((q - .7) / .45);
  const bioAt = +(e.querySelector('[data-line]')?.dataset.line || 0), said = Math.max(0, L.lines.slice(k).findLastIndex(l => t - L.start >= l.start - .05));
  [...e.children].forEach((x, n) => { const p = pop((q - (x.dataset.line ? at(bioAt) : .12 + n * .16)) / .35); x.style.transform = `scale(${x === b ? p * (1 - .1 * Math.max(0, 1 - Math.abs(q - tap) / .12)) : x.classList.contains('ask') && q > 1.7 && (!bioAt || said === +(x.dataset.line || 0)) ? 1 + .025 * Math.sin((q - 1.7) * 7) : p})`; });
  b.className = on ? 'on' : ''; b.innerHTML = `<small>${(R.cta || {}).handle || ''}</small>${on ? 'Following ✓' : 'Follow +'}` + (q > .7 && q < tap + .4 ? `<svg viewBox="0 0 24 24" style="transform:translate(${m * 160}px,${m * 160}px)"><path d="M9 2v11l-3-2-2 2 6 9h8l2-9-7-2V2z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>` : '');
}
window.seek = async f => { end(f / T.fps);
  if (F === 'chat') return seekChat(f / T.fps, f);
  const t = f / T.fps; let i = T.scenes.findLastIndex(s => t >= s.start - 1e-6); i = Math.max(0, i);
  const S = R.scenes[i], L = T.scenes[i], lt = t - L.start, el = els[i], since = k => lt - (L.lines[k] ? L.lines[k].start : Infinity);
  els.forEach((e, k) => e.style.display = k === i ? 'block' : 'none');
  const inn = ease(lt / .35); el.style.transform = `translateX(${(1 - inn) * (i ? 90 : 0)}px)`; el.style.opacity = i ? inn : 1;
  // background: ruled board + optional AI/stock clip
  g.clearRect(0, 0, 1080, 1920); const clip = $('#clip');
  if (S.clipFrames) { clip.style.display = $('#shade').style.display = 'block'; clip.src = `${S.clipFrames}/${String(Math.min(S.clipCount, Math.floor(lt * T.fps) + 1)).padStart(5, '0')}.jpg`; await clip.decode(); }
  else { clip.style.display = $('#shade').style.display = 'none'; g.save(); if (F === 'cinema') camera(S, L, i, lt); if (F === 'movie') movie(S, L, i, lt, since); else C.draw(g, t); g.restore(); }
  if (S.visual && F !== 'movie') { g.save(); if (NEW.includes(F)) frameNew(S, L, i, lt); if (F === 'notebook') polaroid(S, lt); if (F === 'quiz') tv(S, lt); if (F === 'cinema') camera(S, L, i, lt); g.globalAlpha = i && F === 'teacher' ? inn : 1; VISUALS[S.visual.name](g, { t: lt, dur: L.dur, since, lines: L.lines }, S.visual); g.restore(); }
  el.querySelectorAll('h1>span,h2>span').forEach((w, k) => { const p = pop((lt + (i ? 0 : .25) - k * .07) / .3); w.style.transform = `scale(${p})`; });
  if (S.type === 'question') { const a = S.optionsAt ?? S.lines.length - 1; el.querySelectorAll('.opt').forEach((o, k) => { const p = ease((since(a) - k * .12) / .3); o.style.opacity = p; o.style.transform = `translateY(${(1 - p) * 40}px)`; }); }
  if (S.type === 'answer') {
    const p = pop((since(S.revealAt || 0) - .1) / .4), ok = okI();
    el.querySelectorAll('.opt').forEach((o, k) => { const good = k === ok; o.style.opacity = good ? 1 : 1 - .65 * clamp(p); o.style.background = good && p > 0 ? C.green : ''; o.style.color = good && p > 0 ? C.ink : ''; o.querySelector('b').style.color = good && p > 0 ? C.ink : ''; o.style.transform = good ? `scale(${1 + .06 * p})` : ''; });
    const tip = el.querySelector('.tip'); if (tip) { const q = pop((S.lines.length > 1 ? since(S.tipAt ?? 1) : since(0) - .9) / .4); tip.style.opacity = clamp(q); tip.style.transform = `scale(${q})`; }
  }
  // handwriting: reveal left to right with a pen on the edge
  const pen = $('#pen'); pen.style.display = 'none';
  if (S.type === 'board' && !['cinema', 'quiz'].includes(F)) el.querySelectorAll('.step').forEach((x, k) => {
    const st = S.steps[k], p = clamp((since(st.at ?? k) - (st.delay || 0)) / (st.write || 1.1));
    x.style.clipPath = p >= 1 ? 'none' : `inset(-20px ${(1 - p) * 100}% -20px 0)`; x.style.visibility = p > 0 ? 'visible' : 'hidden';
    if (p > 0 && p < 1) { const r = x.getBoundingClientRect(); pen.style.display = 'block'; pen.style.left = r.left + r.width * p + 'px'; pen.style.top = r.top + r.height * (.45 + .25 * Math.sin(p * 40)) - 80 + 'px'; }
  });
  if (NEW.includes(F)) return afterNew(S, L, i, lt, since, el, f);
  if (F !== 'teacher') return after(S, L, i, lt, since, el, f);
  // teacher: mouth follows the voice loudness, eyes blink, head bobs
  const m = clamp(T.mouth[f] / .2), mood = S.mood || 'happy', up = mood === 'wow' ? -14 : mood === 'think' ? -6 : 0;
  $('#head').setAttribute('transform', `translate(0 ${Math.sin(t * 2.3) * 4 - m * 5}) rotate(${Math.sin(t * 1.3) * 2.2 + (mood === 'think' ? 5 : 0)} 200 380)`);
  $('#brows').setAttribute('transform', `translate(0 ${up - m * 6})`);
  $('#eyes').setAttribute('transform', t % 3.1 > 2.98 ? 'translate(0 203) scale(1 .1)' : '');
  $('#mouth').setAttribute('d', `M168 298 Q200 ${308 - m * 6} 232 298 Q200 ${316 + m * 42} 168 298Z`);
  // captions: words light up as they are spoken
  let li = S.lines.findLastIndex((_, k) => since(k) >= -.05); li = Math.max(0, li);
  const w = S.lines[li].cap.split(' '), tot = w.reduce((a, x) => a + x.length + 1, 0), pr = since(li) / (L.lines[li].end - L.lines[li].start); let acc = 0;
  $('#bubble').innerHTML = w.map(x => { const a = acc / tot; acc += x.length + 1; const b = acc / tot; return `<i class="${pr >= b ? 'on' : pr >= a ? 'now' : ''}">${x}</i>`; }).join(' ');
  $('#bubble').style.transform = `scale(${.94 + .06 * ease(since(li) / .2)})`;
  $('#bar').style.width = f / (T.frames - 1) * 1080 + 'px';
};

// Does the animation of scene i cover any text at second lt? (used while checking a new concept)
window.audit = (i, lt) => {
  const S = R.scenes[i], L = T.scenes[i], bad = []; if (!S.visual) return bad;
  g.clearRect(0, 0, 1080, 1920); g.save(); VISUALS[S.visual.name](g, { t: lt, dur: L.dur, since: k => lt - (L.lines[k] ? L.lines[k].start : Infinity), lines: L.lines }, S.visual); g.restore();   // a crash is found here, before the voice is paid for
  if (F !== 'teacher' && FRAMED.includes(S.type)) return bad;
  els.forEach((e, k) => { e.style.display = k === i ? 'block' : 'none'; e.style.transform = ''; });
  const px = g.getImageData(0, 0, 1080, 1920).data, ink = (x0, y0, x1, y1) => { let n = 0, m = 0; for (let y = Math.max(0, y0 | 0); y < Math.min(1920, y1); y += 5) for (let x = Math.max(0, x0 | 0); x < Math.min(1080, x1); x += 5) { m++; if (px[(y * 1080 + x) * 4 + 3] > 90) n++; } return m ? n / m : 0; };
  const at = `scene ${i + 1} (${S.type}) at ${lt.toFixed(1)} s: `;
  const from = k => lt >= L.lines[Math.min(k, L.lines.length - 1)].start + .4, steps = [...els[i].querySelectorAll('.step')];
  els[i].querySelectorAll('h1,h2,.q,.opt,.step,.tip').forEach(x => { if ((x.matches('.opt') && S.type === 'question' && !from(S.optionsAt ?? S.lines.length - 1)) || (x.matches('.tip') && !from(S.tipAt ?? 1)) || (x.matches('.step') && !from(S.steps[steps.indexOf(x)].at ?? steps.indexOf(x)))) return;   // not on screen yet
    x.style.visibility = 'visible'; const r = document.createRange(); r.selectNodeContents(x); const b = (x.matches('.opt') ? x : r).getBoundingClientRect(); if (ink(b.left, b.top, b.right, b.bottom) > (x.tagName[0] === 'H' ? .04 : .008)) bad.push(at + `the drawing covers the ${x.tagName[0] === 'H' ? 'title' : { q: 'question', opt: 'options', step: 'equation "' + (x.querySelector('annotation')?.textContent || x.textContent).slice(0, 40) + '"', tip: 'tip' }[x.classList[0]]}`); });
  if (ink(0, 1400, 1080, 1920) > .02) bad.push(at + 'the drawing goes below y 1400, into the captions');
  if (['hook', 'concept', 'cta'].includes(S.type) && ink(0, 430, 1080, 1400) < .004) bad.push(at + 'almost nothing is drawn');
  return bad;
};

// Opening scene made by generator.py: how often this type of question was asked. opt {n, plus, unit, years:[[year, times]], from}
VISUALS.asked = (g, s, o) => {
  const p = ease((s.t - .15) / 1.1), hit = pop((s.t - 1.1) / .35), v = Math.max(1, Math.round(o.n * p)), beat = 1 + .03 * Math.sin(s.t * 5);
  if (s.t > 1.1) for (const k of [0, .25]) { const q = clamp((s.t - 1.1 - k) / .8); if (q > 0 && q < 1) { g.save(); g.globalAlpha = 1 - q; D.arc(g, [540, 720], 190 + 190 * q, 0, 7, C.coral, 14); g.restore(); } }
  D.text(g, v + (o.plus && p >= 1 ? '+' : ''), [540, 725], 370, C.gold, 'center', ease(s.t / .3) * (hit ? beat : 1));
  D.text(g, o.unit, [540, 950], 104, C.chalk, 'center', hit);
  const Y = o.years, per = Y.length > 8 ? 6 : 4, w = per === 6 ? 146 : 212, h = 84;
  Y.forEach(([y, n], i) => { const row = Math.floor(i / per), inRow = Math.min(per, Y.length - row * per), x = 540 + (i % per - (inRow - 1) / 2) * (w + 14), k = pop((s.t - 1.3 - i * .09) / .3); if (k <= 0) return;
    g.save(); g.translate(x, 1076 + row * 100); g.scale(k, k); g.fillStyle = i === Y.length - 1 ? C.coral : C.sky; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 26); g.fill();
    D.text(g, n > 1 ? `${y} ×${n}` : `${y}`, [0, 4], per === 6 ? (n > 1 ? 36 : 48) : 52, C.ink); g.restore(); });
  if (s.t > 1.5) D.text(g, o.from, [540, 1272], 46, C.chalk, 'center', pop((s.t - 1.5) / .3));
};

// First scene of a daily series, made by generator.py: a big day number and what the series cracks. opt {n, line with *highlight*}
VISUALS.day = (g, s, o) => {
  const hit = pop((s.t - .1) / .35), beat = 1 + .025 * Math.sin(s.t * 5);
  for (const k of [.1, .35]) { const q = clamp((s.t - k) / .8); if (q > 0 && q < 1) { g.save(); g.globalAlpha = 1 - q; D.arc(g, [540, 770], 180 + 200 * q, 0, 7, C.coral, 14); g.restore(); } }
  D.text(g, 'DAY', [540, 560], 100, C.chalk, 'center', pop(s.t / .3));
  D.text(g, String(o.n), [540, 790], o.n > 99 ? 280 : 330, C.gold, 'center', hit * beat);
  const rows = [[]]; let on = false, len = 0;
  for (const w of o.line.toUpperCase().split(' ')) { if (len + w.length > 19 && len) { rows.push([]); len = 0; } on = w.startsWith('*') || on; rows[rows.length - 1].push([w.replace(/\*/g, ''), on]); if (w.endsWith('*')) on = false; len += w.length + 1; }
  const top = 1130 - (rows.length - 1) * 47;
  rows.forEach((r, i) => { const k = pop((s.t - .55 - i * .14) / .3); if (k <= 0) return;
    // real word widths: every pattern has its own font
    g.save(); g.font = `${D.font === 'Kalam' ? 700 : 800} 74px ${D.font || 'Baloo'}`; const gap = g.measureText(' ').width * 1.25, W = r.map(x => g.measureText(x[0]).width); g.restore();
    let x = 540 - (W.reduce((a, b) => a + b, 0) + gap * (r.length - 1)) / 2;
    r.forEach(([w, gold], j) => { D.text(g, w, [x + W[j] / 2, top + i * 94], 74, gold ? C.coral : C.chalk, 'center', k); x += W[j] + gap; }); });
};

// Countdown after the last line of a scene with "timer": takes the place of the captions, in every pattern
const plainSeek = window.seek;
window.seek = async f => {
  await plainSeek(f); const t = f / T.fps, i = Math.max(0, T.scenes.findLastIndex(s => t >= s.start - 1e-6)), n = (R.scenes[i] || {}).timer, c = $('#count');
  const L = T.scenes[i], q = n ? t - L.start - L.lines.at(-1).end - .16 : -1, on = q >= 0;
  c.style.display = on ? 'block' : 'none'; for (const x of document.querySelectorAll('#cap,#bubble')) x.style.visibility = on ? 'hidden' : '';
  if (!on) return; const left = Math.max(1, Math.ceil(n - q)), end = left <= 2 ? C.coral : C.gold;
  c.innerHTML = `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="86" fill="#101418" stroke="#ffffff33" stroke-width="14"/><circle cx="100" cy="100" r="86" fill="none" stroke="${end}" stroke-width="14" stroke-linecap="round" pathLength="1" stroke-dasharray="${clamp(1 - q / n)} 1" transform="rotate(-90 100 100)"/><text x="100" y="104" fill="${left <= 2 ? end : '#fff'}" text-anchor="middle" dominant-baseline="middle">${left}</text></svg>`;
  c.style.transform = `translate(-50%,-50%) scale(${1 + .1 * Math.max(0, 1 - (q % 1) / .2)})`;
};
