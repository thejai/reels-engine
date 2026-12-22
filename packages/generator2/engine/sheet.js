// Pattern sheet: hook, question and solution frame of every pattern side by side, numbered for choosing.
const { launch, page } = require('./browser'), fs = require('fs'), path = require('path');
const [cfgPath, reelPath, out, ...dirs] = process.argv.slice(2), cfg = JSON.parse(fs.readFileSync(cfgPath)), base = JSON.parse(fs.readFileSync(reelPath));
(async () => {
  const b = await launch(), bad = [];
  const shots = await Promise.all(dirs.map(d => (async () => {
    const reel = JSON.parse(fs.readFileSync(d + '/reel.json')), tl = JSON.parse(fs.readFileSync(d + '/timeline.json'));
    const p = await page(b); p.on('pageerror', e => bad.push(reel.format + ': ' + e.message));
    await p.goto('file://' + path.join(__dirname, 'stage.html')); if (fs.existsSync(d + '/visuals.js')) await p.addScriptTag({ path: d + '/visuals.js' });
    (await p.evaluate(([r, t]) => setup(r, t), [reel, tl])).forEach(x => bad.push(reel.format + ': ' + x));
    if (reel.format !== 'chat') for (let i = 0; i < reel.scenes.length; i++) { const seen = new Set(); // run the whole animation once: crashes, covered text
      for (const k of [.12, .3, .5, .7, .9, .99]) { const r = await p.evaluate(([i, t]) => { try { return audit(i, t); } catch (e) { return [`scene ${i + 1}: visuals.js crashed: ${e.message}`]; } }, [i, tl.scenes[i].dur * k]);
        r.forEach(x => { x = `${reel.format}: ${x}`; const id = x.replace(/ at [\d.]+ s/, ''); if (!seen.has(id)) { seen.add(id); bad.push(x); } }); } }
    if (bad.length) return [];
    const im = []; for (const type of ['hook', 'question', 'board']) { const k = reel.scenes.findLastIndex(s => s.type === type), s = tl.scenes[k]; await p.evaluate(f => seek(f), Math.floor((s.start + s.dur * .9) * tl.fps)); im.push((await p.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')); }
    return im; })().catch(e => { bad.push(`${path.basename(d)}: visuals.js crashed: ${e.message.split('\n')[0].replace('page.evaluate: ', '')}`); return []; })));
  if (bad.length) { await b.close(); console.error('LAYOUT PROBLEMS:\n- ' + bad.join('\n- ')); process.exit(1); }
  const pg = await page(b, { width: 2000, height: 1000 }), rec = base.recommend;
  await pg.setContent(`<style>body{margin:0;background:#f4f1ea;font-family:Inter,sans-serif;color:#1b1b1f;padding:44px;width:2000px;box-sizing:border-box}h1{font-size:46px;margin:0}p{margin:6px 0 30px;font-size:27px;color:#55535c}.g{display:grid;grid-template-columns:repeat(5,1fr);gap:26px}.c{background:#fff;border-radius:26px;padding:20px;border:5px solid transparent}.c.r{border-color:#e4572e}.n{display:flex;align-items:center;gap:14px;font-size:33px;font-weight:800}.n b{background:#1b1b1f;color:#fff;border-radius:50%;width:54px;height:54px;display:grid;place-items:center;flex:none}.d{font-size:21px;color:#55535c;margin:8px 0 14px;min-height:54px}.t{color:#e4572e;font-weight:700}img{width:100%;border-radius:14px;display:block;margin-top:12px}</style>
  <h1>${cfg.name}: choose a pattern</h1><p>${base.analysis.topic}. Recommended: ${cfg.patterns.find(p => p.id === rec.pattern).name}, ${rec.why}</p><div class="g">${cfg.patterns.map((p, i) => `<div class="c ${p.id === rec.pattern ? 'r' : ''}"><div class="n"><b>${i + 1}</b>${p.name}</div><div class="d">${p.look}${p.id === rec.pattern ? '<br><span class="t">Recommended</span>' : ''}</div>${shots[i].map(s => `<img src="data:image/jpeg;base64,${s}">`).join('')}</div>`).join('')}</div>`);
  // one strip per pattern, for the dashboard
  const sp = await page(b, { width: 1110, height: 640 });
  for (let i = 0; i < dirs.length; i++) { await sp.setContent(`<style>body{margin:0;display:flex;gap:15px;background:#0b0b12}img{width:360px;height:640px}</style>${shots[i].map(s => `<img src="data:image/jpeg;base64,${s}">`).join('')}`); await sp.screenshot({ path: path.join(path.dirname(out), `preview-${cfg.patterns[i].id}.jpg`), type: 'jpeg', quality: 82 }); }
  await pg.screenshot({ path: out, type: 'jpeg', quality: 88, fullPage: true }); await b.close(); console.log(out);
})().catch(e => { console.error(e); process.exit(1); });
