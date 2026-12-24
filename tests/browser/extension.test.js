'use strict';
// Runs on a small stand-in for Gemini with a few of its element names, so this checks the
// extension, not whether the selectors still match the live site.
const assert = require('node:assert/strict');
const { after, beforeEach, afterEach, test } = require('node:test');
const { openBrowser, until } = require('./harness');

const PAGE = `<title>Stand-in</title>
  <style>body { margin: 0 } user-query, .input-area-container { display: block; max-width: 708px; height: 40px }</style>
  <chat-window><div class="conversation-container"><user-query>Hello</user-query></div></chat-window>
  <div class="input-area-container">Input</div>`;

let context;
let page;

beforeEach(async () => {
  ({ context, page } = await openBrowser(() => PAGE, {
    viewport: { width: 1400, height: 800 },
    worker: false
  }));
  await page.goto('https://gemini.google.com/app');
});
afterEach(() => context?.close());

const widthOf = (target, selector) =>
  target.evaluate((s) => document.querySelector(s).getBoundingClientRect().width, selector);

async function expectWidth(width, target = page) {
  for (const selector of ['user-query', '.input-area-container']) {
    await until(async () => (await widthOf(target, selector)) === width, `${selector} to be ${width}px wide`);
  }
}

const openPanel = (target = page) => target.click('.gwide-toggle');
const resize = (width) => page.setViewportSize({ width, height: 800 });

test('the layout is wide from the start', () => expectWidth(1120));

test('the chosen width survives a narrow window and a reload', async () => {
  await openPanel();
  await page.fill('.gwide-slider', '1000');
  await expectWidth(1000);
  await resize(700);
  await expectWidth(700);
  await resize(1400);
  await expectWidth(1000);
  await page.reload();
  await expectWidth(1000);
});

test('Full width follows the window', async () => {
  await openPanel();
  await page.click('.gwide-full');
  await expectWidth(1400);
  assert.equal(await page.textContent('#gwide-value'), 'Full');
  await resize(1200);
  await expectWidth(1200);
  await page.click('.gwide-reset');
  await expectWidth(960);
});

test('messages that arrive later get the same width', async () => {
  await page.evaluate(() =>
    document.querySelector('.conversation-container').prepend(document.createElement('user-query'))
  );
  await expectWidth(1120);
});

test('other open tabs follow along', async () => {
  const other = await context.newPage();
  await other.setViewportSize({ width: 1400, height: 800 });
  await other.goto('https://gemini.google.com/app');
  await openPanel();
  await page.fill('.gwide-slider', '900');
  await expectWidth(900, other);
});

test('Escape and a click outside close the panel', async () => {
  await openPanel();
  assert.equal(await page.isVisible('.gwide-panel'), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('.gwide-panel'), false);
  await openPanel();
  await page.mouse.click(300, 300);
  assert.equal(await page.isVisible('.gwide-panel'), false);
});
