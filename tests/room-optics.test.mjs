import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_SCENES } from '../public/shared/room-scene.mjs';
import { ROOM_LIGHT } from '../public/shared/room-light-data.mjs';
import {
  bookSolid,
  cavityOpening,
  clipBetween,
  lightColors,
  restingBook,
  roomCamera,
  shelfLight,
} from '../public/shared/room-optics.mjs';

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

test('every shelf of every room has a camera and measured light for day and evening', () => {
  for (const scene of ROOM_SCENES) {
    const camera = roomCamera(scene.id);
    assert.ok(camera.x > 0 && camera.x < 1 && camera.y > 0 && camera.y < 1, scene.id);
    assert.deepEqual(
      Object.keys(ROOM_LIGHT[scene.id]).sort(),
      scene.slots.map((slot) => slot.id).sort(),
      scene.id,
    );
    for (const slot of scene.slots)
      for (const lighting of ['day', 'evening'])
        for (const at of [0, 0.5, 1])
          for (const rgb of shelfLight(scene.id, slot.id, lighting, at)) {
            assert.equal(rgb.length, 3);
            // Books neither glow nor vanish in the dark.
            assert.ok(rgb.every((v) => v >= 0 && v <= 255));
            const light = luminance(rgb);
            assert.ok(light > 50 && light <= 245, [scene.id, slot.id, lighting, light].join(' '));
          }
  }
});
test('unknown rooms and shelves are reported instead of drawn without light', () => {
  assert.throws(() => roomCamera('missing'), /Missing room camera/);
  assert.throws(() => shelfLight('oak-library', 'missing', 'day', 0), /Missing room light/);
});
test('light changes evenly along the shelf and scales with the tone of a volume', () => {
  const [scene] = ROOM_SCENES,
    slot = scene.slots[0].id;
  const [left] = shelfLight(scene.id, slot, 'day', 1 / 6),
    [between] = shelfLight(scene.id, slot, 'day', 1 / 3),
    [middle] = shelfLight(scene.id, slot, 'day', 1 / 2);
  between.forEach((v, i) => assert.ok(Math.abs(v - (left[i] + middle[i]) / 2) < 1e-6));
  assert.deepEqual(lightColors([[100, 200, 250]], 0.5), ['rgb(50 100 125)']);
  assert.deepEqual(lightColors([[100, 200, 250]], 2), ['rgb(200 255 255)']);
});
test('covers and page blocks recede towards the vanishing point', () => {
  const camera = { x: 0.5, y: 0.5, depth: 0.03 },
    solid = (x, y) => bookSolid({ x, y, width: 0.02, height: 0.1 }, camera);
  assert.equal(solid(0.1, 0.2).side, 1);
  assert.equal(solid(0.8, 0.2).side, -1);
  assert.deepEqual([solid(0.49, 0.2).side, solid(0.49, 0.2).reach], [0, 0]);
  assert.ok(solid(0.1, 0.2).reach > solid(0.3, 0.2).reach);
  assert.ok(solid(0.1, 0.2).top > 0, 'above the eye line the page block stays hidden');
  assert.ok(solid(0.1, 0.7).top < 0, 'below the eye line it is seen from above');
});
test('the frame of a cavity bounds what is visible behind it', () => {
  const slot = { front: { x: 0.2, width: 0.3 } };
  const framed = cavityOpening(slot, { jamb: 0.01, spill: 0 }),
    open = cavityOpening(slot, { jamb: 0, spill: 0.03 });
  assert.ok(Math.abs(framed.left - 0.21) < 1e-9 && Math.abs(framed.right - 0.49) < 1e-9);
  assert.ok(Math.abs(open.left - 0.17) < 1e-9 && Math.abs(open.right - 0.53) < 1e-9);
});
test('a face of a book is cut exactly at the frame of its cavity', () => {
  const face = [
    [0, 0],
    [-10, 5],
    [-10, 95],
    [0, 100],
  ];
  assert.deepEqual(clipBetween(face, -20, 20), face);
  assert.deepEqual(clipBetween(face, -4, 20), [
    [0, 0],
    [-4, 2],
    [-4, 98],
    [0, 100],
  ]);
  assert.deepEqual(clipBetween(face, 1, 20), []);
});
test('only a thin last book with free room beside it leans, and never past the shelf', () => {
  const row = (count, width = 12) => Array.from({ length: count }, () => ({ width, height: 100 }));
  assert.equal(restingBook(row(2), 1000, 1, 0), null, 'too few books to hold it');
  assert.equal(restingBook(row(5), 66, 1, 0), null, 'a full row has no room');
  assert.equal(restingBook(row(5, 30), 1000, 1, 0), null, 'a thick book stands by itself');
  assert.equal(restingBook(row(5), 1000, 1, 3), null, 'some rows simply end upright');
  for (let seed = 0; seed < 40; seed++) {
    const rest = restingBook(row(5), 100, 1, seed);
    if (!rest) continue;
    assert.ok(rest.angle >= 3 && rest.angle < 6);
    const radians = (rest.angle * Math.PI) / 180,
      topLeft = rest.foot - 100 * Math.sin(radians),
      right = 5 * 13 + rest.foot;
    assert.ok(topLeft >= -1e-9, 'the book rests on its neighbour, not inside it');
    assert.ok(right <= 100);
  }
});
