const { chromium } = require('C:/Users/Administrator/.codex/skills/huashu-design/node_modules/playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const mode = process.argv[2];
assert(['baseline', 'meadow'].includes(mode));
const out = process.env.BENCHMARK_OUTPUT || path.join(__dirname, '../evidence/meadow-fire');
const moving = process.argv.includes('--move');
const trial = moving ? mode + '-moving' : process.argv.includes('--repeat') ? mode + '-repeat' : mode;

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: false,
    args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure()?.errorText));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    await page.goto((process.env.GAME_ORIGIN || 'http://127.0.0.1:8850') +
      '/index.html?kaykit=1&debug=1&crowd=100' + (mode === 'meadow' ? '&meadow=1' : ''));
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled',{enabled:true});
    await page.bringToFront();
    await page.waitForFunction(() => window.__sample?.snapshot().crowdInstances === 100, null, {timeout:60000});
    const measurement = page.evaluate(async () => {
      const sample = window.__sample;
      let frames = 0, minVisible = 100, active = true, maxDistance = 0;
      const v = __P.pos.clone();
      function countVisible() {
        if (!active) return;
        if (__G.time >= 3 && __getRunState().phase === 'combat') {
          maxDistance=Math.max(maxDistance,Math.hypot(__P.pos.x,__P.pos.z));
          let visible = 0;
          for (const e of __enemies) {
            if (!e.alive) continue;
            v.copy(e.pos); v.y += 0.8; v.project(__camera);
            if (Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && Math.abs(v.z) <= 1) visible++;
          }
          minVisible = Math.min(minVisible, visible); frames++;
        }
        requestAnimationFrame(countVisible);
      }
      const measurement = sample.measure(100, 30, 'auto');
      requestAnimationFrame(countVisible);
      const r = await measurement;
      active = false;
      return {...r, minVisible, maxDistance, visibilityFrames: frames, shots: __P.stats.shots, gameSeconds: __G.time,
        meadow: sample.snapshot().meadow || null};
    });
    if (moving) {
      await page.waitForTimeout(3200);
      const keys=['KeyD','KeyS','KeyA','KeyW'];
      // Short loops keep all 100 chasing skeletons inside the same camera framing.
      for(let i=0;i<76;i++) {
        const key=keys[i%keys.length];
        await page.keyboard.down(key); await page.waitForTimeout(335); await page.keyboard.up(key);
      }
    }
    const result=await measurement;
    if (moving) assert(result.maxDistance>2, 'Player must travel while measuring movement');
    if (trial === mode) await page.screenshot({path:path.join(out, mode + '-100.png')});
    await fs.writeFile(path.join(out, trial + '.json'), JSON.stringify({result, errors}, null, 2));
    console.log(JSON.stringify({fps:result.fps,p95:result.frameMsP95,minVisible:result.minVisible,
      loaded:result.snapshot.loadedEnemyModels,shots:result.shots,renderer:result.environment.renderer,meadow:result.meadow,errors}));
    assert.equal(errors.length,0);
    assert.equal(result.actualCountMin,100); assert.equal(result.drawnInstancesMin,100);
    assert.equal(result.minVisible,100); assert(result.visibilityFrames >= result.frames * 0.95);
    assert(result.shots > 0 && result.gameSeconds > 31);
    if (mode === 'meadow') assert(result.meadow?.hits > 0 && result.meadow?.forestBatches >= 4);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
