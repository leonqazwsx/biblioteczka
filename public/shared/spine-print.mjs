import { contrastRatio, seed } from './spines.mjs';
// Prints the spine of a book from its cover: the jacket colour runs over from the cover's left
// edge, the lettering takes a colour of the cover, and the typography follows the author, so
// that volumes of one series look related. Light and binding shape are added later by CSS.
const FACES = [
  { font: 'ShelfLiterata', weight: 600 },
  { font: '"Segoe UI"', weight: 700, caps: true, spacing: 0.06 },
  { font: 'Georgia', weight: 400 },
  { font: '"Franklin Gothic Medium", "Arial Narrow"', weight: 400, caps: true, spacing: 0.04 },
  { font: '"Palatino Linotype", Georgia', weight: 700 },
  { font: 'Bahnschrift, "Segoe UI"', weight: 600, spacing: 0.02 },
  { font: 'Constantia, Georgia', weight: 400, caps: true, spacing: 0.08 },
  { font: 'Cambria, Georgia', weight: 700 },
];
const SAMPLE = { width: 40, height: 60 };
const hex = (rgb) =>
  '#' +
  rgb
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const rgbOf = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const mix = (a, b, amount) => a.map((v, i) => v + (b[i] - v) * amount);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Colours of a cover, from a tiny RGBA copy: the average and spread of the edge that wraps
// around the spine, and the distinct colours by area.
export function coverColors(data, width, height) {
  const pixel = (x, y) => [0, 1, 2].map((c) => data[(y * width + x) * 4 + c]);
  const edge = [];
  for (let y = Math.round(height * 0.05); y < height * 0.95; y++)
    for (let x = 1; x < Math.max(3, width * 0.1); x++) edge.push(pixel(x, y));
  const average = [0, 1, 2].map((c) => edge.reduce((sum, p) => sum + p[c], 0) / edge.length),
    spread = edge.reduce((sum, p) => sum + distance(p, average), 0) / edge.length;
  const buckets = new Map();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = pixel(x, y),
        key = p.map((v) => v >> 5).join();
      const bucket = buckets.get(key) ?? { count: 0, sum: [0, 0, 0] };
      bucket.count++;
      p.forEach((v, c) => (bucket.sum[c] += v));
      buckets.set(key, bucket);
    }
  const colors = [];
  for (const { count, sum } of [...buckets.values()].sort((a, b) => b.count - a.count)) {
    const color = sum.map((v) => v / count);
    if (count < width * height * 0.004) break;
    if (colors.every((known) => distance(known, color) > 48)) colors.push(color);
    if (colors.length === 8) break;
  }
  return { edge: average, spread, colors };
}
// Lettering: the most vivid cover colour that stays readable on every part of the ground,
// otherwise ivory or near-black, whichever stands out more.
export function letterColor(grounds, colors) {
  const shades = grounds.map(hex),
    contrast = (color) => Math.min(...shades.map((shade) => contrastRatio(shade, color))),
    vivid = (c) => Math.max(...c) - Math.min(...c);
  const candidate = colors
    .filter((color) => contrast(hex(color)) >= 4.5)
    .sort((a, b) => vivid(b) - vivid(a))[0];
  if (candidate) return hex(candidate);
  return contrast('#f4ecd8') >= contrast('#1d1916') ? '#f4ecd8' : '#1d1916';
}
// A spine carries the main title, not the subtitle.
export function spineTitle(title) {
  const quoted = title.match(/^["„”“«»]([^"„”“«»]{3,})["”“«»]/)?.[1];
  if (quoted) return quoted.trim();
  const clean = title.replace(/^["'„”“«»]+|["'„”“«»]+$/g, '').trim(),
    main = clean.split(/\s*(?:[:;(]|\.\s|\s[–—-]\s)/)[0].trim();
  return (main.length >= 3 ? main : clean).replace(/["„”“«»]+$/, '');
}
export function spineAuthor(authors) {
  const first = (authors[0] ?? '').trim();
  return first.length <= 18 ? first : (first.split(/\s+/).at(-1) ?? first);
}
export function printDesign(book, visual) {
  const author = seed(book.authors.join('|')),
    own = seed(book.title);
  return {
    face: FACES[author % FACES.length],
    // Continental books are often lettered upwards, English ones downwards.
    upwards: (author >>> 4) % 4 === 0,
    layout: ['plain', 'plain', 'rules', 'panel', 'picture', 'plain'][(author >>> 7) % 6],
    authorFirst: (author >>> 10) % 3 !== 0,
    mark: [0, 1, 2, 3, null, null][author % 6],
    creases: visual.material === 'paper' && visual.width >= 40 ? 1 + (own % 3) : 0,
    grain: own,
  };
}
// One line as large as the spine allows; a long title becomes two smaller lines and only then
// loses its last words.
function fitTitle(measure, text, { length, thickness, height }) {
  const single = Math.min(thickness * 0.55, height * 0.115),
    double = Math.min(thickness * 0.36, height * 0.09),
    smallest = Math.min(thickness * 0.27, height * 0.07),
    sizeFor = (lines, limit) =>
      Math.min(limit, (limit * length) / Math.max(1, ...lines.map((line) => measure(line, limit)))),
    words = text.split(/\s+/);
  let best = { size: sizeFor([text], single), lines: [text] };
  if (best.size < double)
    for (let i = 1; i < words.length; i++) {
      const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')],
        size = sizeFor(lines, double);
      if (size > best.size) best = { size, lines };
    }
  if (best.size >= smallest || words.length < 3) return { ...best, cut: false };
  let count = words.length - 1;
  while (count > 2 && measure(words.slice(0, count).join(' ') + '…', smallest) > length * 1.9)
    count--;
  const { size, lines } = fitTitle(measure, words.slice(0, count).join(' '), {
    length,
    thickness,
    height,
  });
  return { size, lines: [...lines.slice(0, -1), lines.at(-1) + '…'], cut: true };
}
function mark(ctx, kind, x, y, size) {
  ctx.beginPath();
  if (kind === 0) ctx.arc(x, y, size * 0.42, 0, Math.PI * 2);
  else if (kind === 1) ctx.rect(x - size * 0.4, y - size * 0.4, size * 0.8, size * 0.8);
  else if (kind === 2) {
    ctx.moveTo(x, y - size * 0.5);
    ctx.lineTo(x + size * 0.45, y);
    ctx.lineTo(x, y + size * 0.5);
    ctx.lineTo(x - size * 0.45, y);
    ctx.closePath();
  } else {
    for (const row of [-0.3, 0, 0.3])
      ctx.rect(x - size * 0.45, y + row * size - 0.05 * size, size * 0.9, size * 0.12);
  }
  ctx.fill();
}
// Draws the spine and returns its ground colour; the same colour covers the back of the book.
export function printSpine(canvas, { book, visual, cover = null }) {
  const ctx = canvas.getContext('2d'),
    { width: w, height: h } = canvas,
    design = printDesign(book, visual);
  let base = rgbOf(visual.palette[0]),
    colors = visual.palette.slice(1).map(rgbOf),
    busy = false;
  ctx.imageSmoothingQuality = 'high';
  if (cover) {
    const small = canvas.ownerDocument.createElement('canvas');
    Object.assign(small, SAMPLE);
    const sample = small.getContext('2d', { willReadFrequently: true });
    sample.imageSmoothingQuality = 'high';
    sample.drawImage(cover, 0, 0, small.width, small.height);
    const found = coverColors(
      sample.getImageData(0, 0, small.width, small.height).data,
      small.width,
      small.height,
    );
    base = found.edge;
    colors = found.colors;
    busy = found.spread > 14;
  }
  ctx.fillStyle = hex(base);
  ctx.fillRect(0, 0, w, h);
  if (cover && busy) {
    // Artwork that reaches the edge of the cover continues around the binding.
    ctx.save();
    ctx.filter = `blur(${w * 0.05}px)`;
    ctx.globalAlpha = 0.55;
    ctx.drawImage(
      cover,
      cover.naturalWidth * 0.015,
      0,
      cover.naturalWidth * 0.1,
      cover.naturalHeight,
      -w * 0.1,
      -h * 0.02,
      w * 1.2,
      h * 1.04,
    );
    ctx.restore();
  }
  // Compare the lettering with what is really printed under it, top to bottom, and calm the
  // artwork down until the letters stand out everywhere.
  let ink;
  for (let pass = 0; pass < 4; pass++) {
    const grounds = [0.15, 0.3, 0.5, 0.7, 0.85].map((at) => [
      ...ctx.getImageData(w >> 1, Math.round(h * at), 1, 1).data.slice(0, 3),
    ]);
    ink = letterColor(grounds, colors);
    if (Math.min(...grounds.map((ground) => contrastRatio(hex(ground), ink))) >= 3.6) break;
    ctx.fillStyle = hex(base);
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  const accent = hex(
      colors.find((c) => distance(c, base) > 70 && contrastRatio(hex(c), hex(base)) > 1.5) ??
        mix(base, rgbOf(ink), 0.5),
    ),
    margin = Math.max(Math.min(w * 0.28, h * 0.05), h * 0.035);
  let from = margin,
    to = h - margin;
  if (design.layout === 'rules') {
    ctx.fillStyle = accent;
    const line = Math.max(1, h * 0.006);
    for (const y of [0.045, 0.062, 0.2, 0.8, 0.938, 0.955])
      ctx.fillRect(0, h * y - line / 2, w, line);
    from = h * 0.075;
    to = h * 0.925;
  } else if (design.layout === 'panel') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, h * 0.17, w, h * 0.5);
  } else if (design.layout === 'picture' && cover) {
    const height = Math.min(h * 0.3, w * 1.15),
      ratio = height / w,
      crop = Math.min(cover.naturalHeight * 0.6, cover.naturalWidth * ratio);
    ctx.drawImage(
      cover,
      (cover.naturalWidth - crop / ratio) / 2,
      (cover.naturalHeight - crop) * 0.55,
      crop / ratio,
      crop,
      0,
      h * 0.035,
      w,
      height,
    );
    from = h * 0.035 + height + w * 0.2;
  }
  const { face, upwards } = design,
    markSize = design.mark === null ? 0 : Math.min(w * 0.24, h * 0.035);
  if (markSize) to -= markSize * 1.6;
  const setFont = (size, weight = face.weight) => {
    ctx.font = `${weight} ${size}px ${face.font}, Georgia, serif`;
    ctx.letterSpacing = (face.spacing ?? 0) * size + 'px';
  };
  const cased = (text) => (face.caps ? text.toLocaleUpperCase('pl') : text);
  const write = (lines, size, start, end, align, color, weight) => {
    // The line runs along the spine; its own axis is centred on the binding.
    ctx.save();
    ctx.translate(w / 2, upwards ? end : start);
    ctx.rotate(upwards ? -Math.PI / 2 : Math.PI / 2);
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    setFont(size, weight);
    const x = align === 'center' ? (end - start) / 2 : align === 'right' ? end - start : 0;
    lines.forEach((line, i) =>
      ctx.fillText(line, x, (i - (lines.length - 1) / 2) * size * 1.08 + size * 0.04),
    );
    ctx.restore();
  };
  const author = cased(spineAuthor(book.authors)),
    title = cased(spineTitle(book.title)),
    whole = to - from,
    panel = design.layout === 'panel';
  let titleFrom = from,
    titleTo = to;
  const measure = (text, size, weight) => {
    setFont(size, weight);
    return ctx.measureText(text).width;
  };
  const atTop = !panel && design.authorFirst,
    gap = Math.min(w * 0.45, h * 0.06),
    fit = (length) => fitTitle(measure, title, { length, thickness: w, height: h });
  let fitted;
  if (panel) {
    titleFrom = h * 0.19;
    titleTo = h * 0.65;
    from = h * 0.7;
  }
  if (author) {
    const share = panel ? to - from : whole * 0.36,
      limit = Math.min(w * 0.34, h * 0.062),
      natural = measure(author, limit, 400),
      size = Math.min(limit, (limit * share) / Math.max(1, natural)),
      length = Math.min(share, natural);
    const rest = panel ? titleTo - titleFrom : whole - length - gap,
      together = fit(rest);
    // A spine too crowded for both names the book, not the author.
    if (size > limit * 0.6 && !(together.cut && !panel)) {
      fitted = together;
      if (atTop) titleFrom = from + length + gap;
      else if (!panel) titleTo = to - length - gap;
      const [start, end] = atTop ? [from, from + length] : [to - length, to];
      write([author], size, start, end, 'center', ink, 400);
    }
  }
  fitted ??= fit(titleTo - titleFrom);
  const titleInk = panel ? letterColor([rgbOf(accent)], [base, ...colors]) : ink;
  write(fitted.lines, fitted.size, titleFrom, titleTo, 'center', titleInk, face.weight);
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.75;
  if (markSize) mark(ctx, design.mark, w / 2, h - margin - markSize / 2, markSize);
  ctx.globalAlpha = 1;
  wear(ctx, w, h, design);
  return hex(base);
}
// Handled books are never perfectly even: soft mottling, rubbed ends, creases in a paperback.
function wear(ctx, w, h, { creases, grain }) {
  let state = grain || 1;
  const random = () => {
    state =
      Math.imul(state ^ (state >>> 15), 2246822519) ^ Math.imul(state ^ (state >>> 13), 3266489917);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
  ctx.save();
  ctx.filter = `blur(${Math.max(1, w * 0.12)}px)`;
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle =
      i % 2 ? `rgb(255 246 228 / ${random() * 0.05})` : `rgb(20 14 8 / ${random() * 0.06})`;
    const y = random() * h;
    ctx.beginPath();
    ctx.ellipse(random() * w, y, w * (0.2 + random() * 0.5), h * (0.02 + random() * 0.09), 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  const ends = ctx.createLinearGradient(0, 0, 0, h);
  ends.addColorStop(0, 'rgb(255 244 222 / .22)');
  ends.addColorStop(0.012, 'rgb(255 244 222 / 0)');
  ends.addColorStop(0.985, 'rgb(30 20 10 / 0)');
  ends.addColorStop(1, 'rgb(30 20 10 / .25)');
  ctx.fillStyle = ends;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < creases; i++) {
    const x = w * (0.22 + random() * 0.56);
    ctx.fillStyle = 'rgb(255 250 238 / .13)';
    ctx.fillRect(x, h * 0.01, Math.max(1, w * 0.018), h * 0.98);
    ctx.fillStyle = 'rgb(20 14 8 / .12)';
    ctx.fillRect(x + w * 0.022, h * 0.01, Math.max(1, w * 0.018), h * 0.98);
  }
}
