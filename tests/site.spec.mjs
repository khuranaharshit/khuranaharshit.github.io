// End-to-end checks for the site. Runs against a local server by default,
// or against the live site with BASE_URL=https://khuranaharshit.github.io
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, ASSETS, hashOf, htmlFiles } from '../scripts/stamp-assets.mjs';

const PAGES = htmlFiles().map((f) => '/' + f);
const LIVE = !!process.env.BASE_URL;

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  laptop: { width: 1024, height: 768 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 375, height: 812 },
};

// ---------- 1. Every page loads with its styles and scripts ----------
for (const path of PAGES) {
  test(`${path}: loads, styled, no errors`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const failed = [];
    page.on('response', (r) => {
      const u = new URL(r.url());
      if (u.origin === new URL(page.url() || 'http://x').origin && r.status() >= 400) failed.push(`${r.status()} ${u.pathname}`);
    });
    const res = await page.goto(path);
    expect(res.status()).toBe(200);
    await page.waitForLoadState('load');

    // the theme script ran: a theme is set and the toggle exists
    await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/);
    await expect(page.locator('.theme-toggle')).toBeVisible();

    // the page is actually styled: background is not the browser default
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).not.toBe('rgba(0, 0, 0, 0)');
    expect(bg).not.toBe('rgb(255, 255, 255)');

    expect(errors, 'JavaScript errors').toEqual([]);
    expect(failed, 'same-site requests that failed').toEqual([]);
  });
}

// ---------- 2. Asset links carry the current content hash (cache busting) ----------
test('every page links CSS and JS with the current content hash', async ({ request }) => {
  const problems = [];
  for (const path of PAGES) {
    const html = LIVE ? await (await request.get(path)).text() : readFileSync(join(ROOT, path), 'utf8');
    for (const asset of ASSETS) {
      const name = asset.split('/').pop();
      const links = [...html.matchAll(new RegExp(`assets/${name.replace('.', '\\.')}(\\?v=([0-9a-f]+))?"`, 'g'))];
      if (asset.endsWith('.css') && path.includes('agent-memory')) continue; // posts carry their own styles
      if (!links.length) { problems.push(`${path}: no link to ${asset}`); continue; }
      for (const m of links) if (m[2] !== hashOf(asset)) problems.push(`${path}: ${asset} has v=${m[2] ?? 'none'}, expected ${hashOf(asset)}`);
    }
  }
  expect(problems, LIVE ? 'live site is behind the repo, or the repo needs `npm run stamp`' : 'run `npm run stamp`').toEqual([]);
});

test('served CSS and JS match the files in the repo', async ({ request }) => {
  for (const asset of ASSETS) {
    const body = await (await request.get(`/${asset}?v=${hashOf(asset)}`)).body();
    expect(body.equals(readFileSync(join(ROOT, asset))), `${asset} served by ${LIVE ? 'the live site' : 'the local server'} differs from the repo`).toBe(true);
  }
});

// ---------- 3. All internal links and files resolve ----------
test('internal links and the resume PDF resolve', async ({ page, request }) => {
  const seen = new Set();
  for (const path of PAGES) {
    await page.goto(path);
    const hrefs = await page.$$eval('a[href], link[rel=stylesheet], script[src]', (els) =>
      els.map((e) => e.href || e.src).filter((u) => u.startsWith(location.origin)));
    for (const h of hrefs) seen.add(h.split('#')[0]);
  }
  const broken = [];
  for (const u of seen) {
    const r = await request.get(u);
    if (r.status() !== 200) broken.push(`${r.status()} ${u}`);
  }
  expect(broken).toEqual([]);
  const pdf = await request.get('/assets/harshit-khurana-resume.pdf');
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toContain('pdf');
});

// ---------- 4. Layout at each screen size ----------
for (const [name, vp] of Object.entries(VIEWPORTS)) {
  test(`layout holds at ${name} (${vp.width}px)`, async ({ page }) => {
    await page.setViewportSize(vp);
    for (const path of PAGES) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
    }

    await page.goto('/index.html');
    const side = await page.locator('.home-side').boundingBox();
    const main = await page.locator('.home-main').boundingBox();
    if (vp.width >= 960) {
      // two columns side by side, the reading column wide enough to read comfortably
      expect(main.x, 'main column sits to the right of the name column').toBeGreaterThan(side.x + side.width);
      expect(main.width, 'reading column too narrow').toBeGreaterThanOrEqual(560);
    } else {
      // one column: the name sits above the text
      expect(main.y).toBeGreaterThan(side.y + side.height - 1);
    }
    // the theme toggle never covers the name
    const toggle = await page.locator('.theme-toggle').boundingBox();
    const h1 = await page.locator('h1').boundingBox();
    const overlaps = toggle.x < h1.x + h1.width && h1.x < toggle.x + toggle.width && toggle.y < h1.y + h1.height && h1.y < toggle.y + toggle.height;
    expect(overlaps, 'theme toggle overlaps the name').toBe(false);
  });
}

// ---------- 5. Theme follows the system, and the toggle is remembered everywhere ----------
test('theme follows the system setting', async ({ browser }) => {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const page = await ctx.newPage();
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('html'), path).toHaveAttribute('data-theme', scheme);
    }
    await ctx.close();
  }
});

test('toggle choice carries across every page and survives reload', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'light' });
  const page = await ctx.newPage();
  await page.goto('/index.html');
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator('html'), path).toHaveAttribute('data-theme', 'dark');
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg, `${path} background did not change`).not.toBe(lightBg);
  }
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await ctx.close();
});

// ---------- 6. Posts: byline and date, diagrams are real images ----------
test('posts show author and date, and diagrams render as images', async ({ browser }) => {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const page = await ctx.newPage();
    for (const path of PAGES.filter((p) => p.includes('/blog/') && !p.endsWith('/blog/index.html'))) {
      await page.goto(path);
      await expect(page.locator('.meta .author'), path).toHaveText('Harshit Khurana');
      await expect(page.locator('.meta time'), path).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
      expect(await page.locator('pre.mermaid').count(), `${path} still has raw Mermaid`).toBe(0);
      const imgs = await page.$$eval('img', (els) => els.filter((i) => getComputedStyle(i).display !== 'none')
        .map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })));
      for (const i of imgs) expect(i.ok, `${path}: ${i.src} did not load (${scheme})`).toBe(true);
      if (path.includes('part-2')) expect(imgs.map((i) => i.src), `${scheme} diagram shown`).toContain(`img/change-flow-${scheme}.svg`);
    }
    await ctx.close();
  }
});
