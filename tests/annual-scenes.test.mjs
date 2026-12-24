import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { ANNUAL_SCENES } from '../public/shared/annual-scenes.mjs';
import { ROOM_SCENES, fitScene, validateScene } from '../public/shared/room-scene.mjs';

test('selected concepts retain their numbers and every annual room has twelve monthly positions and both assets', async () => {
  assert.deepEqual(
    ANNUAL_SCENES.map((s) => [s.id, s.conceptNumber]),
    [
      ['annual-niches', 1],
      ['annual-divider', 4],
      ['annual-lines', 5],
      ['annual-panorama', 6],
      ['annual-burgundy', null],
      ['annual-teak', null],
      ['annual-cabin', null],
    ],
  );
  for (const scene of ANNUAL_SCENES) {
    assert.equal(scene.annual, true);
    assert.equal(scene.name.startsWith(scene.conceptNumber + ' · '), scene.conceptNumber !== null);
    assert.ok(!scene.name.includes('null'));
    assert.equal(scene.slots.length, 12);
    assert.equal(
      ROOM_SCENES.find((s) => s.id === scene.id),
      scene,
    );
    validateScene(scene);
    const dimensions = [];
    for (const asset of Object.values(scene.assets)) {
      const b = await fs.readFile(new URL('../public' + asset, import.meta.url));
      assert.equal(b.subarray(1, 4).toString(), 'PNG');
      dimensions.push([b.readUInt32BE(16), b.readUInt32BE(20)]);
    }
    const enlarged = ['annual-burgundy', 'annual-teak', 'annual-cabin'].includes(scene.id);
    assert.deepEqual(dimensions[0], enlarged ? [2560, 1440] : [1672, 941], scene.id);
    assert.deepEqual(dimensions[1], dimensions[0]);
  }
});
test('every annual month remains visible and outside the requested icon area across desktop ratios', () => {
  for (const scene of ANNUAL_SCENES)
    for (const [width, height] of [
      [1366, 768],
      [1920, 1080],
      [1920, 1200],
      [1600, 1200],
      [3440, 1440],
      [5120, 1440],
    ])
      for (const iconSpace of [0.2, 0.3]) {
        const fit = fitScene(scene, { width, height, iconSpace });
        assert.ok(Math.abs(fit.width / fit.height - scene.aspectRatio) < 1e-9);
        for (const s of scene.slots) {
          assert.ok(
            fit.x + s.books.x * fit.width >= width * iconSpace - 0.001,
            scene.id + ' left margin',
          );
          assert.ok(
            (s.front.y + s.front.height) * fit.height + 24 <= height + 0.001,
            scene.id + ' month below screen',
          );
          assert.ok(fit.x + (s.books.x + s.books.width) * fit.width <= width + 0.001);
          assert.ok(s.books.height * fit.height >= 48);
        }
      }
});
// Inner shelf ends and front edges read from both photographs of each room.
const MEASURED = {
  'annual-burgundy': {
    columns: [
      [398, 672],
      [700, 974],
      [1002, 1277],
      [1304, 1579],
    ],
    fronts: [305, 471, 638],
  },
  'annual-teak': {
    columns: [
      [433, 692],
      [706, 966],
      [987, 1246],
      [1259, 1519],
    ],
    fronts: [273, 467, 659],
  },
  'annual-cabin': {
    columns: [
      [377, 669],
      [690, 982],
      [1002, 1295],
    ],
    fronts: [212, 358, 505, 654],
  },
};
test('generated rooms keep books between the photographed uprights, in reading order and apart', () => {
  for (const [id, { columns, fronts }] of Object.entries(MEASURED)) {
    const scene = ROOM_SCENES.find((s) => s.id === id);
    assert.equal(columns.length * fronts.length, 12);
    for (const [i, slot] of scene.slots.entries()) {
      const [left, right] = columns[i % columns.length],
        row = Math.floor(i / columns.length),
        end = (slot.books.x + slot.books.width) * 1672;
      assert.ok(Math.abs(slot.books.x * 1672 - left) < 1e-8, slot.id + ' left end');
      assert.ok(end <= right + 1e-8, slot.id + ' right end');
      assert.ok(Math.abs(slot.front.y * 941 - fronts[row]) < 1e-8, slot.id + ' front edge');
      const above = scene.slots[i - columns.length];
      if (above)
        assert.ok(slot.books.y > above.front.y + above.front.height, slot.id + ' overlaps above');
    }
  }
});
test('books in the burgundy library stop before the armchair', () => {
  const slot = ROOM_SCENES.find((s) => s.id === 'annual-burgundy').slots.at(-1);
  assert.ok((slot.books.x + slot.books.width) * 1672 <= 1482);
  assert.ok(slot.books.width * 1672 >= 170);
});
test('rooms with furniture on the floor stand on the bottom edge and grow only at the top', () => {
  for (const scene of ANNUAL_SCENES)
    for (const [width, height] of [
      [1920, 1080],
      [1920, 1200],
      [1500, 1000],
      [1600, 1200],
      [3440, 1440],
    ]) {
      const fit = fitScene(scene, { width, height, iconSpace: 0.2 }),
        short = height - fit.height;
      assert.equal(fit.y, scene.id in MEASURED ? Math.max(0, short) : 0, scene.id);
      for (const s of scene.slots)
        assert.ok(fit.y + (s.front.y + s.front.height) * fit.height + 24 <= height + 0.001);
    }
});
