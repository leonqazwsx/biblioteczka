import { ROOM_LIGHT } from './room-light-data.mjs';
// Camera of each room photograph, measured from the corners of its cavities in the common
// 1672 x 941 space: the vanishing point and how much an object shrinks towards it over the
// depth of a book. Shade is the direction in which books darken the wall behind them
// (day, evening); a room without a back wall has nothing to darken. Jamb is the frame
// drawn at each end of a shelf front, in pixels: nothing inside the cavity shows past it. Spill
// lets a shadow pass the ends of a shelf that hangs on an open wall.
const camera = (x, y, depth, day, evening = day, { jamb = 0, spill = 0 } = {}) => ({
  x: x / 1672,
  y: y / 941,
  depth,
  shade: day && { day, evening },
  jamb: jamb / 1672,
  spill,
});
const CAMERAS = {
  'reading-room-v1': camera(886, 430, 0.027, [0.7, 0.35], [-0.6, 0.35], { jamb: 16 }),
  'oak-library': camera(937, 475, 0.037, [0.8, 0.3], [0.2, 0.4], { jamb: 7 }),
  'green-library': camera(870, 430, 0.028, [0.8, 0.3], [0.1, 0.7]),
  'window-reading': camera(946, 385, 0.031, [0.1, 0.45], [0.5, 0.4]),
  'walnut-library': camera(900, 475, 0.03, [0.6, 0.4], [0, 0.8]),
  'navy-study': camera(898, 425, 0.032, [0.8, 0.3], [0.2, 0.5]),
  'annual-niches': camera(720, 550, 0.036, [0.5, 0.5], [0.1, 0.7]),
  'annual-divider': camera(919, 440, 0.035, null),
  'annual-lines': camera(965, 505, 0.022, [0.7, 0.5], [0.4, 0.6], { spill: 0.03 }),
  'annual-panorama': camera(893, 380, 0.026, [0.4, 0.5], [0.2, 0.6]),
  'annual-burgundy': camera(844, 460, 0.034, [-0.7, 0.35], [-0.4, 0.6]),
  'annual-teak': camera(829, 433, 0.032, [-0.7, 0.4], [-0.6, 0.2]),
  'annual-cabin': camera(860, 431, 0.046, [-0.7, 0.35], [-0.6, 0.3]),
};
export function roomCamera(id) {
  const value = CAMERAS[id];
  if (!value) throw new Error('Missing room camera: ' + id);
  return value;
}
const channels = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const css = (rgb) => `rgb(${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(' ')})`;

// The photographed light at one place on a shelf, as the colour a white book would have there:
// top, middle and foot of the spine. At is the position along the cavity, 0 to 1.
export function shelfLight(roomId, slotId, lighting, at) {
  const cells = ROOM_LIGHT[roomId]?.[slotId]?.[lighting === 'evening' ? 1 : 0];
  if (!cells) throw new Error('Missing room light: ' + roomId + '/' + slotId);
  const position = Math.max(0, Math.min(2, at * 3 - 0.5)),
    column = Math.min(1, Math.floor(position)),
    mix = position - column;
  return [0, 1, 2].map((row) => {
    const [a, b] = [0, 1].map((i) =>
      channels(cells.slice((row * 3 + column + i) * 6, (row * 3 + column + i + 1) * 6)),
    );
    return a.map((value, i) => value + (b[i] - value) * mix);
  });
}
export function lightColors(light, factor = 1) {
  return light.map((rgb) => css(rgb.map((v) => v * factor)));
}
// The faces of a book that the camera sees besides its spine. Box is the spine in room pixels.
// Side: 1 when the right cover is visible, -1 for the left one. A top is visible only below
// the eye line.
export function bookSolid({ x, y, width, height }, { x: eyeX, y: eyeY, depth }) {
  const right = x + width,
    side = right < eyeX ? 1 : x > eyeX ? -1 : 0,
    edge = side > 0 ? right : x;
  return {
    side,
    reach: side ? Math.abs(eyeX - edge) * depth : 0,
    top: (eyeY - y) * depth,
    foot: (eyeY - (y + height)) * depth,
    shift: [(eyeX - x) * depth, (eyeX - right) * depth],
  };
}
// What the frame of the cavity leaves visible, left and right, as fractions of the room.
export function cavityOpening(slot, { jamb, spill }) {
  return {
    left: slot.front.x + jamb - spill,
    right: slot.front.x + slot.front.width - jamb + spill,
  };
}
// The part of a convex outline between two vertical lines; empty when nothing is left of it.
export function clipBetween(points, left, right) {
  const cut = (outline, inside, edge) =>
    outline.flatMap((point, i) => {
      const next = outline[(i + 1) % outline.length],
        kept = inside(point) ? [point] : [];
      if (inside(point) === inside(next)) return kept;
      const share = (edge - point[0]) / (next[0] - point[0]);
      return [...kept, [edge, point[1] + (next[1] - point[1]) * share]];
    });
  const rest = cut(points, ([x]) => x >= left, left);
  return cut(rest, ([x]) => x <= right, right);
}
// The last book of an unfinished row sometimes rests against its neighbour. Returns the angle
// and the room its foot needs, or null when the row is full, short or the book too thick.
export function restingBook(books, available, gap, seed) {
  if (books.length < 3 || seed % 5 > 2) return null;
  const last = books.at(-1),
    neighbour = books.at(-2);
  if (last.width > last.height * 0.2) return null;
  const angle = 3 + (seed % 7) * 0.45,
    radians = (angle * Math.PI) / 180,
    foot = Math.min(last.height * Math.sin(radians), neighbour.height * Math.tan(radians)),
    used = books.reduce((sum, book) => sum + book.width + gap, 0);
  return used + foot + last.width * 0.6 > available ? null : { angle, foot };
}
