#!/usr/bin/env node
'use strict';

// UC2/UC3 list-entry journeys. These checks exercise the local UI, not a live coach.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

let chromium;
try { ({ chromium } = require(process.env.BLOOM_PLAYWRIGHT_MODULE || 'playwright')); }
catch {
  console.error('Playwright is required. Set BLOOM_PLAYWRIGHT_MODULE as described in design/tests/README.md.');
  process.exit(1);
}

const base = process.env.BLOOM_PREVIEW_URL || 'http://127.0.0.1:8766/room/?motion=living';
const output = path.resolve(process.env.BLOOM_E2E_OUTPUT || '.verification/activity-e2e');
const filter = process.env.BLOOM_E2E_FILTER ? new RegExp(process.env.BLOOM_E2E_FILTER, 'i') : null;
const results = [];
const entryButtons = '[data-edit-activity]';

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function finishMotion(locator) {
  await locator.evaluate(node => Promise.all(node.getAnimations({ subtree: true })
    .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map(animation => animation.finished.catch(() => {}))));
}
async function load(page) {
  const url = new URL(base);
  url.searchParams.set('motion', 'living');
  url.hash = 'view=log&time=evening&season=autumn&region=kortrijk';
  const response = await page.goto(url.href);
  assert(response?.ok(), 'The local preview did not return a successful response');
  await page.locator('[data-view="log"]').waitFor({ state: 'visible' });
  await page.locator('#activity-types [data-activity-type]').first().waitFor();
  await settle(page);
}
async function route(page, name) {
  await page.locator('.navigation [data-route="' + name + '"]').click();
  await page.locator('[data-view="' + name + '"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-view]:visible').count(), 1);
  await finishMotion(page.locator('.navigation'));
  await settle(page);
}
async function snapshot(page, name) {
  await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true, animations: 'disabled' });
}
async function noOverflow(page) {
  const geometry = await page.evaluate(() => ({
    viewport: { width: innerWidth, height: innerHeight },
    width: document.documentElement.clientWidth,
    scrollWidth: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth),
    dialogs: [...document.querySelectorAll('dialog[open]')].map(node => {
      const box = node.getBoundingClientRect();
      return { id: node.id, x: box.x, y: box.y, right: box.right, bottom: box.bottom, width: node.clientWidth, scrollWidth: node.scrollWidth };
    }),
  }));
  assert(geometry.scrollWidth <= geometry.width + 1, 'Horizontal page overflow: ' + JSON.stringify(geometry));
  for (const dialog of geometry.dialogs) {
    assert(dialog.scrollWidth <= dialog.width + 1, 'Dialog overflows horizontally: ' + JSON.stringify(dialog));
    assert(dialog.x >= -1 && dialog.right <= geometry.viewport.width + 1, 'Dialog extends beyond viewport width');
    assert(dialog.y >= -1 && dialog.bottom <= geometry.viewport.height + 1, 'Dialog extends beyond viewport height');
  }
}
async function navigationAligned(page) {
  const geometry = await page.locator('.navigation').evaluate(node => {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node, '::before');
    const transform = new DOMMatrixReadOnly(style.transform);
    const links = [...node.querySelectorAll('a')].map(link => {
      const rect = link.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return { name: link.dataset.route, selected: link.hasAttribute('aria-current'), left: rect.left, width: rect.width, height: rect.height, bottom: rect.bottom, reachable: hit === link || link.contains(hit) };
    });
    return {
      links,
      viewportHeight: innerHeight,
      pillLeft: box.left + parseFloat(getComputedStyle(node).borderLeftWidth) + parseFloat(style.left) + transform.e,
      pillWidth: parseFloat(style.width),
    };
  });
  assert.equal(geometry.links.length, 4, 'Log should be a labelled fourth destination');
  for (const link of geometry.links) {
    assert(link.width >= 43.9 && link.height >= 43.9, 'Navigation target too small: ' + link.name);
    assert(link.bottom <= geometry.viewportHeight + 1 && link.reachable, 'Navigation target is obscured: ' + link.name);
  }
  const current = geometry.links.find(link => link.selected);
  assert(current, 'No current navigation destination');
  assert(Math.abs(geometry.pillLeft - current.left) <= 2, 'Sliding selection does not align with ' + current.name);
  assert(Math.abs(geometry.pillWidth - current.width) <= 2, 'Sliding selection has the wrong width');
}
async function openActivity(page, type) {
  await page.locator('[data-activity-type="' + type + '"]').click();
  await page.locator('#activity-dialog').waitFor({ state: 'visible' });
  await finishMotion(page.locator('#activity-dialog'));
}
async function fillBasics(page, duration = '25', effort = 'easy') {
  await page.locator('#activity-duration').fill(duration);
  await page.locator('#activity-effort').selectOption(effort);
}
async function review(page) {
  await page.locator('#activity-review').click();
  await page.locator('#activity-review-panel').waitFor({ state: 'visible' });
}
async function save(page) {
  await page.locator('#activity-save').click();
  await page.locator('#activity-dialog').waitFor({ state: 'hidden' });
  await settle(page);
}
async function assertNoEntry(page) { assert.equal(await page.locator(entryButtons).count(), 0); }
async function close(page) {
  await page.keyboard.press('Escape');
  await page.locator('#activity-dialog').waitFor({ state: 'hidden' });
  await settle(page);
}

