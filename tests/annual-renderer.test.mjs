import test from 'node:test';
import assert from 'node:assert/strict';
import { importDom } from './helpers/import-dom.mjs';
import { createInitialState } from '../src/domain.mjs';
import { renderScene } from '../public/wallpaper/scene-renderer.mjs';
function setup(t) {
  const { doc, root } = importDom(),
    previous = globalThis.document,
    create = doc.createElement;
  doc.createElement = (tag) => {
    const e = create(tag);
    e.style = {
      setProperty(k, v) {
        this[k] = v;
      },
      removeProperty(k) {
        delete this[k];
      },
    };
    e.listeners = {};
    e.addEventListener = (name, fn) => (e.listeners[name] = fn);
    e.getBoundingClientRect = () => ({ right: 50, top: 50 });
    return e;
  };
  doc.createElementNS = (_, tag) => doc.createElement(tag);
  doc.body = doc.createElement('body');
  root.style = {};
  globalThis.document = doc;
  t.after(() => (globalThis.document = previous));
  return root;
}
function nodes(root, cls) {
  const found = [];
  function walk(n) {
    if (n.className.split(' ').includes(cls)) found.push(n);
    for (const child of n.children) walk(child);
  }
  walk(root);
  return found;
}
function state() {
  const s = createInitialState();
  s.settings.room = 'annual-niches';
  s.settings.grouping = 'months';
  s.settings.readingYear = 2026;
  s.books = [
    {
      id: 'a',
      title: 'Solaris',
      authors: ['Stanisław Lem'],
      readDate: '2026-02-10',
      shelfId: 'fantasy',
      order: 0,
    },
  ];
  return s;
}
test('annual scene renders the real book and accessible months without visual month plaques', (t) => {
  const root = setup(t),
    s = state();
  let selected;
  const callbacks = { onBook: (b) => (selected = b), onTooltip() {}, onLeave() {} };
  const r = renderScene(root, { state: s, page: 0, width: 1920, height: 1080, ...callbacks });
  assert.equal(nodes(root, 'room-cavity').length, 12);
  assert.equal(nodes(root, 'cavity-label').length, 0);
  assert.equal(r.books[0].id, 'a');
  assert.equal(nodes(root, 'room-cavity')[1].getAttribute('aria-label'), 'Luty');
  const button = nodes(root, 'book')[0];
  button.listeners.click();
  assert.equal(selected.id, 'a');
  assert.equal(button.getAttribute('aria-describedby'), 'tooltip');
});
test('nonstandard desktop fills exposed room edges and updates their lighting with the photo', (t) => {
  const root = setup(t),
    s = state(),
    callbacks = { onBook() {}, onTooltip() {}, onLeave() {} };
  renderScene(root, { state: s, page: 0, width: 5120, height: 1440, ...callbacks });
  const fragments = nodes(root, 'room-extension');
  assert.ok(fragments.length > 0);
  assert.ok(fragments.flatMap((n) => n.children).every((img) => img.src.endsWith('-day.png')));
  s.settings.theme = 'dark';
  renderScene(root, { state: s, page: 0, width: 5120, height: 1440, ...callbacks });
  assert.ok(
    nodes(root, 'room-extension')
      .flatMap((n) => n.children)
      .every((img) => img.src.endsWith('-night.png')),
  );
});
test('a taller desktop never repeats the furniture of a room, only its plain ceiling or wall', (t) => {
  const root = setup(t),
    s = state(),
    callbacks = { onBook() {}, onTooltip() {}, onLeave() {} };
  for (const room of ['annual-burgundy', 'annual-teak', 'annual-cabin'])
    for (const [width, height, iconSpace] of [
      [1920, 1200, 0.2],
      [1600, 1200, 0.3],
    ]) {
      Object.assign(s.settings, { room, iconSpace });
      s.revision = (s.revision ?? 0) + 1;
      renderScene(root, { state: s, page: 0, width, height, ...callbacks });
      const top = parseFloat(root.style.top),
        strips = nodes(root, 'room-extension').filter((n) => parseFloat(n.style.top) < 0);
      assert.ok(top > 0, room + ' stands on the bottom edge');
      assert.ok(strips.length > 0);
      let covered = false,
        edge = top;
      for (const strip of strips.toReversed()) {
        assert.ok(Math.abs(parseFloat(strip.style.top) + top) < 0.01);
        assert.ok(Math.abs(parseFloat(strip.style.height) - top) < 0.01);
        const image = strip.children[0].style,
          start = parseFloat(image.top),
          whole = parseFloat(strip.style.width) >= width - 0.01 || room === 'annual-teak',
          lower = whole ? edge : top;
        assert.ok(
          (lower - Math.max(0, start)) / parseFloat(image.height) <= 0.035,
          room + ' shows more than its plain ceiling or wall',
        );
        if (whole) edge = start;
        covered ||= whole && start <= 0;
      }
      assert.ok(covered, room + ' leaves a gap at the top');
      const below = nodes(root, 'room-extension').filter(
        (n) =>
          parseFloat(n.style.top) + parseFloat(n.style.height) >
          parseFloat(root.style.height) + 0.01,
      );
      assert.equal(below.length, 0, room + ' repeats its floor');
    }
});
