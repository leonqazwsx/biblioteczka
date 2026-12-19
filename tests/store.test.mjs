import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { openStore } from '../src/store.mjs';
async function dir(t) {
  const p = await fs.mkdtemp(path.join(os.tmpdir(), 'bookshelf-test-'));
  t.after(() => fs.rm(p, { recursive: true, force: true }));
  return p;
}
const add = {
  type: 'addBook',
  draft: { title: 'Lalka', authors: ['Bolesław Prus'], shelfId: 'other', status: 'read' },
};
test('temporary Windows rename lock retries without deleting primary', async (t) => {
  const p = await dir(t);
  let remaining = 0,
    attempts = 0;
  const adapter = {
    ...fs,
    rename: async (...args) => {
      if (args[1].endsWith('library.json') && remaining > 0) {
        remaining--;
        attempts++;
        assert.equal(JSON.parse(await fs.readFile(args[1], 'utf8')).revision, 0);
        throw Object.assign(new Error('sharing violation'), { code: 'EPERM' });
      }
      return fs.rename(...args);
    },
  };
  const store = await openStore(p, { fsAdapter: adapter });
  remaining = 2;
  await store.commit(add, 0);
  assert.equal(attempts, 2);
  assert.equal((await openStore(p)).read().books.length, 1);
});
test('restart restores collection and stale revision conflicts', async (t) => {
  const p = await dir(t);
  const store = await openStore(p);
  await store.commit(add, 0);
  const again = await openStore(p);
  assert.equal(again.read().books[0].title, 'Lalka');
  await assert.rejects(
    () => again.commit(add, 0),
    (e) => e.code === 'CONFLICT',
  );
});
test('parallel stale mutations allow exactly one commit', async (t) => {
  const store = await openStore(await dir(t));
  const r = await Promise.allSettled([store.commit(add, 0), store.commit(add, 0)]);
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(store.read().books.length, 1);
});
test('failed atomic write preserves memory and previous file', async (t) => {
  const p = await dir(t);
  let fail = false;
  const adapter = {
    ...fs,
    rename: async (...args) => {
      if (fail && args[1].endsWith('library.json')) throw new Error('disk full');
      return fs.rename(...args);
    },
  };
  const store = await openStore(p, { fsAdapter: adapter });
  await store.commit(add, 0);
  fail = true;
  await assert.rejects(() => store.commit({ type: 'updateSettings', patch: { theme: 'dark' } }, 1));
  assert.equal(store.read().settings.theme, 'system');
  assert.equal((await openStore(p)).read().revision, 1);
});
test('corrupt primary recovers backup; corrupt both never overwrites data', async (t) => {
  const p = await dir(t);
  const store = await openStore(p);
  await store.commit(add, 0);
  await store.commit({ type: 'updateSettings', patch: { theme: 'dark' } }, 1);
  await fs.writeFile(path.join(p, 'library.json'), 'broken');
  const recovered = await openStore(p);
  assert.equal(recovered.recovery, 'backup');
  assert.equal(recovered.read().books.length, 1);
  await fs.writeFile(path.join(p, 'library.backup.json'), 'broken too');
  const bad = await openStore(p);
  assert.equal(bad.recovery, 'unrecoverable');
  await assert.rejects(() => bad.commit(add, 0));
  assert.equal(await fs.readFile(path.join(p, 'library.json'), 'utf8'), 'broken');
});
