// Linux app smoke test: launches the packed app (dist/linux-unpacked, through its launcher) with Playwright's
// Electron driver and checks it works as a desktop app: the game opens at the right version and knows it's the
// Linux app (no service worker, no Install button) → a game starts with no errors → the music unscrambles and
// plays → links to websites don't open inside the app → settings survive closing and reopening.
// Run after `npm run dist`:  xvfb-run -a node tests/smoke.cjs     Screenshots go to test-output/.
const { _electron: electron } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP = path.resolve(__dirname, '..');
const EXE = process.env.KG_EXE || path.join(APP, 'dist/linux-unpacked/grand-compendium');
const OUT = path.join(APP, 'test-output');
const VERSION = JSON.parse(fs.readFileSync(path.join(APP, '..', 'version.json'), 'utf8')).version;
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'gtc-profile-'));
fs.mkdirSync(OUT, { recursive: true });

let passed = 0, failed = 0;
async function step(name, fn, ms = 90000) {
  let timer;
  const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`timed out after ${ms / 1000} s`)), ms); });
  try { await Promise.race([fn(), limit]); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n     ' + (e && e.stack || e)); }
  finally { clearTimeout(timer); }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
// KG_TEST_EXTERNAL: the app logs outside links instead of opening a browser (no stray xdg-open on the test machine).
const launch = () => electron.launch({ executablePath: EXE, args: [`--user-data-dir=${PROFILE}`, '--autoplay-policy=no-user-gesture-required'], env: { ...process.env, KG_TEST_EXTERNAL: '1' }, timeout: 60000 });

(async () => {
  let app = await launch();
  let win = await app.firstWindow();
  const errors = [];
  // Google Fonts can't load on an offline test machine: that's expected, not a game error.
  const watch = w => { w.on('pageerror', e => errors.push(e.message)); w.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); }); };
  watch(win);

  await step(`game opens at v${VERSION} as the Linux app`, async () => {
    await win.waitForLoadState('domcontentloaded');
    await win.waitForFunction(() => typeof App !== 'undefined' && typeof Menu !== 'undefined' && typeof Music !== 'undefined', null, { timeout: 30000 });
    assert(win.url() === 'app://game/index.html', 'url ' + win.url());
    const st = await win.evaluate(() => ({ v: GAME_VERSION, app: window.KG_APP, kd: window.kgDesktop, inst: KralnuInstall.can() }));
    assert(st.v === VERSION && st.app === 'linux' && st.kd.version === VERSION && st.kd.platform === 'linux' && st.inst === false, JSON.stringify(st));
    assert(await app.evaluate(({ app }) => app.getVersion()) === VERSION, 'app version');
    await win.waitForTimeout(2500);
    await win.screenshot({ path: path.join(OUT, '01-menu.png') });
  });

  await step('no service worker in the app', async () => {
    const regs = await win.evaluate(async () => ('serviceWorker' in navigator) ? (await navigator.serviceWorker.getRegistrations().catch(() => [])).length : 0);
    assert(regs === 0, 'registrations: ' + regs);
  });

  await step('the parlour music unscrambles and plays', async () => {
    await win.mouse.click(30, 30);
    await win.waitForFunction(() => /Now playing/.test(Music.nowText()), null, { timeout: 20000 });
    await win.waitForTimeout(3000);
    const [t, failedMusic] = await win.evaluate(() => [Music.nowText(), Music.failed()]);
    assert(!failedMusic, 'music fell back to the music box');
    console.log('     ' + t);
  });

  for (const id of ['chess', 'crokinole', 'klondike']) {
    await step(`${id} starts with no errors`, async () => {
      const before = errors.length;
      await win.evaluate(g => { setTimeout(() => App.launch(g, {}), 0); }, id);
      await win.waitForTimeout(2500);
      const kids = await win.evaluate(() => { const r = document.getElementById('game-root'); return r ? r.querySelectorAll('*').length : 0; });
      assert(kids > 5, id + ' drew nothing');
      await win.screenshot({ path: path.join(OUT, `02-${id}.png`) });
      assert(errors.length === before, errors.slice(before).join('\n'));
      await win.evaluate(() => { try { Menu.close(); App.goHome(); } catch (e) {} });
      await win.waitForTimeout(500);
    });
  }

  await step('website links open outside the app (Get latest version)', async () => {
    const url = win.url();
    await win.evaluate(() => KralnuUpdate.now());
    await win.waitForTimeout(1500);
    assert(win.url() === url, 'navigated inside the app to ' + win.url());
    assert((await app.windows()).length === 1, 'opened an extra window');
  });

  await step('settings survive closing and reopening the app', async () => {
    await win.evaluate(() => { Settings.music = 35; saveSettings(); });
    await app.close();
    await new Promise(r => setTimeout(r, 2000)); // let the first copy let go of its single-instance lock
    app = await launch(); win = await app.firstWindow({ timeout: 30000 }); watch(win);
    await win.waitForFunction(() => typeof Settings !== 'undefined', null, { timeout: 30000 });
    assert(await win.evaluate(() => Settings.music) === 35, 'music volume not kept');
  });

  await step('no errors overall', async () => assert(errors.length === 0, errors.join('\n')));
  await Promise.race([app.close().catch(() => {}), new Promise(r => setTimeout(r, 10000))]);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
