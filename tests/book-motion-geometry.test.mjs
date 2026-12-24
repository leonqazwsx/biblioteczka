import test from 'node:test';
import assert from 'node:assert/strict';
const { bookMotionGeometry } = await import('../public/wallpaper/book-motion-geometry.mjs').catch(
  () => ({}),
);
const base = {
  rect: { left: 400, top: 385, width: 18, height: 70 },
  coverRatio: 0.65,
  width: 1280,
  height: 720,
};
function geometry(options = {}) {
  assert.equal(typeof bookMotionGeometry, 'function');
  return bookMotionGeometry({ ...base, ...options });
}
test('foreground book doubles actual model height and preserves source spine thickness', () => {
  const g = geometry();
  assert.equal(g.scale, 2);
  assert.equal(g.height, 70);
  assert.equal(g.width, 45.5);
  assert.equal(g.depth, 18);
  assert.match(g.start.transform, /rotateY\(90deg\).*scale3d\(0.5,0.5,0.5\)/);
  assert.match(g.pull.transform, /rotateY\(90deg\)/);
  assert.match(g.end.transform, /rotateY\(-14deg\).*scale3d\(1,1,1\)/);
});
test('foreground bounds reserve icons and fit the top and right edge including perspective', () => {
  for (const rect of [
    { left: 5, top: 3, width: 25, height: 110 },
    { left: 1240, top: 2, width: 30, height: 100 },
    { left: 1200, top: 610, width: 35, height: 100 },
  ]) {
    const g = geometry({ rect });
    assert.ok(g.end.x >= 1280 * 0.2 + 16 - 1e-8);
    assert.ok(g.end.y >= 72 - 1e-8);
    assert.ok(g.end.x + g.end.width <= 1256 + 1e-8);
    assert.ok(g.end.y + g.end.height <= 620 + 1e-8);
  }
});
test('small wide and tall viewports cap enlargement only as needed without clipping', () => {
  for (const [width, height, ratio] of [
    [360, 220, 0.7],
    [220, 720, 1.4],
    [3440, 1440, 0.6],
    [1280, 180, 0.5],
  ]) {
    const g = geometry({ width, height, coverRatio: ratio });
    assert.ok(g.scale > 0 && g.scale <= 2);
    assert.ok(g.end.x >= 0 && g.end.y >= 0);
    assert.ok(g.end.x + g.end.width <= width + 1e-8);
    assert.ok(g.end.y + g.end.height <= height + 1e-8);
    assert.ok(
      Object.values(g.end)
        .filter((x) => typeof x === 'number')
        .every(Number.isFinite),
    );
  }
});
test('wider icon reserve affects only foreground positioning, not source geometry', () => {
  const a = geometry({ rect: { ...base.rect, left: 20 }, iconSpace: 0.3 });
  assert.ok(a.end.x >= 1280 * 0.3 + 16 - 1e-8);
  assert.match(a.start.transform, /translate\(29px,350px\)/);
  assert.equal(a.depth, base.rect.width);
});
test('invalid geometry is rejected before creating an animation', () => {
  for (const options of [
    { width: 0 },
    { height: NaN },
    { coverRatio: 0 },
    { coverRatio: Infinity },
    { iconSpace: -1 },
    { rect: { ...base.rect, width: 0 } },
    { rect: { ...base.rect, height: -1 } },
    { rect: { ...base.rect, left: NaN } },
  ])
    assert.throws(() => geometry(options));
});
test('cover model is laid out at final resolution and only downscaled during animation', () => {
  const g = geometry();
  assert.equal(g.rasterScale, 2);
  assert.deepEqual(g.model, { width: 91, height: 140, depth: 36 });
  for (const frame of [g.start, g.pull, g.end]) {
    const scale = Number(frame.transform.match(/scale(?:3d)?\(([^,)]+)(?:,[^)]+)?\)/)[1]);
    assert.ok(scale > 0 && scale <= 1);
  }
  assert.match(g.start.transform, /scale3d\(0.5,0.5,0.5\)/);
  assert.match(g.end.transform, /scale3d\(1,1,1\)/);
  assert.equal(g.model.height, base.rect.height * g.scale);
});
test('higher resolution origin compensation preserves source position in screen space', () => {
  const g = geometry();
  assert.match(g.start.transform, /translate\(409px,350px\)/);
  assert.equal(350 + (g.model.height - base.rect.height) / 2, base.rect.top);
  assert.ok(g.end.y >= 72);
});
test('fitted small-viewport models also avoid upscaling at the pull pose', () => {
  const g = geometry({ width: 220, height: 180, coverRatio: 1.4 });
  assert.ok(g.rasterScale >= 1.12);
  for (const frame of [g.start, g.pull, g.end])
    assert.ok(Number(frame.transform.match(/scale(?:3d)?\(([^,)]+)(?:,[^)]+)?\)/)[1]) <= 1);
});

