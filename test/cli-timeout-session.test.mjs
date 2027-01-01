import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runCliProcess } from '../dist/cli-app.js';
import { outputEvents, timeoutDependencies } from '../test-support/cli-timeout-fixture.mjs';

const sessionBoundaries = {
  'no session boundary': {
    capabilitiesFor: () => ({ authentication: 'none', browserSession: false }),
  },
  'asynchronous session': {
    ensureSession: async () => ({ status: 'ready', source: 'reused' }),
  },
};

for (const [boundary, session] of Object.entries(sessionBoundaries)) {
  test(`CLI timeout fires after expire() (${boundary})`, async () => {
    const { events, output } = outputEvents();
    const runtime = timeoutDependencies('progress', session);
    const execution = runCliProcess(
      ['chat', '--provider', 'gemini', 'hello'],
      output,
      runtime.dependencies,
    );

    await runtime.expire();

    assert.equal(await execution, 1);
    assert.equal(events.at(-1).tone, 'error');
  });
}
