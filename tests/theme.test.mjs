import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, effectiveTheme } from '../public/shared/theme.mjs';
import { resolveLighting } from '../public/shared/lighting.mjs';
import { createInitialState, validateState } from '../src/domain.mjs';
import { collectionView } from '../public/manager/collection-view.mjs';

test('the system theme follows Windows and explicit themes win', () => {
  assert.deepEqual(THEMES, ['system', 'light', 'dark']);
  assert.equal(effectiveTheme('system', true), 'dark');
  assert.equal(effectiveTheme('system', false), 'light');
  assert.equal(effectiveTheme('light', true), 'light');
  assert.equal(effectiveTheme('dark', false), 'dark');
});

test('new collections follow Windows and older themes stay valid', () => {
  const state = createInitialState();
  assert.equal(state.settings.theme, 'system');
  for (const theme of THEMES)
    assert.equal(
      validateState({ ...state, settings: { ...state.settings, theme } }).settings.theme,
      theme,
    );
  assert.throws(() => validateState({ ...state, settings: { ...state.settings, theme: 'blue' } }));
});

test('room lighting "match theme" uses the effective theme (light where Windows mode is unknown)', () => {
  assert.equal(resolveLighting({ lighting: 'theme', theme: 'dark' }), 'evening');
  assert.equal(resolveLighting({ lighting: 'theme', theme: 'system' }), 'day');
});

test('the panel list can be sorted without changing the wallpaper order', () => {
  const state = createInitialState();
  state.settings.sort = 'manual';
  state.books = [
    { id: 'b', title: 'Zebra', authors: ['A'], shelfId: 'other', order: 0 },
    { id: 'a', title: 'Antek', authors: ['A'], shelfId: 'other', order: 1 },
  ];
  const titles = (view) => view.books.map((b) => b.title);
  assert.deepEqual(titles(collectionView(state, { sort: 'title-asc' })), ['Antek', 'Zebra']);
  assert.deepEqual(titles(collectionView(state)), ['Zebra', 'Antek']);
  assert.equal(state.settings.sort, 'manual');
});
