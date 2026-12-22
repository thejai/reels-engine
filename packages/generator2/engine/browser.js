// One place that knows which Chrome to use. The worker passes GEN2_BROWSER (the Chrome that Remotion downloaded).
const { chromium } = require('playwright-core'), fs = require('fs');
const exe = [process.env.GEN2_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
exports.launch = () => chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
// Drawings may be AI-written code: the page gets no network at all.
exports.page = async (b, viewport = { width: 1080, height: 1920 }) => {
  const c = await b.newContext({ viewport, offline: true }); await c.route(/^(https?|wss?):/, r => r.abort()); return c.newPage(); };
