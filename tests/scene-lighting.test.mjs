import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, applyCommand } from '../src/domain.mjs';
import { cavityOpening, roomCamera } from '../public/shared/room-optics.mjs';
import { ROOM_SCENES, fitScene, getRoomScene } from '../public/shared/room-scene.mjs';
import { renderScene } from '../public/wallpaper/scene-renderer.mjs';
class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.style = {
      setProperty(key, value) {
        this[key] = value;
      },
    };
    this.classList = { add() {} };
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  setAttribute(key, value) {
    this[key] = value;
  }
  addEventListener() {}
}
function dom(t) {
  const previous = globalThis.document;
  globalThis.document = {
    body: new Element('body'),
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
  };
  t.after(() => (globalThis.document = previous));
  return new Element('main');
}
test('day choice with dark panel uses one day photograph for the room and every front', (t) => {
  const root = dom(t);
  let state = createInitialState();
  state = applyCommand(state, {
    type: 'updateSettings',
    patch: { theme: 'dark', lighting: 'day' },
  });
  state = applyCommand(state, {
    type: 'addBook',
    draft: { title: 'Próba światła', authors: ['Autor'], shelfId: 'other', status: 'read' },
  });
  renderScene(root, {
    state,
    page: 0,
    width: 1920,
    height: 1080,
    onBook() {},
    onTooltip() {},
    onLeave() {},
  });
  const background = root.children.find((n) => n.className === 'room-background'),
    fronts = root.children.filter((n) => n.className === 'room-front');
  assert.equal(background.src, '/assets/room/day.png');
  assert.ok(fronts.length);
  assert.ok(fronts.every((n) => n.src === background.src));
  assert.equal(document.body.dataset.sceneLighting, 'day');
  const buttons = root.children
    .flatMap((n) => n.children ?? [])
    .filter((n) => n.tagName === 'button');
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0]['aria-label'], 'Próba światła, Autor');
});
test('automatic renderer accepts the local clock value, independent of panel theme', (t) => {
  const root = dom(t),
    state = createInitialState();
  state.settings.lighting = 'auto';
  state.settings.theme = 'dark';
  renderScene(root, {
    state,
    page: 0,
    width: 1920,
    height: 1080,
    date: new Date(2026, 9, 5, 7),
    onBook() {},
    onTooltip() {},
    onLeave() {},
  });
  assert.equal(
    root.children.find((n) => n.className === 'room-background').src,
    '/assets/room/day.png',
  );
  assert.equal(document.body.dataset.sceneLighting, 'day');
});

test('a too-small preview keeps the room photograph behind its resize message', (t) => {
  const root = dom(t),
    state = createInitialState();
  state.settings.lighting = 'day';
  const result = renderScene(root, {
    state,
    page: 0,
    width: 120,
    height: 80,
    onBook() {},
    onTooltip() {},
    onLeave() {},
  });
  assert.equal(
    root.children.find((node) => node.className === 'room-background')?.src,
    '/assets/room/day.png',
  );
  assert.ok(root.children.some((node) => node.className === 'room-error'));
  assert.deepEqual(result.books, []);
});

function shelf(t, room) {
  const root = dom(t);
  let state = createInitialState();
  for (let i = 0; i < 12; i++)
    state = applyCommand(state, {
      type: 'addBook',
      draft: {
        title: 'Tom ' + i,
        authors: ['Autor ' + i],
        shelfId: state.shelves[i % state.shelves.length].id,
        status: 'read',
        pageCount: 200 + i * 40,
      },
    });
  Object.assign(state.settings, { room, lighting: 'day' });
  const callbacks = { onBook() {}, onTooltip() {}, onLeave() {} },
    draw = () => renderScene(root, { state, page: 0, width: 1920, height: 1080, ...callbacks }),
    all = (match, node = root) =>
      (node.children ?? []).flatMap((child) => [
        ...(match(child) ? [child] : []),
        ...all(match, child),
      ]);
  return { state, draw, all, named: (name) => all((node) => node.className === name) };
}
test('books take the measured light of their shelf and follow a change to evening', (t) => {
  const { state, draw, all } = shelf(t, 'green-library');
  draw();
  const books = all((node) => node.tagName === 'button'),
    light = () => books.map((node) => node.style['--light-middle']);
  assert.equal(books.length, 12);
  const day = light();
  assert.ok(day.every((value) => /^rgb\(\d+ \d+ \d+\)$/.test(value)));
  assert.ok(new Set(day).size > 6, 'one flat tone would look pasted on');
  state.settings.lighting = 'evening';
  draw();
  assert.deepEqual(
    all((node) => node.tagName === 'button'),
    books,
    'a change of light must not rebuild the shelf',
  );
  assert.ok(light().every((value, i) => value !== day[i]));
});
test('each book shades the wall behind it, except where a shelf has no wall', (t) => {
  const { draw, named, all } = shelf(t, 'green-library');
  draw();
  const books = all((node) => node.tagName === 'button').map((node) => node.dataset.bookId);
  for (const layer of ['shade-near', 'shade-cast'])
    assert.deepEqual(
      named(layer)
        .flatMap((node) => node.children)
        .map((node) => node.dataset.bookId)
        .sort(),
      [...books].sort(),
    );
  assert.ok(named('book-side').length > 0, 'the covers seen past the spine give books depth');
  assert.ok(named('book-side').every((node) => node['aria-hidden'] === 'true'));
  const open = shelf(t, 'annual-divider');
  open.draw();
  assert.equal(open.named('shelf-shade').length, 0);
});

test('no part of a book shows past the frame of its cavity', (t) => {
  for (const { id, slots } of ROOM_SCENES) {
    const { draw, all, named } = shelf(t, id);
    draw();
    const camera = roomCamera(id),
      fit = fitScene(getRoomScene(id), { width: 1920, height: 1080, iconSpace: 0.2 });
    for (const section of named('room-cavity')) {
      const slot = slots.find((item) => item.id === section.dataset.slotId),
        opening = cavityOpening(slot, camera),
        start = (parseFloat(section.style.left) / 100) * fit.width;
      let x = 0;
      for (const button of all((node) => node.tagName === 'button', section)) {
        x += parseFloat(button.style['--book-foot'] ?? 0);
        for (const name of ['book-side', 'book-top'])
          for (const face of all((node) => node.className === name, button)) {
            const at = start + x + parseFloat(face.style.left),
              points = face.style.clipPath.match(/-?[\d.]+px (?=-?[\d.]+px)/g).map(parseFloat);
            assert.ok(at + Math.min(...points) >= opening.left * fit.width - 0.02, id);
            assert.ok(at + Math.max(...points) <= opening.right * fit.width + 0.02, id);
          }
        x += parseFloat(button.style['--book-width']) + 1;
      }
    }
  }
});
