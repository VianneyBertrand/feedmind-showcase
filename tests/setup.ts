/**
 * Global test setup — runs for every test file, in both environments.
 *
 * Everything here is guarded on the presence of a DOM, because the node-env
 * suites (convex-test, pure helpers) load this file too and must not pay for
 * (or break on) DOM-only imports.
 *
 * The cleanup registration is not optional. Testing Library only auto-registers
 * it when Vitest runs with `globals: true`, which this project does not; without
 * it, each `render()` appends to the same document and one test's markup leaks
 * into the next. That is not theoretical — the very first component test in
 * this repo failed on markup left behind by the test before it.
 */
if (typeof document !== 'undefined') {
  await import('@testing-library/jest-dom/vitest');
  const { cleanup } = await import('@testing-library/react');
  const { afterEach } = await import('vitest');
  afterEach(cleanup);
}
