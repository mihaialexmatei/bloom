#!/usr/bin/env node
'use strict';

// User journeys for the local Living window preview. No model calls or API writes.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

let chromium;
try {
  ({ chromium } = require(process.env.BLOOM_PLAYWRIGHT_MODULE || 'playwright'));
} catch {
  console.error('Playwright is required. Set BLOOM_PLAYWRIGHT_MODULE to an existing playwright package directory. See design/tests/README.md.');
  process.exit(1);
}

const base = process.env.BLOOM_PREVIEW_URL || 'http://127.0.0.1:8766/room/?motion=living';
const output = path.resolve(process.env.BLOOM_E2E_OUTPUT || '.verification/living-e2e');
const browserPath = process.env.BLOOM_BROWSER_PATH;
const filter = process.env.BLOOM_E2E_FILTER ? new RegExp(process.env.BLOOM_E2E_FILTER, 'i') : null;
const results = [];
const baseline = 'view=today&time=evening&season=autumn&region=kortrijk';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function load(page, hash = baseline) {
  const url = new URL(base);
  url.searchParams.set('motion', 'living');
  url.hash = hash;
  let response = await page.goto(url.href);
  if (!response) response = await page.reload();
  assert(response?.ok(), `Preview returned HTTP ${response?.status()}`);
  await page.locator('.cozy-room').waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.documentElement.dataset.motion === 'living');
  await settle(page);
}

async function route(page, name) {
  await page.locator(`.navigation [data-route="${name}"]`).click();
  await page.locator(`[data-view="${name}"]`).waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-view]:visible').count(), 1, 'Only one destination should be visible');
  assert.equal(await page.locator(`.navigation [data-route="${name}"]`).getAttribute('aria-current'), 'page');
  await settle(page);
}

async function screenshot(page, name) {
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true, animations: 'disabled' });
}

async function noOverflow(page) {
  const geometry = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    openDialogs: [...document.querySelectorAll('dialog[open]')].map(node => {
      const rect = node.getBoundingClientRect();
      return { id: node.id, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: node.clientWidth, scrollWidth: node.scrollWidth };
    }),
    viewport: { width: innerWidth, height: innerHeight },
  }));
  assert(geometry.scrollWidth <= geometry.width + 1, `Horizontal page overflow: ${JSON.stringify(geometry)}`);
  for (const dialog of geometry.openDialogs) {
    assert(dialog.scrollWidth <= dialog.width + 1, `Horizontal dialog overflow: ${JSON.stringify(dialog)}`);
    assert(dialog.left >= -1 && dialog.right <= geometry.viewport.width + 1, `Dialog outside horizontal viewport: ${dialog.id}`);
    assert(dialog.top >= -1 && dialog.bottom <= geometry.viewport.height + 1, `Dialog outside vertical viewport: ${JSON.stringify({ dialog, viewport: geometry.viewport })}`);
  }
  return geometry;
}

async function usableNavigation(page) {
  const links = await page.locator('.navigation a').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    const middle = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return { text: node.textContent.trim(), width: box.width, height: box.height, left: box.left, right: box.right, top: box.top, bottom: box.bottom, viewport: { width: innerWidth, height: innerHeight }, reachable: node === middle || node.contains(middle) };
  }));
  assert.equal(links.length, 4);
  for (const link of links) {
    assert(link.width >= 44 && link.height >= 44, `Small navigation target: ${JSON.stringify(link)}`);
    assert(link.left >= 0 && link.right <= link.viewport.width + 1, `Navigation is clipped: ${link.text}`);
    assert(link.top >= 0 && link.bottom <= link.viewport.height + 1, `Navigation is outside the viewport: ${link.text}`);
    assert(link.reachable, `Navigation is covered: ${link.text}`);
  }
}

async function sceneStill(page) {
  await settle(page);
  const sample = () => page.locator('.ambient-rain, .ambient-water, .ambient-steam').evaluateAll(nodes => nodes.map(node => ({ transform: getComputedStyle(node).transform, opacity: getComputedStyle(node).opacity })));
  const before = await sample();
  await delay(350); // Deliberate observation window, not an arbitrary readiness delay.
  assert.deepEqual(await sample(), before, 'The ambient scene moved while paused');
}

