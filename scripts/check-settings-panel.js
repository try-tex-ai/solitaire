// Browser check for the Settings and Statistics panels.
// It needs Playwright with Chromium (not a dependency of the game):
//   NODE_PATH=/tmp/browser/node_modules node scripts/check-settings-panel.js [url] [screenshot-dir]
// Without a URL it starts scripts/serve.js on a free port and stops it again.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THEMES } from '../js/themes/registry.js';
import { CELEBRATIONS } from '../src/celebration/registry.js';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright'));
} catch {
  console.error('Playwright is not installed. Set NODE_PATH or PLAYWRIGHT_MODULE, then run again.');
  process.exit(2);
}

const SIZES = [
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1280x600', width: 1280, height: 600 },
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '360x740', width: 360, height: 740, mobile: true },
  { name: '320x568', width: 320, height: 568, mobile: true },
  { name: '740x360', width: 740, height: 360, mobile: true },
];

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freePort();
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL('./serve.js', import.meta.url)), String(port)],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  await new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('Play at')) resolve();
    });
    child.once('exit', (code) => reject(new Error(`serve.js stopped with code ${code}`)));
  });
  return { child, url: `http://localhost:${port}/solitaire/` };
}

function measurePanel(panelId) {
  const dialog = document.getElementById(panelId);
  const body = dialog.querySelector('.panel-body');
  const close = dialog.querySelector('.panel-close');
  const rect = dialog.getBoundingClientRect();
  const closeRect = close.getBoundingClientRect();
  const minTarget = window.matchMedia('(pointer: coarse)').matches ? 44 : 32;
  const smallTargets = [];
  for (const element of dialog.querySelectorAll('.draw-option, .theme-choice, .choice, .panel button')) {
    if (element.getClientRects().length === 0) continue;
    const height = element.getBoundingClientRect().height;
    if (height + 0.5 < minTarget) {
      smallTargets.push(`${element.className || element.textContent.trim()}:${Math.round(height)}`);
    }
  }
  return {
    dialog: { width: rect.width, height: rect.height, top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom },
    panelOver: dialog.scrollHeight - dialog.clientHeight,
    bodyOver: body.scrollHeight - body.clientHeight,
    close: {
      width: closeRect.width,
      height: closeRect.height,
      inView: closeRect.top >= -0.5 && closeRect.bottom <= innerHeight + 0.5
        && closeRect.left >= -0.5 && closeRect.right <= innerWidth + 0.5,
      name: close.getAttribute('aria-label'),
    },
    minTarget,
    smallTargets,
    pageOverWidth: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    themeTiles: dialog.querySelectorAll('.theme-choice').length,
    celebrations: dialog.querySelectorAll('.choice').length,
    previewButtons: [...dialog.querySelectorAll('button')].filter((button) => button.textContent === 'Preview').length,
  };
}

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.log(`FAIL ${message}`);
};

const [urlArg, shotDir] = process.argv.slice(2);
let server = null;
let url = urlArg;
if (!url) {
  server = await startServer();
  url = server.url;
}
if (shotDir) mkdirSync(shotDir, { recursive: true });