async function check(browser, name, run, options = {}) {
  if (filter && !filter.test(name)) return;
  const { setup, ...contextOptions } = options;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...contextOptions });
  if (setup) await setup(context);
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  const writes = [];
  const failedAssets = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) writes.push(request.url()); });
  page.on('response', response => {
    if (new URL(response.url()).origin === new URL(base).origin && response.status() >= 400) failedAssets.push(response.url());
  });
  const started = Date.now();
  try {
    await load(page);
    await run(page, context);
    assert.deepEqual(errors, [], 'Uncaught browser errors');
    assert.deepEqual(writes, [], 'The local log sent a network write');
    assert.deepEqual(failedAssets, [], 'Preview resources failed');
    results.push({ name, passed: true, durationMs: Date.now() - started });
    console.log('PASS ' + name);
  } catch (error) {
    const file = 'failure-' + (results.length + 1);
    await snapshot(page, file).catch(() => {});
    results.push({ name, passed: false, durationMs: Date.now() - started, error: error.stack, errors, writes, failedAssets, screenshot: file + '.png' });
    console.error('FAIL ' + name + ': ' + error.message);
  } finally { await context.close(); }
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.BLOOM_BROWSER_PATH ? { executablePath: process.env.BLOOM_BROWSER_PATH } : {}),
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const metadata = { startedAt: new Date().toISOString(), base, browser: browser.version(), platform: os.platform(), release: os.release(), os: await fs.readFile('/etc/os-release', 'utf8').catch(() => 'unavailable') };
  try {
    await check(browser, 'Four destinations keep their sliding selection aligned when resized', async page => {
      for (const width of [320, 390, 760, 761, 768, 1440, 390]) {
        await page.setViewportSize({ width, height: width > 760 ? 1000 : 844 });
        for (const name of ['today', 'ask', 'food', 'log']) {
          await route(page, name);
          await noOverflow(page);
          await navigationAligned(page);
        }
        if ([320, 390, 1440].includes(width)) await snapshot(page, 'log-' + width);
      }
      await route(page, 'food');
      await snapshot(page, 'food-icons-390');
    });

    await check(browser, 'A walk is reviewed before saving and survives refresh', async page => {
      await openActivity(page, 'walk');
      await fillBasics(page);
      await page.locator('#activity-distance').fill('2.4');
      await page.locator('#activity-note').fill('A short loop after class.');
      await review(page);
      await assertNoEntry(page);
      const summary = await page.locator('#activity-review-panel').innerText();
      assert(summary.includes('25') && summary.includes('2.4'), 'Review omitted the entered values');
      await page.locator('#activity-edit').click();
      assert.equal(await page.locator('#activity-duration').inputValue(), '25');
      await page.locator('#activity-duration').fill('30');
      await review(page);
      await save(page);
      assert.equal(await page.locator(entryButtons).count(), 1);
      await snapshot(page, 'walk-saved');
      await page.reload();
      await page.locator(entryButtons).first().waitFor();
      assert.equal(await page.locator(entryButtons).count(), 1);
      await page.locator(entryButtons).first().click();
      assert.equal(await page.locator('#activity-duration').inputValue(), '30');
      assert.equal(await page.locator('#activity-distance').inputValue(), '2.4');
      assert.equal(await page.locator('#activity-note').inputValue(), 'A short loop after class.');
    });

    await check(browser, 'Closing details or review never saves an unconfirmed activity', async page => {
      await openActivity(page, 'walk');
      await fillBasics(page);
      await close(page);
      await assertNoEntry(page);
      await openActivity(page, 'run');
      await fillBasics(page, '15', 'moderate');
      await review(page);
      await close(page);
      await assertNoEntry(page);
      await page.reload();
      await assertNoEntry(page);
    });

    await check(browser, 'Duration, effort, date and distance validation protect the log', async page => {
      await openActivity(page, 'walk');
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false);
      await page.locator('#activity-duration').fill('25');
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false, 'An unspecified effort was accepted');
      await fillBasics(page, '0');
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false);
      for (const value of ['1441', '1.5']) {
        await page.locator('#activity-duration').fill(value);
        await page.locator('#activity-review').click();
        assert.equal(await page.locator('#activity-review-panel').isVisible(), false, 'Invalid duration accepted: ' + value);
      }
      await page.locator('#activity-duration').fill('30');
      const dates = await page.evaluate(() => {
        const format = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
        const today = new Date();
        const future = new Date(today); future.setDate(future.getDate() + 1);
        return { today: format(today), future: format(future) };
      });
      await page.locator('#activity-date').fill(dates.future);
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false, 'A future date was accepted');
      await page.locator('#activity-date').fill(dates.today);
      await page.locator('#activity-distance').fill('-1');
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false, 'Negative distance was accepted');
      await page.locator('#activity-distance').fill('');
      await review(page);
      await assertNoEntry(page);
    });

    await check(browser, 'Workout sets, reps and optional load remain editable after save', async page => {
      await openActivity(page, 'workout');
      await fillBasics(page, '45', 'moderate');
      await page.locator('#activity-exercises summary').click();
      await page.locator('#activity-add-exercise').click();
      let row = page.locator('.exercise-row').first();
      await page.locator('#activity-exercises summary').click();
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false, 'An empty exercise row was accepted');
      assert(await page.locator('#activity-exercises').evaluate(node => node.open), 'Invalid hidden exercise fields were not revealed');
      await row.locator('[data-exercise-field="name"]').fill('Bodyweight squat');
      await row.locator('[data-exercise-field="sets"]').fill('0');
      await row.locator('[data-exercise-field="reps"]').fill('8');
      await row.locator('[data-exercise-field="load"]').fill('0');
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false, 'Zero exercise sets were accepted');
      await row.locator('[data-exercise-field="sets"]').fill('3');
      await page.locator('#activity-add-exercise').click();
      await page.locator('.exercise-row').last().locator('[data-remove-exercise]').click();
      assert.equal(await page.locator('.exercise-row').count(), 1);
      await review(page);
      assert((await page.locator('#activity-review-panel').innerText()).includes('Bodyweight squat'));
      await save(page);
      await page.locator(entryButtons).first().click();
      if (!await page.locator('.exercise-row').first().isVisible()) await page.locator('#activity-exercises summary').click();
      row = page.locator('.exercise-row').first();
      assert.equal(await row.locator('[data-exercise-field="sets"]').inputValue(), '3');
      assert.equal(await row.locator('[data-exercise-field="reps"]').inputValue(), '8');
      assert.equal(await row.locator('[data-exercise-field="load"]').inputValue(), '0');
      await row.locator('[data-exercise-field="reps"]').fill('10');
      await review(page);
      await save(page);
      assert.equal(await page.locator(entryButtons).count(), 1, 'Editing added another entry');
      await page.reload();
      await page.locator(entryButtons).first().click();
      if (!await page.locator('.exercise-row').first().isVisible()) await page.locator('#activity-exercises summary').click();
      assert.equal(await page.locator('[data-exercise-field="reps"]').inputValue(), '10');
    });

    await check(browser, 'Runs and custom activities save exact text without inventing health values', async page => {
      await openActivity(page, 'run');
      await fillBasics(page, '20', 'hard');
      await page.locator('#activity-distance').fill('3');
      await review(page);
      await save(page);
      await openActivity(page, 'other');
      await fillBasics(page, '40', 'easy');
      await page.locator('#activity-review').click();
      assert.equal(await page.locator('#activity-review-panel').isVisible(), false, 'Unnamed custom activity was accepted');
      const title = 'Dance <img src=x onerror="window.activityInjected=true">';
      await page.locator('#activity-name').fill(title);
      await page.locator('#activity-note').fill('<script>window.activityInjected=true</script>');
      await review(page);
      assert((await page.locator('#activity-review-panel').innerText()).includes(title));
      await save(page);
      assert.equal(await page.locator(entryButtons).count(), 2);
      assert((await page.locator('#activity-list').innerText()).includes(title), 'Custom title changed');
      assert.equal(await page.evaluate(() => window.activityInjected), undefined);
      assert.equal(await page.locator('#activity-list img, #activity-list script').count(), 0);
      assert(!/\bkcal\b|\bcalories burned\b/i.test(await page.locator('#activity-list').innerText()), 'Log fabricated a calorie value');
    });

    await check(browser, 'Deleting an entry supports undo and persists the chosen result', async page => {
      await openActivity(page, 'walk');
      await fillBasics(page);
      await review(page);
      await save(page);
      await page.locator('[data-delete-activity]').first().click();
      await assertNoEntry(page);
      await page.locator('#activity-undo').click();
      assert.equal(await page.locator(entryButtons).count(), 1);
      await page.reload();
      assert.equal(await page.locator(entryButtons).count(), 1);
      await page.locator('[data-delete-activity]').first().click();
      await page.reload();
      await assertNoEntry(page);
      assert(await page.locator('#activity-empty').isVisible(), 'Empty log has no calm starting state');
    });

    await check(browser, 'Keyboard focus, history and long-sheet close controls remain usable', async page => {
      const trigger = page.locator('[data-activity-type="walk"]');
      await trigger.focus();
      await page.keyboard.press('Enter');
      const dialog = page.locator('#activity-dialog');
      await dialog.waitFor({ state: 'visible' });
      for (let index = 0; index < 18; index += 1) {
        await page.keyboard.press(index < 9 ? 'Tab' : 'Shift+Tab');
        assert(await dialog.evaluate(node => node.contains(document.activeElement)), 'Focus escaped activity dialog');
      }
      await close(page);
      assert(await trigger.evaluate(node => node === document.activeElement));
      await route(page, 'today');
      await page.goBack();
      await page.locator('[data-view="log"]').waitFor({ state: 'visible' });
      await openActivity(page, 'workout');
      await page.locator('#activity-exercises summary').click();
      for (let index = 0; index < 4; index += 1) await page.locator('#activity-add-exercise').click();
      for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(size);
        await dialog.evaluate(node => { node.scrollTop = node.scrollHeight; });
        await settle(page);
        await noOverflow(page);
        const closeButton = dialog.locator('[data-close-dialog]');
        assert(await closeButton.evaluate(node => {
          const box = node.getBoundingClientRect();
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return box.top >= 0 && box.bottom <= innerHeight && (hit === node || node.contains(hit));
        }), 'Scrolled activity sheet hides Close');
        await snapshot(page, 'workout-scrolled-' + size.width);
      }
      await dialog.locator('[data-close-dialog]').click();
      await dialog.waitFor({ state: 'hidden' });
    });

    await check(browser, 'Activity logging remains usable at 200% text and in reduced motion', async page => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      await noOverflow(page);
      await openActivity(page, 'walk');
      await fillBasics(page, '10', 'easy');
      await review(page);
      await noOverflow(page);
      await snapshot(page, 'activity-review-large-text');
      await save(page);
      await noOverflow(page);
      assert.equal(await page.locator(entryButtons).count(), 1);
      const moving = await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running' && animation.effect?.getComputedTiming().duration > 1).length);
      assert.equal(moving, 0, 'Reduced motion left an animation running');
    }, { reducedMotion: 'reduce' });

    await check(browser, 'Disabled session storage keeps activity entry usable in memory', async page => {
      await openActivity(page, 'walk');
      await fillBasics(page, '12');
      await review(page);
      await save(page);
      assert.equal(await page.locator(entryButtons).count(), 1);
      await route(page, 'today');
      await route(page, 'log');
      assert.equal(await page.locator(entryButtons).count(), 1);
      await page.locator('[data-delete-activity]').first().click();
      await page.locator('#activity-undo').click();
      assert.equal(await page.locator(entryButtons).count(), 1);
    }, { setup: context => context.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', { configurable: true, get() { throw new DOMException('Storage disabled', 'SecurityError'); } });
    }) });
  } finally {
    await browser.close();
    const passed = results.filter(result => result.passed).length;
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({ ...metadata, completedAt: new Date().toISOString(), passed, total: results.length, results }, null, 2) + '\n');
    console.log(passed + '/' + results.length + ' checks passed. Evidence: ' + output);
    if (passed !== results.length || !results.length) process.exitCode = 1;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
