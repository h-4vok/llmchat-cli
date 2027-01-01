export const context = {
  profileDirectory: 'profiles/gemini',
  diagnosticsDirectory: 'diagnostics/gemini',
  configuration: {},
  notify() {},
};

export function outputEvents() {
  const events = [];
  return { events, output: { emit: (event) => events.push(event) } };
}

export function timeoutDependencies(state, session) {
  let expire = () => {};
  let markRegistered;
  const registered = new Promise((resolve) => {
    markRegistered = resolve;
  });
  const adapter = {
    provider: 'gemini',
    async executeChat(_request, _context, signal) {
      return new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      );
    },
    async diagnose() {
      return { state, message: `diagnostic ${state} token=diagnostic-secret&safe=visible` };
    },
    async checkHealth() {
      return { status: 'healthy', message: 'ready' };
    },
  };
  return {
    dependencies: {
      adapterFor: () => adapter,
      contextFor: () => context,
      ...session,
      timeout: {
        timeoutMs: 10,
        schedule(callback) {
          expire = callback;
          markRegistered();
          return () => {};
        },
      },
    },
    // Waits until the timeout is registered, so expiry cannot fire into a no-op.
    expire: async () => {
      await registered;
      expire();
    },
  };
}