async function openSample(page) {
  await route(page, 'ask');
  await page.locator('#example-button').click();
  await page.locator('#example-answer').waitFor({ state: 'visible' });
}

async function check(browser, name, run, options = {}) {
  if (filter && !filter.test(name)) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  const failedAssets = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (new URL(response.url()).origin === new URL(base).origin && response.status() >= 400) failedAssets.push({ url: response.url(), status: response.status() });
  });
  const started = Date.now();
  try {
    await load(page);
    const detail = await run(page, context);
    assert.deepEqual(errors, [], 'Uncaught browser errors');
    assert.deepEqual(failedAssets, [], 'Failed preview resources');
    results.push({ name, passed: true, durationMs: Date.now() - started, ...(detail ? { detail } : {}) });
    console.log(`PASS ${name}`);
  } catch (error) {
    const filename = `failure-${results.length + 1}`;
    await screenshot(page, filename).catch(() => {});
    results.push({ name, passed: false, durationMs: Date.now() - started, error: error.stack, errors, failedAssets, screenshot: `${filename}.png` });
    console.error(`FAIL ${name}: ${error.message}`);
  } finally {
    await context.close();
  }
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  // Playwright hides scrollbars by default. Keep them visible to catch the reported preview defect.
  const browser = await chromium.launch({ headless: true, ...(browserPath ? { executablePath: browserPath } : {}), ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const metadata = { startedAt: new Date().toISOString(), base, browser: browser.version(), platform: os.platform(), release: os.release(), os: await fs.readFile('/etc/os-release', 'utf8').catch(() => 'unavailable') };
  try {
    for (const width of [320, 390, 768, 1440]) {
      await check(browser, `Responsive main journeys at ${width}px`, async page => {
        for (const name of ['today', 'ask', 'food', 'log']) {
          await route(page, name);
          await noOverflow(page);
          await usableNavigation(page);
          await screenshot(page, `${name}-${width}`);
        }
      }, { viewport: { width, height: width >= 768 ? 1000 : 844 } });
    }

    await check(browser, 'Resizing keeps navigation, scene targets and open sheets usable', async page => {
      for (const width of [1440, 768, 390, 320, 760, 761, 390]) {
        await page.setViewportSize({ width, height: width >= 768 ? 1000 : 844 });
        await route(page, 'today');
        await page.evaluate(() => scrollTo(0, 0));
        await noOverflow(page);
        await usableNavigation(page);
        const targets = await page.locator('#diary-button, #mug-button, #ambient-toggle').evaluateAll(nodes => nodes.map(node => {
          const rect = node.getBoundingClientRect();
          return { id: node.id, width: rect.width, height: rect.height, label: node.getAttribute('aria-label') };
        }));
        assert(targets.every(target => target.width >= 43.9 && target.height >= 43.9 && target.label), `Unusable scene target at ${width}: ${JSON.stringify(targets)}`);
      }
      await page.locator('#diary-button').click();
      await page.locator('#diary-dialog').evaluate(node => Promise.all(node.getAnimations()
        .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map(animation => animation.finished.catch(() => {}))));
      for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await settle(page);
        await noOverflow(page);
        await page.locator('#diary-note').fill('Still here after resizing.');
      }
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#diary-dialog').isVisible(), false);
    });

    await check(browser, 'Today explains its suggestion without opening a sheet', async page => {
      const explanation = page.locator('.idea-context');
      await explanation.waitFor({ state: 'visible' });
      assert((await explanation.innerText()).trim().length > 20, 'No useful inline explanation');
      assert.equal(await page.locator('dialog[open]').count(), 0);
      await page.locator('#daily-idea [data-route="food"]').click();
      await page.locator('[data-view="food"]').waitFor({ state: 'visible' });
      assert(await page.locator('#meal-list > *').count() >= 3, 'Seasonal meal ideas are missing');
    });

    await check(browser, 'Sample answer shows the decision steps automatically', async page => {
      await openSample(page);
      assert.equal(await page.locator('#trace-toggle').getAttribute('aria-expanded'), 'true');
      await page.locator('#trace-panel').waitFor({ state: 'visible' });
      const summaries = page.locator('#trace-panel .trace-list summary');
      assert.equal(await summaries.count(), 5, 'Expected the five original reasoning stages');
      const labels = await summaries.allTextContents();
      for (const stage of ['Understand', 'Look up', 'Choose', 'Answer', 'Check']) assert(labels.some(text => text.includes(stage)), `${stage} stage missing`);
      for (const summary of await summaries.all()) {
        assert((await summary.innerText()).trim().length > 12, 'A step needs a plain-language explanation before expanding');
        await summary.click();
        await noOverflow(page);
      }
      assert(await page.locator('#example-answer a[href^="https://www.efsa.europa.eu/"]').count() > 0, 'Source attribution missing');
      await screenshot(page, 'answer-with-visible-trace');
      await page.locator('#trace-toggle').click();
      assert.equal(await page.locator('#trace-panel').isVisible(), false);
      await page.locator('#back-to-question').click();
      await page.locator('#example-button').click();
      await page.locator('#trace-panel').waitFor({ state: 'visible' });
    });

    await check(browser, 'Question draft survives navigation and refresh without a network write', async page => {
      const writes = [];
      page.on('request', request => { if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) writes.push({ method: request.method(), url: request.url() }); });
      await route(page, 'ask');
      await page.locator('#question-form [type="submit"]').click();
      assert((await page.locator('#question-status').innerText()).trim().length > 5, 'An empty question needs feedback');
      assert(await page.locator('#question').evaluate(node => node === document.activeElement), 'Empty question should focus the input');
      const text = 'How could I fit movement around classes? <plain text>';
      await page.locator('#question').fill(text);
      await page.locator('#question-form [type="submit"]').click();
      assert((await page.locator('#question-status').innerText()).trim().length > 15, 'The draft needs honest feedback');
      assert.equal(await page.locator('#example-answer').isVisible(), false, 'A typed question must not silently receive the unrelated sample');
      await route(page, 'food');
      await page.goBack();
      await page.locator('[data-view="ask"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#question').inputValue(), text);
      await page.reload();
      await page.locator('#question').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#question').inputValue(), text, 'Question draft lost on reload');
      assert.deepEqual(writes, []);
    });

    await check(browser, 'Reading state and focus survive browser Back', async page => {
      await openSample(page);
      await route(page, 'food');
      await page.goBack();
      await page.locator('#example-answer').waitFor({ state: 'visible' });
      await page.waitForFunction(() => document.activeElement === document.querySelector('#example-answer h2'));
      await page.locator('#back-to-question').click();
      assert(await page.locator('#question').evaluate(node => node === document.activeElement));
      await route(page, 'today');
      await page.locator('#mug-button').click();
      await page.locator('#question').waitFor({ state: 'visible' });
      assert(await page.locator('#question').evaluate(node => node === document.activeElement));
    });

    await check(browser, 'Shopping checkmarks survive navigation and refresh', async page => {
      await route(page, 'food');
      await page.locator('#shopping-button').click();
      const item = page.locator('#shopping-items input[type="checkbox"]').first();
      await item.check();
      const label = await item.locator('..').innerText();
      await route(page, 'today');
      await route(page, 'food');
      assert(await item.isChecked());
      await page.reload();
      await page.locator('#shopping-button').click();
      assert.equal(await item.locator('..').innerText(), label);
      assert(await item.isChecked(), 'Shopping checkmark lost on reload');
      await item.uncheck();
      await screenshot(page, 'shopping-list');
    });

    await check(browser, 'Recipe details require confirmation before logging and support undo', async page => {
      await route(page, 'food');
      const recipe = page.locator('[data-recipe-id]').first();
      await recipe.click();
      await page.locator('#recipe-dialog').waitFor({ state: 'visible' });
      assert(await page.locator('.recipe-ingredients li').count() >= 3, 'Recipe ingredients missing');
      assert(await page.locator('.recipe-steps li').count() >= 2, 'Recipe instructions missing');
      await page.locator('#recipe-made').click();
      await page.locator('#meal-confirm').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#food-log li').count(), 0, 'Meal was logged before confirmation');
      await page.locator('#meal-cancel').click();
      assert.equal(await page.locator('#food-log li').count(), 0, 'Cancel logged a meal');
      await page.locator('#recipe-made').click();
      await page.locator('#meal-save').click();
      assert.equal(await page.locator('#food-log li').count(), 1);
      assert(await page.locator('#recipe-made').isDisabled(), 'The same meal can be logged twice');
      await noOverflow(page);
      await screenshot(page, 'recipe-confirmed');
      await page.keyboard.press('Escape');
      assert(await recipe.evaluate(node => node === document.activeElement));
      await page.reload();
      assert.equal(await page.locator('#food-log li').count(), 1, 'Confirmed meal did not survive refresh');
      await route(page, 'today');
      await page.locator('#diary-button').click();
      assert.equal(await page.locator('#diary-meals li').count(), 1, 'Confirmed meal not shown in diary');
      await page.locator('#diary-meals [data-remove-meal]').click();
      assert.equal(await page.locator('#diary-meals li').count(), 0, 'Undo did not remove the meal');
      await page.keyboard.press('Escape');
      await route(page, 'food');
      assert.equal(await page.locator('#food-log li').count(), 0);
      await page.reload();
      assert.equal(await page.locator('#food-log li').count(), 0, 'Removed meal returned after refresh');
    });

    await check(browser, 'Meal selection updates shopping and persists across refresh', async page => {
      await route(page, 'food');
      const meals = page.locator('[data-recipe-id]');
      for (const meal of await meals.all()) {
        await meal.click();
        assert.equal(await page.locator('#recipe-shopping').getAttribute('aria-pressed'), 'true');
        await page.locator('#recipe-shopping').click();
        assert.equal(await page.locator('#recipe-shopping').getAttribute('aria-pressed'), 'false');
        await page.keyboard.press('Escape');
      }
      await page.locator('#shopping-button').click();
      assert.equal(await page.locator('#shopping-items input').count(), 0, 'Shopping list retained excluded recipes');
      assert((await page.locator('#shopping-items').innerText()).trim().length > 10, 'Empty list has no explanation');
      await page.reload();
      await meals.first().click();
      assert.equal(await page.locator('#recipe-shopping').getAttribute('aria-pressed'), 'false');
      await page.locator('#recipe-shopping').click();
      await page.keyboard.press('Escape');
      await page.locator('#shopping-button').click();
      assert(await page.locator('#shopping-items input').count() >= 3, 'Re-selected recipe did not restore ingredients');
    });

    await check(browser, 'Long recipes keep their close control reachable after scrolling and resizing', async page => {
      await route(page, 'food');
      const recipe = page.locator('[data-recipe-id]').last();
      await recipe.click();
      const dialog = page.locator('#recipe-dialog');
      await dialog.evaluate(node => Promise.all(node.getAnimations()
        .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map(animation => animation.finished.catch(() => {}))));
      for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(size);
        await dialog.evaluate(node => { node.scrollTop = node.scrollHeight; });
        await settle(page);
        await noOverflow(page);
        const close = page.locator('#recipe-dialog [data-close-dialog]');
        const position = await close.evaluate(node => {
          const box = node.getBoundingClientRect();
          const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, viewportWidth: innerWidth, viewportHeight: innerHeight, reachable: target === node || node.contains(target) };
        });
        assert(position.top >= 0 && position.bottom <= position.viewportHeight, `Scrolled recipe hides its close button: ${JSON.stringify(position)}`);
        assert(position.left >= 0 && position.right <= position.viewportWidth, 'Recipe close button is clipped horizontally');
        assert(position.reachable, 'Recipe close button is covered after scrolling');
        await screenshot(page, `recipe-scrolled-${size.width}`);
      }
      await page.locator('#recipe-dialog [data-close-dialog]').click();
      assert.equal(await dialog.isVisible(), false);
      assert(await recipe.evaluate(node => node === document.activeElement), 'Closing recipe did not restore focus');
    });

    await check(browser, 'Diary saves only on confirmation and stays in this visit', async page => {
      const writes = [];
      page.on('request', request => { if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) writes.push(request.url()); });
      await page.locator('#diary-button').click();
      await page.locator('#diary-note').fill('Not saved yet.');
      await page.reload();
      await page.locator('#diary-button').click();
      assert.equal(await page.locator('#diary-note').inputValue(), '', 'An unconfirmed note was saved');
      const note = 'A quiet study break. <script>plain text</script>';
      await page.locator('#diary-note').fill(note);
      await page.locator('#diary-form [type="submit"]').click();
      assert((await page.locator('#diary-status').innerText()).trim().length > 5);
      await page.keyboard.press('Escape');
      await page.reload();
      await page.locator('#diary-button').click();
      assert.equal(await page.locator('#diary-note').inputValue(), note);
      assert.deepEqual(writes, []);
      await screenshot(page, 'diary-saved');
    });

    await check(browser, 'Keyboard modal focus is contained and restored', async page => {
      for (const [button, dialog] of [['#preferences-button', '#preferences-dialog'], ['#diary-button', '#diary-dialog'], ['#why-button', '#why-dialog']]) {
        await page.locator(button).focus();
        await page.keyboard.press('Enter');
        await page.locator(dialog).waitFor({ state: 'visible' });
        for (let index = 0; index < 16; index += 1) {
          await page.keyboard.press(index < 8 ? 'Tab' : 'Shift+Tab');
          assert(await page.locator(dialog).evaluate(node => node.contains(document.activeElement)), `Focus escaped ${dialog}`);
        }
        await page.keyboard.press('Escape');
        await page.locator(dialog).waitFor({ state: 'hidden' });
        // Dialog close events restore focus asynchronously after the native close operation.
        await settle(page);
        assert(await page.locator(button).evaluate(node => node === document.activeElement), `Focus did not return to ${button}`);
      }
      // Reproduce a quick user focus change before the queued native close event runs.
      await page.locator('#preferences-button').click();
      await page.evaluate(() => {
        document.getElementById('preferences-dialog').close();
        document.getElementById('diary-button').focus();
      });
      await settle(page);
      assert(await page.locator('#diary-button').evaluate(node => node === document.activeElement), 'An earlier close event stole the new focus');
      await page.keyboard.press('Enter');
      await page.locator('#diary-dialog').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#preferences-dialog').isVisible(), false, 'Previous dialog reopened instead of the diary');
      await page.keyboard.press('Escape');
      await settle(page);
    });

    await check(browser, 'Dismiss, undo and quiet preferences preserve user control', async page => {
      for (const action of ['later', 'pause']) {
        await page.locator('#why-button').click();
        await page.locator(`[data-idea-action="${action}"]`).click();
        assert.equal(await page.locator('#daily-idea').isVisible(), false);
        await page.locator('#idea-rest').waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.activeElement === document.getElementById('undo-idea'));
        await page.locator('#undo-idea').click();
        await page.locator('#daily-idea').waitFor({ state: 'visible' });
      }
      await page.locator('#preferences-button').click();
      await page.locator('[name="pace"][value="quiet"]').check();
      await page.locator('#preferences-form [type="submit"]').click();
      assert.equal(await page.locator('#daily-idea').isVisible(), false);
      await page.reload();
      assert.equal(await page.locator('#daily-idea').isVisible(), false, 'Quiet preference lost on reload');
      await page.locator('#undo-idea').click();
      await page.locator('[name="pace"][value="gentle"]').check();
      await page.locator('#preferences-form [type="submit"]').click();
      await page.locator('#daily-idea').waitFor({ state: 'visible' });
    });

    await check(browser, 'Night and seasonal surroundings update without losing the route', async page => {
      await route(page, 'food');
      await page.locator('#preferences-button').click();
      await page.locator('.appearance summary').first().click();
      for (const [name, value] of [['time', 'night'], ['season', 'winter'], ['region', 'valencia']]) await page.locator(`#preferences-form [name="${name}"]`).selectOption(value);
      await page.locator('#preferences-form [type="submit"]').click();
      await page.locator('[data-view="food"]').waitFor({ state: 'visible' });
      assert((await page.locator('[data-copy="food-season"]').innerText()).toLowerCase().includes('winter'));
      await noOverflow(page);
      await route(page, 'today');
      assert((await page.locator('[data-copy="place"]').innerText()).toLowerCase().includes('valencia'));
      await screenshot(page, 'night-winter-valencia');
    });

    await check(browser, 'Long content and 200% text remain scrollable', async page => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      for (const name of ['today', 'ask', 'food', 'log']) {
        await route(page, name);
        await noOverflow(page);
        await usableNavigation(page);
      }
      await openSample(page);
      await page.locator('#back-to-question').scrollIntoViewIfNeeded();
      await page.locator('#back-to-question').click();
      await route(page, 'today');
      await page.locator('#diary-button').click();
      await page.locator('#diary-note').fill('A long thought. '.repeat(110));
      await page.locator('#diary-form [type="submit"]').click();
      await noOverflow(page);
      await screenshot(page, 'diary-200-percent');
      await page.keyboard.press('Escape');
      await page.locator('#diary-button').click();
      await page.locator('#diary-dialog [data-close-dialog]').click();
      assert.equal(await page.locator('#diary-dialog').isVisible(), false, 'Reopened long sheet cannot be closed');
    });

    await check(browser, 'Scene moves and pauses for user, route and dialog', async page => {
      await page.waitForFunction(() => document.documentElement.dataset.ambient === 'running');
      const before = await page.locator('.ambient-rain, .ambient-water, .ambient-steam').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).transform));
      await delay(450);
      const after = await page.locator('.ambient-rain, .ambient-water, .ambient-steam').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).transform));
      assert.notDeepEqual(after, before, 'The scene does not move');
      await page.locator('#ambient-toggle').click();
      await page.waitForFunction(() => document.documentElement.dataset.ambient === 'paused');
      await sceneStill(page);
      await page.locator('#ambient-toggle').click();
      await page.locator('#diary-button').click();
      await page.waitForFunction(() => document.documentElement.dataset.ambient === 'paused');
      await sceneStill(page);
      await page.keyboard.press('Escape');
      await route(page, 'ask');
      await page.waitForFunction(() => document.documentElement.dataset.ambient === 'paused');
      await sceneStill(page);
    });

    await check(browser, 'Reduced motion stays still while every destination remains usable', async page => {
      await page.waitForFunction(() => document.documentElement.dataset.ambient === 'paused');
      await sceneStill(page);
      for (const name of ['food', 'ask', 'log', 'today']) await route(page, name);
      await page.locator('#diary-button').click();
      await page.locator('#diary-note').fill('Stillness works too.');
      await page.locator('#diary-form [type="submit"]').click();
      await page.keyboard.press('Escape');
      const active = await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running' && animation.effect?.getComputedTiming().duration > 1).map(animation => animation.animationName || 'Web Animation'));
      assert.deepEqual(active, [], 'Reduced motion leaves an ongoing animation');
    }, { reducedMotion: 'reduce' });

    await check(browser, 'Skip navigation preserves the active destination', async page => {
      await page.keyboard.press('Tab');
      assert(await page.locator('.skip-link').evaluate(node => node === document.activeElement));
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
      await route(page, 'food');
      await page.locator('.skip-link').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
      await page.locator('[data-view="food"]').waitFor({ state: 'visible' });
    });
  } finally {
    await browser.close();
    const passed = results.filter(result => result.passed).length;
    const report = { ...metadata, completedAt: new Date().toISOString(), passed, total: results.length, results };
    await fs.writeFile(path.join(output, 'results.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`${passed}/${results.length} checks passed. Evidence: ${output}`);
    if (passed !== results.length || !results.length) process.exitCode = 1;
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
