import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'terminal-'));
const { setState, getState, reconcile, stats } = await import('../server/store.js');
const ids = () => stats().assets.map(a => a.id);

test('історія живе, поки актив є хоч в одному вотчлісті, і ще 7 днів', () => {
  const A = 'binance:perp:NVDAUSDT', DAY = 864e5, now = Date.now();
  const lists = items => [{ id: 'main', name: 'Основний', items: [] }, { id: 'l2', name: 'Другий', items }];
  setState('me', 'lists', lists([A])); setState('partner', 'lists', lists([A]));
  assert.deepEqual(ids(), [A]);
  setState('me', 'lists', lists([])); reconcile(now + 30 * DAY);
  assert.deepEqual(ids(), [A]);
  setState('me', 'drawings:' + A, [{ id: 'x' }]);
  setState('partner', 'lists', lists([])); reconcile(now + 6 * DAY);
  assert.deepEqual(ids(), [A]);
  reconcile(now + 8 * DAY);
  assert.deepEqual(ids(), []);
  assert.equal(getState('me', 'drawings:' + A).length, 1);
});
