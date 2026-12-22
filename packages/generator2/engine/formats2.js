// The five newer patterns: movie (Cinematic AI), story, mistake (Galti Pakdo), formula (Formula Lab), exam (Exam Hall).
const NEW = ['movie', 'story', 'mistake', 'formula', 'exam'];
const buf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let MV, FG, PIC;
function setupNew() {
  const w = $('#world');
  if (F === 'movie') {
    MV = { low: buf(180, 320), art: buf(1080, 1920), side: buf(1080, 1920), glow: buf(135, 240), grain: buf(270, 480) };
    const x = MV.grain.getContext('2d'), d = x.createImageData(270, 480); let r = 7; for (let i = 0; i < d.data.length; i += 4) { r = (r * 16807) % 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = r % 255; d.data[i + 3] = 13; } x.putImageData(d, 0, 0);
    $('#cv').insertAdjacentHTML('afterend', '<canvas id="fg" width="1080" height="1920"></canvas><div id="vig"></div>'); w.insertAdjacentHTML('beforeend', '<div id="grain"></div><div class="lb" style="top:0"></div><div class="lb" style="bottom:0"></div>');
    $('#grain').style.backgroundImage = `url(${MV.grain.toDataURL()})`; FG = $('#fg').getContext('2d');
  }
  if (F === 'story') w.insertAdjacentHTML('beforeend', `<svg id="owl" viewBox="0 0 300 330"><g id="owlb"><path d="M50 150 C40 40 90 34 150 34 C210 34 260 40 250 150 L250 230 C250 300 200 322 150 322 C100 322 50 300 50 230Z" fill="#8a5a34" stroke="#1b1b1f" stroke-width="9"/><path d="M58 82 L40 14 L112 44Z M242 82 L260 14 L188 44Z" fill="#8a5a34" stroke="#1b1b1f" stroke-width="9" stroke-linejoin="round"/><path d="M92 214 C92 176 208 176 208 214 L204 262 C196 306 104 306 96 262Z" fill="#f3d9a4"/><path d="M116 226 q12 14 24 0 M160 226 q12 14 24 0 M138 254 q12 14 24 0" fill="none" stroke="#c99a55" stroke-width="7" stroke-linecap="round"/><path id="wing" d="M250 160 C292 176 292 244 246 262Z" fill="#6d4526" stroke="#1b1b1f" stroke-width="9"/><path d="M50 160 C8 176 8 244 54 262Z" fill="#6d4526" stroke="#1b1b1f" stroke-width="9"/><circle cx="106" cy="118" r="43" fill="#fff" stroke="#1b1b1f" stroke-width="9"/><circle cx="194" cy="118" r="43" fill="#fff" stroke="#1b1b1f" stroke-width="9"/><g id="owle"><circle cx="110" cy="120" r="19" fill="#1b1b1f"/><circle cx="190" cy="120" r="19" fill="#1b1b1f"/><circle cx="117" cy="112" r="6" fill="#fff"/><circle cx="197" cy="112" r="6" fill="#fff"/></g><path d="M132 146 L168 146 L150 166Z" fill="#ff9d2e" stroke="#1b1b1f" stroke-width="7" stroke-linejoin="round"/><path id="beak" fill="#d9760a" stroke="#1b1b1f" stroke-width="7" stroke-linejoin="round"/></g></svg>`);
  if (F === 'mistake') { w.insertAdjacentHTML('beforeend', swap('<div id="file"><b>CASE FILE</b><span>GALTI PAKDO</span></div>')); els.forEach((e, i) => { const k = R.scenes[i].wrongAt; if (k == null) return; e.classList.add('wrong'); e.insertAdjacentHTML('beforeend', swap('<div class="stamp">GALAT!</div>')); const s = e.querySelectorAll('.step')[k]; s.classList.add('bad'); s.insertAdjacentHTML('beforeend', '<svg class="x" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="M3 5L97 35" /><path d="M97 5L3 35"/></svg>'); }); }
  if (F === 'exam') w.insertAdjacentHTML('beforeend', `<div id="top2"><b>MOCK TEST</b><span id="pal">${R.scenes.map((_, i) => `<i>${i + 1}</i>`).join('')}</span><span id="clk"></span></div>`);
}
const capHTML = c => c.w.map((q, k) => `<i class="${k === c.cur && c.pr < 1 ? 'now' : k > c.cur ? 'off' : ''}">${q.x}</i>`).join(' ');

