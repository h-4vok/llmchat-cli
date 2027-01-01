import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGeminiPlaywrightPage } from '../dist/gemini-playwright-page.js';

function locator(calls, name, rejectVisibility = false) {
  return {
    first() {
      calls.push(['first', name]);
      return this;
    },
    filter(options) {
      calls.push(['filter', name, options]);
      return this;
    },
    async isVisible() {
      calls.push(['visible', name]);
      if (rejectVisibility) throw new Error('detached');
      return true;
    },
    async isEnabled() {
      calls.push(['enabled', name]);
      return true;
    },
    async getAttribute(attribute) {
      calls.push(['attribute', name, attribute]);
      return attribute === 'aria-expanded' ? 'true' : null;
    },
    async click() {
      calls.push(['click', name]);
    },
    async fill(value) {
      calls.push(['fill', name, value]);
    },
    async innerText() {
      calls.push(['innerText', name]);
      return 'plain text';
    },
    async evaluate(callback) {
      calls.push(['evaluate', name]);
      if (name === 'selected')
        return callback({ classList: { contains: () => true }, querySelector: () => null });
      if (name === 'selected-query')
        return callback({ classList: { contains: () => false }, querySelector: () => ({}) });
      throw new Error('detached');
    },
  };
}

test('Playwright page boundary centralizes selectors and viewport operations', async () => {
  const calls = [];
  const page = {
    async goto(url) {
      calls.push(['goto', url]);
    },
    locator(selector) {
      calls.push(['locator', selector]);
      return locator(calls, selector);
    },
    getByText: () => ({}),
    getByRole(role) {
      calls.push(['role', role]);
      return locator(calls, role);
    },
    async waitForTimeout(ms) {
      calls.push(['wait', ms]);
    },
    isClosed: () => false,
    url: () => 'https://gemini.google.com/app',
    async screenshot(options) {
      calls.push(['screenshot', options]);
      return new Uint8Array([7]);
    },
  };
  const context = {
    async close() {
      calls.push(['close']);
    },
  };
  const boundary = createGeminiPlaywrightPage(page, context);

  await boundary.goto('https://gemini.google.com/app');
  const composer = boundary.element('composer');
  assert.equal(await composer.visible(), true);
  assert.equal(await composer.enabled(), true);
  await composer.click();
  await composer.fill('hello');
  assert.equal(await composer.innerText(), 'plain text');
  assert.equal(await boundary.exactText('Gemini Pro').visible(), true);
  await boundary.wait();
  assert.equal(boundary.closed(), false);
  assert.equal(boundary.currentUrl(), 'https://gemini.google.com/app');
  assert.deepEqual(await boundary.screenshot(), new Uint8Array([7]));
  await boundary.close();
  assert.ok(calls.some((call) => call[0] === 'role' && call[1] === 'menuitem'));
  assert.ok(calls.some((call) => call[0] === 'screenshot' && call[1].fullPage === false));
  const selectors = calls.filter(([kind]) => kind === 'locator').map(([, selector]) => selector);
  assert.ok(selectors.includes('div.ql-editor.textarea.new-input-ui[contenteditable="true"]'));

  boundary.element('model');
  const modelSelector = calls.filter(([kind]) => kind === 'locator').at(-1)[1];
  assert.equal(modelSelector, 'button[data-test-id="bard-mode-menu-button"]');
  assert.equal(await boundary.element('model').expanded(), true);
  assert.ok(calls.some((call) => call[0] === 'attribute' && call[2] === 'aria-expanded'));
});

test('detached Playwright locators are treated as not visible', async () => {
  const page = {
    locator: () => locator([], 'detached', true),
  };
  const boundary = createGeminiPlaywrightPage(page, {});
  assert.equal(await boundary.element('error').visible(), false);
});

test('Temporary chat targets the current component host', () => {
  const selectors = [];
  const page = {
    locator(selector) {
      selectors.push(selector);
      return locator([], selector);
    },
  };
  const boundary = createGeminiPlaywrightPage(page, {});

  boundary.element('temporaryChat');

  assert.deepEqual(selectors, ['temp-chat-button']);
});

test('page close waiting tolerates a close race', async () => {
  let closed = false;
  const page = {
    isClosed: () => closed,
    async waitForTimeout() {
      closed = true;
      throw new Error('closed');
    },
  };
  const boundary = createGeminiPlaywrightPage(page, {});
  await boundary.waitForClose();
  assert.equal(closed, true);
});

test('an expanded state that cannot be read counts as collapsed', async () => {
  const page = {
    locator: () => ({
      first() {
        return this;
      },
      getAttribute: async () => {
        throw new Error('detached');
      },
    }),
  };
  const boundary = createGeminiPlaywrightPage(page, {});
  assert.equal(await boundary.element('model').expanded(), false);
});
