import { checkBackendHealth } from '../services/api';

const assert = {
  ok: (val: unknown, msg?: string) => {
    if (!val) throw new Error(`Assertion failed: ${msg || ''}`);
  },
  strictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (actual !== expected)
      throw new Error(
        `Assertion failed: ${msg || ''} (expected ${String(expected)}, got ${String(actual)})`
      );
  },
  deepStrictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(
        `Assertion failed: ${msg || ''} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`
      );
    }
  },
};

console.log('--- STARTING BACKEND HEALTH CLIENT TESTS ---');

async function runTests() {
  const originalFetch = globalThis.fetch;

  try {
    // Test 1: Successful health check
    console.log('Test 1: Successful 200 OK response parses health status');
    globalThis.fetch = (async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'ok',
          service: 'warehouse-layout-backend',
          version: '0.1.0',
          timestamp: '2026-10-13T02:00:00Z',
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const healthyResult = await checkBackendHealth();
    assert.ok(healthyResult !== null, 'healthyResult should not be null');
    assert.strictEqual(healthyResult?.status, 'ok', 'Status should be ok');
    assert.strictEqual(healthyResult?.service, 'warehouse-layout-backend', 'Service should match');
    assert.strictEqual(healthyResult?.version, '0.1.0', 'Version should match');
    console.log('✓ Test 1 passed');

    // Test 2: HTTP Error (e.g. 500 / 502 Bad Gateway)
    console.log('Test 2: HTTP 500 error returns null gracefully without throwing');
    globalThis.fetch = (async () => {
      return {
        ok: false,
        status: 500,
        json: async () => ({ detail: 'Internal Server Error' }),
      } as unknown as Response;
    }) as typeof fetch;

    const errorResult = await checkBackendHealth();
    assert.strictEqual(errorResult, null, 'Error response should return null');
    console.log('✓ Test 2 passed');

    // Test 3: Network error (fetch rejects / backend offline)
    console.log('Test 3: Network rejection (backend offline) returns null gracefully');
    globalThis.fetch = (async () => {
      throw new Error('Failed to fetch: Connection refused (ECONNREFUSED)');
    }) as typeof fetch;

    const offlineResult = await checkBackendHealth();
    assert.strictEqual(offlineResult, null, 'Offline network failure should return null');
    console.log('✓ Test 3 passed');

    // Test 4: Unexpected payload format (status not ok)
    console.log('Test 4: Response with status !== ok returns null');
    globalThis.fetch = (async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'degraded',
          service: 'warehouse-layout-backend',
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const degradedResult = await checkBackendHealth();
    assert.strictEqual(degradedResult, null, 'Status !== ok should return null');
    console.log('✓ Test 4 passed');

    console.log('--- ALL BACKEND HEALTH CLIENT TESTS PASSED SUCCESSFULLY ---');
  } finally {
    globalThis.fetch = originalFetch;
  }
}

await runTests();