const browser = await chromium.launch();
try {
  for (const theme of THEMES) {
    for (const size of SIZES) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        isMobile: Boolean(size.mobile),
        hasTouch: Boolean(size.mobile),
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await page.addInitScript((id) => {
        localStorage.setItem('solitaire.settings', JSON.stringify({
          drawCount: 1, celebration: 'surprise', theme: id,
        }));
      }, theme.id);
      await page.goto(url, { waitUntil: 'networkidle' });
      if (theme.id !== 'classic') {
        await page.waitForFunction(
          (id) => document.documentElement.dataset.theme === id,
          theme.id,
          { timeout: 10000 },
        ).catch(() => {});
      }
      await page.waitForTimeout(150);

      await page.getByRole('button', { name: 'Settings' }).click();
      await page.locator('#settings-panel[open]').waitFor();
      const settings = await page.evaluate(measurePanel, 'settings-panel');
      if (shotDir && (size.name === '1440x900' || (theme.id === 'classic' && ['390x844', '360x740', '320x568', '740x360', '1280x600'].includes(size.name)))) {
        await page.screenshot({ path: `${shotDir}/${theme.id}-settings-${size.name}.png` });
      }
      const label = `${theme.id} ${size.name}`;
      if (settings.panelOver > 1 || settings.bodyOver > 1) {
        fail(`${label}: Settings scrolls (panel ${settings.panelOver}px, body ${settings.bodyOver}px)`);
      }
      if (!settings.close.inView || settings.close.name !== 'Close') {
        fail(`${label}: Settings X is not reachable (${settings.close.name})`);
      }
      if (settings.close.width + 0.5 < settings.minTarget || settings.close.height + 0.5 < settings.minTarget) {
        fail(`${label}: Settings X is ${settings.close.width}x${settings.close.height}, needs ${settings.minTarget}px`);
      }
      if (settings.smallTargets.length > 0) {
        fail(`${label}: small Settings targets ${settings.smallTargets.join(', ')}`);
      }
      if (settings.pageOverWidth > 0) {
        fail(`${label}: Settings makes the page scroll sideways (${settings.pageOverWidth}px)`);
      }
      if (
        settings.dialog.left < -0.5 || settings.dialog.top < -0.5
        || settings.dialog.right > size.width + 0.5 || settings.dialog.bottom > size.height + 0.5
      ) {
        fail(`${label}: Settings dialog is outside the viewport`);
      }
      if (
        settings.themeTiles !== THEMES.length
        || settings.celebrations !== CELEBRATIONS.length + 1
        || settings.previewButtons !== 1
      ) {
        fail(`${label}: Settings choices are incomplete (themes ${settings.themeTiles}, celebrations ${settings.celebrations})`);
      }

      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('settings-panel').open);
      await page.getByRole('button', { name: 'Stats' }).click();
      await page.locator('#stats-panel[open]').waitFor();
      const stats = await page.evaluate(measurePanel, 'stats-panel');
      if (stats.panelOver > 1 || stats.bodyOver > 1) {
        fail(`${label}: Statistics scrolls (panel ${stats.panelOver}px, body ${stats.bodyOver}px)`);
      }
      if (!stats.close.inView || stats.close.name !== 'Close' || stats.smallTargets.length > 0) {
        fail(`${label}: Statistics X or targets are not sound`);
      }
      console.log(
        `ok   ${label.padEnd(19)} settings ${Math.round(settings.dialog.width)}x${Math.round(settings.dialog.height)}`
        + ` over=${settings.panelOver}/${settings.bodyOver}`
        + ` X=${Math.round(settings.close.width)}x${Math.round(settings.close.height)}`
        + ` | stats ${Math.round(stats.dialog.width)}x${Math.round(stats.dialog.height)}`
        + ` over=${stats.panelOver}/${stats.bodyOver}`,
      );
      await context.close();
    }
  }

  // When the content truly cannot fit, the body scrolls while the header X stays in view.
  const shortContext = await browser.newContext({
    viewport: { width: 390, height: 300 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const shortPage = await shortContext.newPage();
  await shortPage.goto(url, { waitUntil: 'networkidle' });
  await shortPage.getByRole('button', { name: 'Settings' }).click();
  await shortPage.locator('#settings-panel[open]').waitFor();
  const short = await shortPage.evaluate(() => {
    const dialog = document.getElementById('settings-panel');
    const body = dialog.querySelector('.panel-body');
    const close = dialog.querySelector('.panel-close').getBoundingClientRect();
    const preview = [...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Preview');
    const before = preview.getBoundingClientRect();
    body.scrollTop = body.scrollHeight;
    const after = preview.getBoundingClientRect();
    return {
      scrolls: body.scrollHeight > body.clientHeight,
      closeInView: close.top >= 0 && close.bottom <= innerHeight,
      reachable: after.bottom <= innerHeight + 0.5 && after.top < before.top,
    };
  });
  if (!short.scrolls || !short.closeInView || !short.reachable) {
    fail(`390x300: the body should scroll with the X in view and every control reachable (${JSON.stringify(short)})`);
  } else {
    console.log('ok   390x300             body scrolls, X stays in view, Preview reachable');
  }
  await shortContext.close();
} finally {
  await browser.close();
  server?.child.kill();
}

if (problems.length > 0) {
  console.log(`FAILURES: ${problems.length}`);
  process.exit(1);
}
console.log(`ALL OK: ${THEMES.length} themes x ${SIZES.length} sizes`);
