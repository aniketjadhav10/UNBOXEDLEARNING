// Uses the bundled browser runtime, without adding dependencies to the app.
import { createRequire } from 'node:module';
import { build } from 'vite';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

const runtime = process.env.BROWSER_RUNTIME;
if (!runtime) throw new Error('Set BROWSER_RUNTIME to the bundled node_modules directory.');
const requireRuntime = createRequire(path.join(runtime, 'package.json'));
const { chromium } = requireRuntime('playwright');
const output = path.join(os.tmpdir(), 'unboxed-daily-ui');
await mkdir(output, { recursive: true });
const bundle = await build({
  configFile: false, logLevel: 'error',
  esbuild: { jsx: 'automatic' },
  build: { write: false, minify: false, lib: { entry: 'tests/fixtures/daily-card.tsx', name: 'DailyFixture', formats: ['iife'] } },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
});
const script = (Array.isArray(bundle) ? bundle[0] : bundle).output.find((item) => item.type === 'chunk').code;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const response = await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle' });
  assert.equal(response.status(), 200);
  const styles = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => links.map((link) => link.href));
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.setContent('<html><head>' + styles.map((href) => '<link rel="stylesheet" href="' + href + '">').join('') + '</head><body><div id="root"></div></body></html>');
    await page.addScriptTag({ content: 'window.process = window.process || { env: { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key" } };' });
    await page.addScriptTag({ content: script });
    const card = page.locator('article').first();
    await card.getByRole('button', { name: 'Start', exact: true }).click();
    await card.getByRole('button', { name: 'Stage', exact: true }).click();
    await page.getByRole('button', { name: 'Practicing', exact: true }).click();
    await card.getByRole('button', { name: 'Practiced', exact: true }).click();
    await card.getByRole('button', { name: 'Done', exact: true }).click();
    assert.match(await card.innerText(), /3\/5/);
    await card.getByRole('button', { name: /Activities and guidance/ }).click();
    assert.equal(await card.getByText('Activity: Hide and seek').isVisible(), true);
    assert.equal(await card.getByText('Parent notes').isVisible(), true);
    assert.equal(await card.getByText('Needed fewer prompts during sorting.').isVisible(), true);
    await card.getByRole('button', { name: 'Plan again', exact: true }).click();
    await card.getByRole('button', { name: 'Skip', exact: true }).click();
    await card.locator('input[type=date]').fill('2026-09-07');
    assert.equal(await card.locator('input[type=date]').inputValue(), '2026-09-07');
    await card.getByRole('button', { name: 'Task actions', exact: true }).click();
    assert.equal(await card.getByRole('menuitem', { name: 'Edit' }).isVisible(), true);
    await card.getByRole('button', { name: 'Close task actions' }).click();
    assert.equal(await page.locator('article').nth(1).getByRole('button', { name: 'Practiced', exact: true }).count(), 0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, 'Horizontal overflow at ' + width);
    await page.screenshot({ path: path.join(output, 'daily-' + width + '.png'), fullPage: true });
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const duration = await page.locator('article').first().evaluate((el) => getComputedStyle(el).transitionDuration);
  assert.ok(duration.split(',').every((value) => parseFloat(value) < 0.01), 'Reduced motion');
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, 'result.json'), JSON.stringify({ widths: [320, 390, 768, 1440], errors, reducedMotion: duration }, null, 2));
  console.log('UI checks passed:', output);
} finally {
  await browser.close();
}
