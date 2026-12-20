// Shared e2e helpers: a throwaway server (fresh DB, AI_FAKE), browser, axe, keyboard-only actions.
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Starts server/index.js on a random port with an empty data dir. AI_FAKE=1 unless ai === false (then AI answers 503). */
export async function startServer({ ai = true } = {}) {
  const port = 20000 + Math.floor(Math.random() * 20000), origin = `http://localhost:${port}`;
  const proc = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT, stdio: 'ignore',
    env: { ...process.env, PORT: String(port), DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-e2e-')), ANTHROPIC_API_KEY: '', AI_FAKE: ai ? '1' : '', NODE_ENV: '', SMS_DEMO: '1', SMS_PROVIDER: '' },
  });
  for (let i = 0; i < 150; i++) { try { await fetch(origin + '/api/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const api = async (p, body, tok, method = body ? 'POST' : 'GET') => (await fetch(origin + '/api' + p, {
    method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: body ? JSON.stringify(body) : undefined,
  })).json();
  return { origin, api, stop: () => proc.kill() };
}

/** CHROME=<chrome.exe> to pick a browser; otherwise Playwright's Chromium, or the installed Edge when that is missing. */
export const launch = () => {
  const o = { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] };
  return process.env.CHROME ? chromium.launch({ ...o, executablePath: process.env.CHROME })
    : chromium.launch(o).catch(() => chromium.launch({ ...o, channel: 'msedge' }));
};

/** A page with its own context; collects console errors and page errors into page.errors. */
export async function newPage(browser, { width = 390, height = 844, token, storage = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'tr-TR', permissions: ['microphone'], reducedMotion: 'reduce' });
  await ctx.addInitScript(([t, s]) => { if (!sessionStorage.getItem('e2e')) { sessionStorage.setItem('e2e', '1'); if (t) localStorage.setItem('tok', t); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, [token || '', storage]);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errors.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 500 && !r.url().includes('/api/')) page.errors.push('http ' + r.status() + ' ' + r.url()); });
  return page;
}

/** axe-core with WCAG 2.x A/AA + best practices; fails on any violation. */
export async function axe(page, where) {
  // At any scroll position some control sits under the sticky/fixed bars, which axe target-size reports. Check the
  // page at the top with the bottom menu in flow; scroll-padding keeps focused controls clear of the bars in real use.
  const y = await page.evaluate(() => { const y = scrollY; scrollTo(0, 0); document.documentElement.classList.add('axe-flat'); return y; });
  await page.addStyleTag({ content: 'html.axe-flat .nav { position: static !important; }' });
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  await page.evaluate(y => { document.documentElement.classList.remove('axe-flat'); scrollTo(0, y); }, y);
  const v = r.violations.map(x => `${x.id}: ${x.help} → ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
  assert.deepEqual(v, [], `axe @ ${where}`);
}

/** No horizontal scroll (tables scroll inside their own region). */
export async function noHScroll(page, where) {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.ok(w[0] <= w[1], `horizontal scroll @ ${where}: ${w[0]} > ${w[1]}`);
}

/** Waits for the route's h1 and checks focus moved to it. */
export async function atPage(page, title) {
  const h1 = page.locator('h1');
  await h1.filter({ hasText: title }).waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.activeElement?.tagName === 'H1', null, { timeout: 5000 })
    .catch(() => { throw new Error(`focus not on h1 after route change to "${title}" (on ${page.url()})`); });
}

/** Keyboard only: Tab (forward) until the target has focus, checking a visible focus indicator. */
export async function tabTo(page, loc, max = 120) {
  const el = await loc.elementHandle({ timeout: 15000 });
  for (let i = 0; i < max; i++) {
    if (await el.evaluate(e => e === document.activeElement || e.contains(document.activeElement))) {
      const visible = await page.evaluate(() => {
        const a = document.activeElement, s = getComputedStyle(a);
        return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
      });
      assert.ok(visible, 'focus indicator not visible on ' + (await loc.evaluate(e => e.outerHTML.slice(0, 120))));
      const clear = await page.evaluate(() => { // focus not obscured by the sticky top bar or fixed bottom menu
        const a = document.activeElement, r = a.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 16));
        return !e || a.contains(e) || e.contains(a) || !e.closest('.nav, .appbar');
      });
      assert.ok(clear, 'focused control is hidden under the top bar / bottom menu: ' + (await loc.evaluate(e => e.outerHTML.slice(0, 120))));
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error('not reachable with Tab: ' + (await loc.evaluate(e => e.outerHTML.slice(0, 160))));
}
/** Tab to a control and activate it (Enter for buttons/links, Space for checkboxes/switches/radios). */
export async function press(page, loc, key = 'Enter') { await tabTo(page, loc); await page.keyboard.press(key); }
/** Tab to a field and type (replaces the content). */
export async function type(page, loc, text) {
  await tabTo(page, loc);
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await page.keyboard.type(text);
}

export const noErrors = (page, where) => assert.deepEqual(page.errors, [], 'console/page errors @ ' + where);
export { assert };