// CSS scale(s) leaves z unchanged; interpret both actual scale syntaxes here.
function scaleAxes(frame) {
  const three = frame.transform.match(/scale3d\(([^)]+)\)/);
  if (three) return three[1].split(',').map(Number);
  const two = Number(frame.transform.match(/scale(?:3d)?\(([^,)]+)(?:,[^)]+)?\)/)[1]);
  return [two, two, 1];
}
test('raster rebasing preserves actual shelf thickness and pull thickness in three dimensions', () => {
  const g = geometry();
  assert.equal(g.model.depth * scaleAxes(g.start)[2], 18);
  assert.ok(Math.abs(g.model.depth * scaleAxes(g.pull)[2] - 20.16) < 1e-10);
});
test('binding thickness to height ratio stays physical at every pose', () => {
  const g = geometry();
  for (const pose of [g.start, g.pull, g.end]) {
    const [, y, z] = scaleAxes(pose);
    assert.ok(Math.abs((g.model.depth * z) / (g.model.height * y) - 18 / 70) < 1e-10);
  }
});

test('book and measured info form one centred group with the info below the cover', () => {
  const g = geometry({ infoSize: { width: 260, height: 148 } });
  assert.ok(g.info, 'geometry must place the attached information');
  assert.equal(g.scale, 2);
  assert.equal(g.info.width, 260);
  assert.equal(g.info.height, 148);
  assert.ok(Math.abs(g.info.y - g.end.y - g.end.height - 12) < 1e-8);
  assert.ok(Math.abs(g.info.x + 130 - g.end.x - g.end.width / 2) < 1e-8);
  assert.ok(g.info.x >= 272);
  assert.ok(g.info.y + g.info.height <= 620 + 1e-8);
});
test('lower and edge books move with their info to stay inside the viewport', () => {
  for (const [width, height, rect, infoSize] of [
    [1280, 720, { left: 1200, top: 610, width: 28, height: 100 }, { width: 260, height: 240 }],
    [1280, 720, { left: 5, top: 3, width: 18, height: 70 }, { width: 260, height: 148 }],
    [360, 220, { left: 300, top: 160, width: 18, height: 70 }, { width: 260, height: 120 }],
    [220, 180, { left: 5, top: 150, width: 18, height: 70 }, { width: 188, height: 72 }],
    [3440, 1440, { left: 3000, top: 1250, width: 28, height: 100 }, { width: 260, height: 160 }],
  ]) {
    const g = geometry({ width, height, rect, infoSize });
    assert.ok(g.info);
    for (const r of [g.end, g.info]) {
      assert.ok(r.x >= 0 && r.y >= 0);
      assert.ok(r.width > 0 && r.height > 0);
      assert.ok(r.x + r.width <= width + 1e-7);
      assert.ok(r.y + r.height <= height + 1e-7);
    }
    assert.ok(g.info.y >= g.end.y + g.end.height + 12 - 1e-7);
    if (width >= 720) assert.ok(g.info.x >= width * 0.2 + 16 - 1e-7);
  }
});
test('invalid measured information dimensions are rejected', () => {
  for (const infoSize of [
    { width: 0, height: 100 },
    { width: 260, height: -1 },
    { width: NaN, height: 100 },
    { width: 260, height: Infinity },
  ])
    assert.throws(() => geometry({ infoSize }));
});

test('a leaning book is taken from its leaning place and straightens on the way out', () => {
  const lean = -4,
    upright = geometry(),
    g = geometry({ lean });
  const place = (pose) =>
      /translate\(([-\d.]+)px,([-\d.]+)px\)/.exec(pose.transform).slice(1).map(Number),
    turn = (pose) => Number(/ rotate\(([-\d.]+)deg\)/.exec(pose.transform)[1]);
  assert.deepEqual([g.start, g.pull, g.end].map(turn), [lean, 0, 0]);
  assert.doesNotMatch(upright.start.transform, / rotate\(/);
  // The model turns around the middle of the spine; its lower left corner must stay in place.
  const corner = (pose, degrees) => {
    const [x, y] = place(pose),
      angle = (degrees * Math.PI) / 180,
      { width, height } = base.rect;
    return [
      x + (-width / 2) * Math.cos(angle) - (height / 2) * Math.sin(angle),
      y + (-width / 2) * Math.sin(angle) + (height / 2) * Math.cos(angle),
    ];
  };
  corner(g.start, lean).forEach((value, i) =>
    assert.ok(Math.abs(value - corner(upright.start, 0)[i]) < 1e-9),
  );
  assert.throws(() => geometry({ lean: NaN }), /Invalid/);
});