// ---------- Cinematic AI: the drawing becomes a thick, lit object that a camera flies around ----------
const SHOTS = [[-15, 5, -160, 13, -3, 60], [14, -4, 40, -12, 5, -90], [-4, 13, -260, 5, 1, 70], [12, 6, 80, -14, 0, -40]];   // start and end: turn, tilt, distance
function movie(S, L, i, lt, since) {
  const t = L.start + lt, p = lt / L.dur, big = FRAMED.includes(S.type), a = SHOTS[i % SHOTS.length], k = p * p * (3 - 2 * p), cam = [0, 1, 2].map(n => lerp(a[n], a[n + 3], k));
  // far away: the theme, out of focus
  const lo = MV.low.getContext('2d'), z = 1.18 + .1 * p; lo.setTransform(1 / 6, 0, 0, 1 / 6, 0, 0); lo.fillStyle = C.bg; lo.fillRect(0, 0, 1080, 1920); lo.translate(540 - cam[0] * 9, 960 + cam[1] * 8); lo.scale(z, z); lo.translate(-540, -960); C.draw(lo, t);
  g.imageSmoothingQuality = 'high'; g.drawImage(MV.low, 0, 0, 1080, 1920);
  g.save(); g.globalCompositeOperation = 'lighter'; const sun = g.createRadialGradient(540 - cam[0] * 22, 800, 40, 540, 900, 900); sun.addColorStop(0, C.sky + '66'); sun.addColorStop(.45, C.sky + '1c'); sun.addColorStop(1, C.sky + '00'); g.fillStyle = sun; g.fillRect(0, 0, 1080, 1920);
  for (let n = 0; n < 5; n++) { const x = 540 + (n - 2) * 230 - cam[0] * 16, w = 60 + 34 * n % 90, q = g.createLinearGradient(0, 0, 0, 1500); q.addColorStop(0, '#ffffff1c'); q.addColorStop(1, '#ffffff00'); g.fillStyle = q; g.beginPath(); g.moveTo(x - 30, -20); g.lineTo(x + 30, -20); g.lineTo(x + 170 + w + 40 * Math.sin(t * .4 + n), 1500); g.lineTo(x + 40 + 40 * Math.sin(t * .4 + n), 1500); g.fill(); }
  const dust = (from, to) => each(46, (n, u, v) => { const d = .35 + 1.9 * ((n * .37) % 1); if (d < from || d >= to) return; const x = ((u * 1500 + t * 16 * d - cam[0] * 14 * d) % 1500 + 1500) % 1500 - 210, y = ((v * 2100 - t * 26 * d) % 2100 + 2100) % 2100 - 90, r = d > 1.7 ? 24 * d : 3.4 * d, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, C.gold + (d > 1.7 ? '2e' : 'cc')); q.addColorStop(1, C.gold + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); });
  dust(0, 1.2);
  FG.setTransform(1, 0, 0, 1, 0, 0); FG.clearRect(0, 0, 1080, 1920);
  if (S.visual) {
    const ax = MV.art.getContext('2d'); ax.clearRect(0, 0, 1080, 1920); ax.save(); VISUALS[S.visual.name](ax, { t: lt, dur: L.dur, since, lines: L.lines }, S.visual); ax.restore();
    if (!big) FG.drawImage(MV.art, 0, 0);
    else {
      const sx = MV.side.getContext('2d'), gx = MV.glow.getContext('2d'); sx.globalCompositeOperation = 'source-over'; sx.clearRect(0, 0, 1080, 1920); sx.drawImage(MV.art, 0, 0); sx.globalCompositeOperation = 'source-atop'; sx.fillStyle = C.bg; sx.globalAlpha = .72; sx.fillRect(0, 0, 1080, 1920); sx.globalAlpha = 1;
      FG.save(); FG.globalAlpha = .5; FG.drawImage(MV.side, 34 - cam[0], 46, 1080, 1920); FG.restore();                               // shadow on the wall behind
      for (let n = 9; n > 0; n--) FG.drawImage(MV.side, -cam[0] * .13 * n, cam[1] * .13 * n + n * .5);                                 // thickness
      FG.drawImage(MV.art, 0, 0); gx.clearRect(0, 0, 135, 240); gx.drawImage(MV.art, 0, 0, 135, 240); FG.save(); FG.globalCompositeOperation = 'lighter'; FG.globalAlpha = .34; FG.imageSmoothingQuality = 'high'; FG.drawImage(MV.glow, 0, 0, 1080, 1920); FG.restore();
      const s = -500 + ((lt * 420) % 2600); FG.save(); FG.globalCompositeOperation = 'source-atop'; const q = FG.createLinearGradient(s, 0, s + 340, 160); q.addColorStop(0, '#fff0'); q.addColorStop(.5, '#ffffff38'); q.addColorStop(1, '#fff0'); FG.fillStyle = q; FG.fillRect(0, 0, 1080, 1920); FG.restore();   // light sweeping over it
    }
  }
  dust(1.2, 9); g.restore();
  const sh = big ? 12 * Math.exp(-lt * 6) : 0; $('#fg').style.transform = big ? `perspective(1700px) translate(${sh * Math.sin(lt * 60)}px,${sh * Math.cos(lt * 47)}px) translateZ(${cam[2]}px) rotateY(${cam[0]}deg) rotateX(${cam[1]}deg)` : 'none';
  $('#grain').style.backgroundPosition = `${(Math.floor(t * 8) * 83) % 270}px ${(Math.floor(t * 8) * 191) % 480}px`; $('#world').style.filter = i && lt < .35 ? `brightness(${lerp(2.6, 1, ease(lt / .35))})` : '';
}
// ---------- frames around the drawing ----------
function frameNew(S, L, i, lt) {
  if (!FRAMED.includes(S.type)) return;
  const k = pop((lt + .1) / .35);
  if (F === 'story') { // comic panel with a heavy frame; the picture slowly pushes in
    g.translate(540, 940); g.rotate((i % 2 ? 1 : -1) * .012); g.scale(k, k); g.fillStyle = '#1b1b1f'; g.fillRect(-452, -388, 940, 812); g.fillStyle = ['#ffe9a8', '#cdeefd', '#ffd9d2', '#dcf5d0'][i % 4]; g.fillRect(-470, -406, 940, 812); g.save(); g.beginPath(); g.rect(-470, -406, 940, 812); g.clip();
    g.fillStyle = '#ffffff70'; for (let y = -400; y < 420; y += 36) for (let x = -470 + (y / 36 % 2 ? 18 : 0); x < 480; x += 36) { const r = 11 * clamp((x + y + 500) / 1300); if (r > 1) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
    g.restore(); g.strokeStyle = '#1b1b1f'; g.lineWidth = 13; g.strokeRect(-470, -406, 940, 812); g.beginPath(); g.rect(-464, -400, 928, 800); g.clip(); const z = lerp(.86, .91, lt / L.dur); g.scale(z, z); g.translate(-540, -900); }
  if (F === 'mistake') { // evidence photo, pinned with red string
    const sw = .02 * Math.sin(lt * 1.6) * Math.exp(-lt * .4) + (i % 2 ? .014 : -.014); D.line(g, [[-20, 640], [540, 545], [1100, 660]], '#d92f3a', 7); g.translate(540, 560); g.rotate(sw); g.scale(k, k); g.shadowColor = '#000a'; g.shadowBlur = 40; g.shadowOffsetY = 18; g.fillStyle = '#f4efe2'; g.fillRect(-465, -20, 930, 830); g.shadowColor = 'transparent'; g.fillStyle = C.bg; g.fillRect(-438, 8, 876, 740);
    D.text(g, `SABOOT #${i + 1}`, [-430, 780], 40, '#7a2027', 'left'); D.dot(g, [0, -8], 24, '#d92f3a'); D.dot(g, [-7, -16], 7, '#ffb3b8'); g.beginPath(); g.rect(-438, 8, 876, 740); g.clip(); g.scale(.83, .83); g.translate(-540, -460); }
  if (F === 'formula') { // instrument screen
    const q = ease(lt / .4), H = 860 * q, y0 = 935 - H / 2; g.fillStyle = '#04141ccc'; g.fillRect(50, y0, 980, H); g.strokeStyle = C.sky; g.lineWidth = 7; for (const [x, y, dx, dy] of [[50, y0, 1, 1], [1030, y0, -1, 1], [50, y0 + H, 1, -1], [1030, y0 + H, -1, -1]]) { g.beginPath(); g.moveTo(x + dx * 80, y); g.lineTo(x, y); g.lineTo(x, y + dy * 80); g.stroke(); }
    const sy = y0 + ((lt * 260) % Math.max(1, H)), gr = g.createLinearGradient(0, sy - 90, 0, sy); gr.addColorStop(0, C.sky + '00'); gr.addColorStop(1, C.sky + '26'); g.fillStyle = gr; g.fillRect(54, Math.max(y0, sy - 90), 972, Math.min(90, sy - y0)); g.beginPath(); g.rect(54, y0, 972, H); g.clip(); g.translate(540, 935); g.scale(.94, .94); g.translate(-540, -905); }
  if (F === 'exam') { g.fillStyle = '#fff'; g.strokeStyle = '#c5cedd'; g.lineWidth = 4; g.beginPath(); g.roundRect(50, 505, 980, 850, 18); g.fill(); g.stroke(); g.fillStyle = '#e6edf8'; g.beginPath(); g.roundRect(52, 507, 976, 62, [16, 16, 0, 0]); g.fill(); D.text(g, 'Figure', [84, 540], 38, C.chalk, 'left'); g.beginPath(); g.rect(54, 570, 972, 782); g.clip(); g.translate(540, 948); g.scale(.86, .86); g.translate(-540, -900); }
}
// ---------- text and captions ----------
function afterNew(S, L, i, lt, since, el, f) {
  const c = capWords(S, L, since), cap = $('#cap'), t = f / T.fps; cap.innerHTML = capHTML(c); $('#bar').style.width = f / (T.frames - 1) * 1080 + 'px'; $('#pen').style.display = F === 'exam' && $('#pen').style.display === 'block' ? 'block' : 'none';
  const h = el.querySelector('h1,h2');
  if (F === 'movie') {
    el.style.transform = ''; el.style.opacity = 1; if (h) { h.querySelectorAll('span').forEach(s => s.style.transform = ''); const p = ease((lt - .1) / .9); h.style.opacity = p; h.style.letterSpacing = lerp(16, 0, p) + 'px'; }
    cap.style.opacity = ease(since(c.li) / .25); el.querySelectorAll('.q,.opt').forEach(x => { if (x.matches('.q')) { const p = ease((lt - .15) / .5); x.style.transform = `perspective(1400px) rotateX(${(1 - p) * 40}deg)`; x.style.opacity = p; } });
  }
  if (F === 'story') {
    const m = clamp(T.mouth[f] / .2); $('#beak').setAttribute('d', `M134 152 L166 152 L150 ${166 + m * 24}Z`); $('#owlb').setAttribute('transform', `translate(0 ${-m * 6}) rotate(${Math.sin(t * 1.7) * 2.5} 150 320)`); $('#owle').setAttribute('transform', t % 3.3 > 3.18 ? 'translate(0 108) scale(1 .1)' : `translate(${4 * Math.sin(t * .9)} 0)`); $('#wing').setAttribute('transform', `rotate(${-14 * m - (lt < 1 ? 26 * Math.sin(lt * 9) ** 2 : 0)} 250 165)`);
    el.style.opacity = 1; el.style.transform = i ? `translateX(${(1 - ease(lt / .35)) * 1080}px)` : '';
  }
  if (F === 'mistake') { el.style.opacity = 1; el.style.transform = '';
    if (S.wrongAt != null) { const q = since(S.stampAt ?? S.lines.length - 1), x = el.querySelector('.x'), s = el.querySelector('.stamp'); [...x.children].forEach((y, k) => { const p = ease((q - k * .16) / .22); y.style.clipPath = k ? `inset(-20px -20px -20px ${(1 - p) * 110 - 10}%)` : `inset(-20px ${(1 - p) * 110 - 10}% -20px -20px)`; y.style.visibility = p > 0 ? 'visible' : 'hidden'; }); const p = ease((q - .4) / .2); s.style.opacity = p; s.style.transform = `rotate(-13deg) scale(${lerp(3, 1, p)})`; el.style.transform = q > .5 && q < .8 ? `translate(${10 * Math.sin(q * 90)}px,${8 * Math.cos(q * 70)}px)` : ''; } }
  if (F === 'formula') { if (h) { const s = [...h.querySelectorAll('span')], n = lt * 14; let a = 0; s.forEach(x => { a += x.textContent.length + 1; x.style.transform = ''; x.style.opacity = a <= n + 1 ? 1 : 0; }); }   // titles typed out
    g.save(); g.strokeStyle = C.gold; g.lineWidth = 6; g.shadowColor = C.gold; g.shadowBlur = 18; g.beginPath(); for (let x = 60; x <= 1020; x += 12) { const j = Math.round(f - Math.abs(x - 540) / 40), a = 46 * Math.min(1, (T.mouth[Math.max(0, j)] || 0) / .2) * Math.cos((x - 540) / 960 * Math.PI); g.lineTo(x, 1640 + a * Math.sin(x * .09 + t * 16)); } g.stroke(); g.restore(); }   // the voice on an oscilloscope
  if (F === 'exam') { const sc = Math.floor(t); $('#clk').textContent = `${String(Math.floor(sc / 60)).padStart(2, '0')}:${String(sc % 60).padStart(2, '0')}`; [...$('#pal').children].forEach((x, k) => x.className = k < i ? 'done' : k === i ? 'cur' : ''); el.style.transform = ''; el.style.opacity = i ? ease(lt / .2) : 1;
    if (S.type === 'answer') el.querySelectorAll('.opt').forEach((o, k) => { o.style.background = k === okI() && since(0) > .1 ? '#d8f3df' : ''; o.style.color = ''; o.classList.toggle('pick', k === okI() && since(0) > .1); }); }
}
