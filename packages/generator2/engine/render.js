// Usage: node render.js <reel dir> <out dir> [--stills]
const { launch, page: newPage } = require('./browser'), os = require('os'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const [dir, out] = process.argv.slice(2, 4).map(p => path.resolve(p)), stills = process.argv.includes('--stills'), N = Number(process.env.GEN2_TABS) || Math.min(8, Math.max(2, os.cpus().length));
(async () => {
  const reel = JSON.parse(fs.readFileSync(dir + '/reel.json')), tl = JSON.parse(fs.readFileSync(out + '/timeline.json'));
  const fdir = out + (stills ? '/stills' : '/frames'); fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir, { recursive: true });
  reel.scenes.forEach((s, i) => { if (!s.clip) return; const c = `${out}/clip${i}`; fs.mkdirSync(c, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-stream_loop', '-1', '-i', path.join(dir, s.clip), '-t', String(tl.scenes[i].dur), '-vf', `fps=${tl.fps},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`, '-q:v', '3', c + '/%05d.jpg']);
    s.clipFrames = 'file://' + c; s.clipCount = fs.readdirSync(c).length; });
  // stills: early / middle / end of every scene, for checking the design quickly
  const list = stills ? tl.scenes.flatMap(s => [.3, .65, .97].map(k => Math.floor((s.start + s.dur * k) * tl.fps))) : [...Array(tl.frames).keys()];
  const browsers = await Promise.all([...Array(N)].map(() => launch())); let next = 0;
  await Promise.all(browsers.map(async (b, w) => {
    const page = await newPage(b); page.on('pageerror', e => { console.error('page error:', e.message); process.exit(1); });
    await page.goto('file://' + path.join(__dirname, 'stage.html'));
    if (fs.existsSync(dir + '/visuals.js')) await page.addScriptTag({ path: dir + '/visuals.js' });
    const bad = await page.evaluate(([r, t]) => setup(r, t), [reel, tl]);
    if (bad.length) { console.error('LAYOUT PROBLEMS:\n- ' + bad.join('\n- ')); process.exit(1); }
    while (next < list.length) { const k = next++, f = list[k]; await page.evaluate(f => seek(f), f); await page.screenshot({ type: 'jpeg', quality: 93, path: `${fdir}/${String(k).padStart(5, '0')}.jpg` }); if (k % 45 === 0) console.log(`PROGRESS ${(k / list.length).toFixed(3)}`); }
    await b.close();
  }));
  if (stills) { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', fdir + '/%05d.jpg', '-vf', `scale=432:-1,tile=6x${Math.ceil(list.length / 6)}`, '-frames:v', '1', out + '/stills.jpg']); return console.log(out + '/stills.jpg'); }
  const mp4 = `${out}/${path.basename(dir)}.mp4`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(tl.fps), '-i', fdir + '/%05d.jpg', '-i', out + '/audio.wav', '-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-pix_fmt', 'yuv420p', '-af', 'loudnorm=I=-14:TP=-1.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', mp4]);
  fs.rmSync(fdir, { recursive: true }); console.log(mp4);
})().catch(e => { console.error(e); process.exit(1); });
