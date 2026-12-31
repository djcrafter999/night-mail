// The bots' plans check themselves with vitest's `expect`, which only works inside vitest. The load test runs them in a
// plain Node process, where this stands in for the one check they use.
import { registerHooks } from 'node:module';

const SHIM = `import { deepStrictEqual } from 'node:assert';
export const expect = (actual, message) => ({
  toEqual(expected) {
    try { deepStrictEqual(actual, expected); }
    catch { throw new Error((message ?? 'check') + ': got ' + JSON.stringify(actual) + ', not ' + JSON.stringify(expected)); }
  },
});`;

registerHooks({
  resolve: (specifier, context, next) => (specifier === 'vitest' ? { url: 'load:expect', format: 'module', shortCircuit: true } : next(specifier, context)),
  load: (url, context, next) => (url === 'load:expect' ? { source: SHIM, format: 'module', shortCircuit: true } : next(url, context)),
});
