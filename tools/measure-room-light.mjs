// Measures how each photographed cavity is lit and writes public/shared/room-light-data.mjs.
// Run after adding or replacing a room photograph: node tools/measure-room-light.mjs
//
// The day photograph shows furniture = reflectance x daylight. DAY_WHITE says how a white book
// would look in the middle of that room by day, so dividing by the day average cancels the
// furniture colour and leaves only the light, for the day and the evening photograph alike.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ROOM_SCENES } from '../public/shared/room-scene.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Scenes are measured in this space, whatever the size of the photograph.
const SCENE_HEIGHT = 941;
const COLUMNS = [1 / 6, 1 / 2, 5 / 6];
const ROWS = [0.88, 0.5, 0.12];
const DAY_WHITE = {
  'reading-room-v1': [200, 178, 150],
  'oak-library': [214, 194, 168],
  'green-library': [196, 183, 157],
  'window-reading': [216, 200, 180],
  'walnut-library': [204, 183, 156],
  'navy-study': [198, 188, 173],
  'annual-niches': [210, 193, 172],
  'annual-divider': [218, 210, 196],
  'annual-lines': [210, 200, 188],
  'annual-panorama': [212, 194, 170],
  'annual-burgundy': [186, 174, 160],
  'annual-teak': [198, 186, 168],
  'annual-cabin': [190, 180, 170],
};
// Strongly coloured furniture reflects hardly any light of the other colours, so the tint read
// from it differs from shelf to shelf by chance. This is the share of that tint to believe; the
// brightness is always kept.
const LOCAL_TINT = { 'annual-burgundy': 0.15, 'annual-teak': 0.5 };
// An open divider has no back wall; the walnut post left of each bay carries its light instead.
const OPEN_BACK = { 'annual-divider': { left: -24, right: -10 } };

function decodePng(buffer) {
  let offset = 8,
    header;
  const data = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset),
      type = buffer.toString('latin1', offset + 4, offset + 8),
      body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') header = body;
    if (type === 'IDAT') data.push(body);
    offset += length + 12;
  }
  const width = header.readUInt32BE(0),
    height = header.readUInt32BE(4),
    channels = { 2: 3, 6: 4 }[header[9]];
  if (header[8] !== 8 || !channels || header[12])
    throw new Error('Expected an 8-bit RGB or RGBA PNG without interlacing');
  const raw = zlib.inflateSync(Buffer.concat(data)),
    stride = width * channels,
    pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i,
        a = i >= channels ? pixels[at - channels] : 0,
        b = y ? pixels[at - stride] : 0,
        c = y && i >= channels ? pixels[at - stride - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c,
          pa = Math.abs(p - a),
          pb = Math.abs(p - b),
          pc = Math.abs(p - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      pixels[at] = raw[y * (stride + 1) + 1 + i] + predicted;
    }
  }
  return { width, height, channels, pixels };
}
const toLinear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const toByte = (v) =>
  Math.round(
    255 *
      Math.max(
        0,
        Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055),
      ),
  );
// The median ignores wood grain, brass and small sun patches.
function region(image, x0, y0, x1, y1) {
  const samples = [[], [], []];
  for (let y = Math.max(0, Math.round(y0)); y < Math.min(image.height, y1); y += 2)
    for (let x = Math.max(0, Math.round(x0)); x < Math.min(image.width, x1); x += 2)
      for (let c = 0; c < 3; c++)
        samples[c].push(image.pixels[(y * image.width + x) * image.channels + c]);
  return samples.map((list) => toLinear(list.sort((a, b) => a - b)[list.length >> 1]));
}
const mean = (colors) =>
  [0, 1, 2].map((c) => colors.reduce((sum, color) => sum + color[c], 0) / colors.length);
const luminance = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722;

function measure(scene, image) {
  return scene.slots.map((slot) => {
    const left = slot.books.x * image.width,
      width = slot.books.width * image.width,
      foot = slot.contactY * image.height,
      scale = image.height / SCENE_HEIGHT,
      tall = Math.min(scene.bookHeight * scale, slot.books.height * image.height),
      open = OPEN_BACK[scene.id];
    return ROWS.flatMap((row) =>
      COLUMNS.map((column) => {
        const y = foot - tall * row,
          x = left + width * column;
        return open
          ? region(
              image,
              left + open.left * scale,
              y - tall * 0.12,
              left + open.right * scale,
              y + tall * 0.12,
            )
          : region(image, x - width / 7, y - tall * 0.12, x + width / 7, y + tall * 0.12);
      }),
    );
  });
}
const result = {};
for (const scene of ROOM_SCENES) {
  const load = async (key) =>
    decodePng(await fs.readFile(path.join(root, 'public', scene.assets[key])));
  const [day, evening] = (await Promise.all([load('light'), load('dark')])).map((image) =>
    measure(scene, image),
  );
  const reference = mean(day.map(mean)),
    dusk = mean(evening.map(mean)),
    white = DAY_WHITE[scene.id].map(toLinear),
    tint = LOCAL_TINT[scene.id] ?? 1,
    total = (color) => color[0] + color[1] + color[2];
  // How much brighter than the surroundings, with only the believable share of the tint.
  const ratio = (color, around, c, power) => {
    const neutral = (total(color) / total(around)) ** power;
    return neutral + ((color[c] / around[c]) ** power - neutral) * tint;
  };
  const encode = (cells, room) => {
    const average = mean(cells);
    return cells
      .map((cell) => {
        // Spines stand at the front of the shelf: they see less of the cavity's own shade than
        // its back wall, and less of the colour bounced around by the furniture.
        const light = white.map(
          (w, c) =>
            w *
            (room[c] / reference[c]) ** 0.85 *
            ratio(average, room, c, 0.85) *
            ratio(cell, average, c, 0.7),
        );
        // Never brighter than a lit page: compress what a lamp right above the shelf would burn.
        const peak = Math.max(...light),
          knee = 0.55,
          limited = peak > knee ? knee + (1 - Math.exp(-(peak - knee) / 0.3)) * 0.25 : peak,
          grey = luminance(light);
        return light
          .map((v) => toByte(((grey + (v - grey) * 0.92) * limited) / peak))
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('');
      })
      .join('');
  };
  result[scene.id] = Object.fromEntries(
    scene.slots.map((slot, i) => [slot.id, [encode(day[i], reference), encode(evening[i], dusk)]]),
  );
}
const lines = Object.entries(result).map(
  ([id, slots]) =>
    `  '${id}': {\n` +
    Object.entries(slots)
      .map(
        ([slot, [day, evening]]) =>
          `    '${slot}': [\n      '${day}',\n      '${evening}',\n    ],`,
      )
      .join('\n') +
    '\n  },',
);
await fs.writeFile(
  path.join(root, 'public/shared/room-light-data.mjs'),
  `// Generated by tools/measure-room-light.mjs from the room photographs. Do not edit by hand.
// Slot -> [day, evening]; nine RGB colours of a white book: three rows from the top of the
// books to the shelf, each from left to right.
export const ROOM_LIGHT = {
${lines.join('\n')}
};
`,
);
if (process.argv.includes('--print'))
  for (const [id, slots] of Object.entries(result))
    for (const [slot, pair] of Object.entries(slots))
      console.log(
        id,
        slot,
        pair.map((s) => [0, 4, 8].map((i) => s.slice(i * 6, i * 6 + 6)).join(' ')).join(' | '),
      );
