const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync(path.join(__dirname, '..', 'Content.js'), 'utf8');

function load({ width = 1600, saved } = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://gemini.google.com/app',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.innerWidth = width;
  if (saved !== undefined) window.localStorage.setItem('geminiWidth', saved);
  window.eval(`(() => {${source}\n})()`);

  const $ = (selector) => window.document.querySelector(selector);
  const frame = () => new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
  return {
    window,
    $,
    saved: () => window.localStorage.getItem('geminiWidth'),
    label: () => $('#gwide-value').textContent,
    applied: () => Number(/max-width: (\d+)px/.exec($('#gwide-width').textContent)[1]),
    async resize(next) {
      window.innerWidth = next;
      window.dispatchEvent(new window.Event('resize'));
      await frame();
    },
    async drag(value) {
      $('.gwide-slider').value = value;
      $('.gwide-slider').dispatchEvent(new window.Event('input'));
      await frame();
    },
    async click(selector) {
      $(selector).click();
      await frame();
    }
  };
}

test('uses 80% of the window, at most 1200px, until a width is chosen', () => {
  assert.equal(load({ width: 1000 }).applied(), 800);
  assert.equal(load({ width: 3000 }).applied(), 1200);
  assert.equal(load({ width: 1000 }).saved(), null);
});

test('a narrow window limits the width without forgetting the chosen one', async () => {
  const page = load({ width: 1600, saved: '1400' });
  await page.resize(700);
  assert.equal(page.applied(), 700);
  assert.equal(page.saved(), '1400');
  await page.resize(1600);
  assert.equal(page.applied(), 1400);
  assert.equal(page.label(), '1400px');
});

test('a tab that loads without a size recovers when it gets one', async () => {
  const page = load({ width: 0, saved: '1100' });
  await page.resize(1600);
  assert.equal(page.applied(), 1100);
});

test('dragging the slider applies and saves the width', async () => {
  const page = load();
  await page.drag(900);
  assert.equal(page.applied(), 900);
  assert.equal(page.saved(), '900');
});

test('full width follows the window, and reset returns to the default', async () => {
  const page = load({ width: 1600 });
  await page.click('.gwide-full');
  assert.equal(page.applied(), 1600);
  assert.equal(page.label(), 'Full');
  await page.resize(2000);
  assert.equal(page.applied(), 2000);
  await page.click('.gwide-reset');
  assert.equal(page.applied(), 1200);
  assert.equal(page.saved(), null);
});

test('ignores a damaged saved value', () => {
  assert.equal(load({ width: 1000, saved: 'NaN' }).applied(), 800);
  assert.equal(load({ width: 1000, saved: '-5' }).applied(), 800);
});

test('follows a change made in another tab', async () => {
  const page = load({ saved: '900' });
  page.window.localStorage.setItem('geminiWidth', '1300');
  page.window.dispatchEvent(new page.window.StorageEvent('storage', { key: 'geminiWidth' }));
  await new Promise((resolve) => page.window.requestAnimationFrame(() => resolve()));
  assert.equal(page.applied(), 1300);
});

test('the panel opens, reports its state, and closes on Escape or a click outside', () => {
  const { window, $ } = load();
  const toggle = $('.gwide-toggle');
  const open = () => !$('.gwide-panel').classList.contains('hidden');

  toggle.click();
  assert.equal(open(), true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  $('.gwide-slider').dispatchEvent(
    new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
  );
  assert.equal(open(), false);
  assert.equal(window.document.activeElement, toggle);

  toggle.click();
  window.document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
  assert.equal(open(), false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
});
