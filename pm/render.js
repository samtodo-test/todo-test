// Post maker: builds one "Make a post" video on a real computer with the app's own drawing code.
// Usage: node render.js <server url> <post id> <ticket>
// It downloads the clips (one-time links), converts them to plain H.264, opens the app in Chrome (no network),
// runs the app's own builder picture by picture, checks the MP4 and sends it back to the server. Prints OK or ERROR.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [SRV, PID, TICK] = process.argv.slice(2);
const W = '/tmp/pm_' + PID; fs.mkdirSync(W + '/app', { recursive: true });
const T0 = Date.now();
function log(m) { console.log('[' + ((Date.now() - T0) / 1000).toFixed(1) + 's] ' + m); }
async function api(action, payload, tries) {
  for (let k = 0; k < (tries || 4); k++) {
    try {
      const r = await fetch(SRV, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, payload: Object.assign({ pid: PID, tick: TICK }, payload || {}) }), redirect: 'follow' });
      const j = JSON.parse(await r.text());
      if (j.ok === false || j.error) throw new Error(String(j.error || j.err || 'server error'));
      return j.data !== undefined ? j.data : j;
    } catch (e) { if (k === (tries || 4) - 1) throw e; await new Promise(r => setTimeout(r, 3000 * (k + 1))); }
  }
}
async function step(pc, msg) { if (process.env.PM_TEST) { log(pc + '% ' + msg); return; } try { await api('pmtStep', { pc, msg }, 1); } catch (e) {} log(pc + '% ' + msg); }
async function getFile(tok, out) {
  const f = fs.openSync(out, 'w'); let start = 0, total = null;
  while (total === null || start < total) {
    let j = null;
    for (let k = 0; k < 4; k++) { try { const r = await fetch(SRV + '?ev=' + tok + '&s=' + start, { redirect: 'follow' }); j = JSON.parse(await r.text()); break; } catch (e) { if (k === 3) throw e; await new Promise(r => setTimeout(r, 3000 * (k + 1))); } }
    if (j.error) throw new Error('download: ' + j.error);
    const b = Buffer.from(j.data, 'base64'); if (!b.length) throw new Error('download: empty part');
    fs.writeSync(f, b); start += b.length; total = +j.total;
  }
  fs.closeSync(f); return start;
}
function sh(cmd) { return cp.execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).toString(); }
function probe(file) { try { return JSON.parse(sh('ffprobe -v error -print_format json -show_streams -show_format "' + file + '"')); } catch (e) { return null; } }
(async () => {
  try {
    const LT = process.env.PM_TEST ? JSON.parse(fs.readFileSync(process.env.PM_TEST, 'utf8')) : null; /* local test: job + clip paths from a file, app from a folder, nothing sent */
    const job = LT ? LT : await api('pmtJob', {});
    if (job.done) { console.log('OK already done'); return; }
    await step(3, 'Getting the clips');
    /* the app's repository comes from the server's job (this installation), never from a name in this file */
    const repo = String(job.repo || process.env.PM_APP_REPO || '');
    if (!LT && !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('app repository not set for this installation (job.repo or PM_APP_REPO)');
    for (const f of ['index.html', 'app.js', 'es.js', 'wn.js']) { if (LT && LT.appDir) { fs.copyFileSync(LT.appDir + '/' + f, W + '/app/' + f); continue; }
      const r = await fetch('https://raw.githubusercontent.com/' + repo + '/main/' + f + '?t=' + Date.now());
      if (!r.ok) { if (f === 'wn.js' || f === 'es.js') { fs.writeFileSync(W + '/app/' + f, ''); continue; } throw new Error('app file ' + f + ' ' + r.status); }
      fs.writeFileSync(W + '/app/' + f, Buffer.from(await r.arrayBuffer()));
    }
    const clips = [];
    for (let i = 0; i < job.files.length; i++) {
      const c = job.files[i], raw = W + '/raw' + c.n;
      if (LT) fs.copyFileSync(c.path, raw); else await getFile(c.tok, raw);
      await step(3 + Math.round(17 * (i + 1) / job.files.length), 'Getting the clips (' + (i + 1) + ' of ' + job.files.length + ')');
      const pr = probe(raw), vs = pr && (pr.streams || []).filter(s => s.codec_type === 'video')[0];
      const isPic = c.pic || !vs || (pr.format && /image2|png_pipe|jpeg_pipe|webp_pipe/.test(pr.format.format_name || '')) || (vs && +(pr.format && pr.format.duration || 0) < 0.1 && /mjpeg|png|webp/.test(vs.codec_name));
      if (isPic) { const out = W + '/c' + c.n + '.jpg'; sh('ffmpeg -v error -y -i "' + raw + '" -vf "scale=\'min(2160,iw)\':-2" -q:v 2 -frames:v 1 "' + out + '"'); clips.push({ n: c.n, pic: true, file: out, type: 'image/jpeg' }); continue; }
      // plain H.264 at 30 fps, short side at most 1080, rotation applied, sound kept – Chrome decodes it the same on every computer
      const out = W + '/c' + c.n + '.mp4';
      sh('ffmpeg -v error -y -i "' + raw + '" -map 0:v:0 -map 0:a:0? -vf "scale=\'if(gt(iw,ih),-2,min(1080,iw))\':\'if(gt(iw,ih),min(1080,ih),-2)\',fps=30,format=yuv420p" -c:v libx264 -preset veryfast -crf 17 -g 15 -c:a aac -b:a 160k -ar 48000 -movflags +faststart "' + out + '"');
      clips.push({ n: c.n, pic: false, file: out, type: 'video/mp4' });
    }
    await step(22, 'Building the video');
    const groot = sh('npm root -g').trim();
    process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
    const PW = require(path.join(groot, 'playwright'));
    const b = await PW.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
    const ctx = await b.newContext({ viewport: { width: 412, height: 846 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => {
      const u = r.request().url();
      const m = u.match(/^http:\/\/pm\.local\/c(\d+)$/);
      if (m) { const c = clips.filter(x => String(x.n) === m[1])[0]; return r.fulfill({ status: 200, contentType: c.type, body: fs.readFileSync(c.file), headers: { 'Access-Control-Allow-Origin': '*' } }); }
      return u.startsWith('file:') ? r.continue() : r.abort();
    });
    await p.goto('file://' + W + '/app/index.html'); await p.waitForTimeout(2000);
    await p.exposeFunction('pmProg', x => { step(22 + Math.round(70 * Math.max(0, Math.min(1, x))), 'Building the video').catch(() => {}); });
    const res = await p.evaluate(async ([cl, job]) => {
      try {
        if (typeof aeBuild !== 'function') return { ok: false, err: 'the app builder is missing' };
        const list = [];
        for (const c of cl) {
          const bl = await (await fetch('http://pm.local/c' + c.n)).blob();
          const f = new File([bl], 'c' + c.n + (c.pic ? '.jpg' : '.mp4'), { type: c.pic ? 'image/jpeg' : 'video/mp4' });
          const x = { id: 'pm' + c.n, file: f, name: f.name, pic: !!c.pic };
          if (typeof aeLoad === 'function') { const y = await aeLoad(x); list.push(y && typeof y === 'object' ? y : x); } else list.push(x);
        }
        const o = Object.assign({}, job.opts || {}, { alive: function () { return true; } });
        let last = -1;
        const r = await aeBuild(list, job.plan, o, function (x) { if (x - last >= 0.04) { last = x; try { window.pmProg(x); } catch (e) {} } });
        const ab = new Uint8Array(await r.blob.arrayBuffer()); let s = '';
        for (let i = 0; i < ab.length; i += 32768) s += String.fromCharCode.apply(null, ab.subarray(i, i + 32768));
        return { ok: true, b64: btoa(s), profile: r.profile || 0, sound: !!r.sound };
      } catch (e) { return { ok: false, err: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 300) }; }
    }, [clips.map(c => ({ n: c.n, pic: c.pic })), job.job]);
    await b.close();
    if (!res.ok) throw new Error('build: ' + res.err + (errs.length ? ' | ' + errs.slice(0, 2).join(' | ') : ''));
    const out = W + '/post.mp4'; fs.writeFileSync(out, Buffer.from(res.b64, 'base64'));
    // check it: 1080×1920, plays, not empty
    const pr = probe(out), vs = pr && (pr.streams || []).filter(s => s.codec_type === 'video')[0];
    if (!vs || +vs.width !== 1080 || +vs.height !== 1920 || !(+pr.format.duration > 1)) throw new Error('check: the video is not right (' + (vs ? vs.width + 'x' + vs.height : 'no picture') + ')');
    sh('ffmpeg -v error -i "' + out + '" -f null -');
    if (LT) { fs.copyFileSync(out, LT.out); console.log('OK local ' + fs.statSync(out).size); return; }
    await step(95, 'Sending it back');
    const size = fs.statSync(out).size, up = await api('pmtOut', { size }), CH = up.chunk || 8 * 1024 * 1024, buf = fs.readFileSync(out);
    for (let off = 0; off < size; off += CH) {
      const r = await api('pmtPut', { offset: off, data: buf.subarray(off, Math.min(size, off + CH)).toString('base64') });
      if (r.done) break;
    }
    log('sent ' + size + ' bytes');
    console.log('OK');
  } catch (e) {
    const m = String(e && e.message || e).slice(0, 190);
    try { await api('pmtFail', { err: m }, 2); } catch (e2) {}
    console.log('ERROR ' + m);
    process.exitCode = 1;
  }
})();
