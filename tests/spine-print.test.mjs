import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, makeSpine } from '../public/shared/spines.mjs';
import {
  coverColors,
  letterColor,
  printDesign,
  spineAuthor,
  spineTitle,
} from '../public/shared/spine-print.mjs';

function picture(width, height, color) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) data.set([...color(x, y), 255], (y * width + x) * 4);
  return data;
}
test('the jacket colour comes from the edge of the cover that wraps around the spine', () => {
  const data = picture(40, 60, (x) => (x < 8 ? [30, 60, 120] : [220, 40, 30])),
    { edge, spread, colors } = coverColors(data, 40, 60);
  assert.deepEqual(edge, [30, 60, 120]);
  assert.equal(spread, 0);
  assert.deepEqual(colors, [
    [220, 40, 30],
    [30, 60, 120],
  ]);
});
test('artwork reaching the edge of the cover is recognised as a busy ground', () => {
  const data = picture(40, 60, (x, y) => (y % 2 ? [240, 240, 240] : [10, 10, 10]));
  assert.ok(coverColors(data, 40, 60).spread > 14);
});
test('lettering is readable on every part of the ground, with or without cover colours', () => {
  const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
  const grounds = [
    [[20, 40, 60]],
    [[230, 220, 200]],
    [
      [30, 20, 20],
      [70, 40, 30],
    ],
  ];
  for (const ground of grounds)
    for (const colors of [
      [],
      [
        [240, 200, 60],
        [60, 10, 90],
      ],
    ])
      for (const shade of ground)
        assert.ok(contrastRatio(hex(shade), letterColor(ground, colors)) >= 4.5);
  assert.equal(letterColor([[20, 40, 60]], [[240, 200, 60]]), '#f0c83c');
});
test('a spine carries the main title and a short author', () => {
  assert.equal(spineTitle('Sapiens. Od zwierząt do bogów'), 'Sapiens');
  assert.equal(spineTitle('Odwaga bycia nielubianym : długi podtytuł'), 'Odwaga bycia nielubianym');
  assert.equal(spineTitle('„Quo vadis” powieść z czasów Nerona'), 'Quo vadis');
  assert.equal(spineTitle('It: powieść'), 'It: powieść');
  assert.equal(spineTitle('Rok 1984'), 'Rok 1984');
  assert.equal(spineAuthor(['George Orwell', 'Ktoś Inny']), 'George Orwell');
  assert.equal(spineAuthor(['Gabriel García Márquez']), 'Márquez');
  assert.equal(spineAuthor([]), '');
});
test('typography is stable and shared by the volumes of one author', () => {
  const book = (title) => ({ title, authors: ['Frank Herbert'], pageCount: 400 }),
    design = (title) => printDesign(book(title), makeSpine(book(title)));
  assert.deepEqual(design('Diuna'), design('Diuna'));
  for (const key of ['face', 'upwards', 'layout', 'authorFirst', 'mark'])
    assert.deepEqual(design('Diuna')[key], design('Dzieci Diuny')[key]);
});
