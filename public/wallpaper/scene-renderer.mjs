import { getRoomScene, fitScene } from '../shared/room-scene.mjs';
import { createPagePlanner } from '../shared/layout.mjs';
import { createSpineElement, dressSpines } from '../shared/spine-art.mjs';
import { seed } from '../shared/spines.mjs';
import {
  bookSolid,
  cavityOpening,
  clipBetween,
  lightColors,
  restingBook,
  roomCamera,
  shelfLight,
} from '../shared/room-optics.mjs';
import { el } from '../shared/api.mjs';
import { roomPresentation } from '../shared/lighting.mjs';
import { t } from '../shared/i18n.mjs';
const scenes = new WeakMap();
const GAP = 1;
const px = (value) => value.toFixed(2) + 'px';
// Cover and page block receding towards the vanishing point of the photograph. They belong to
// the button, so they leave the shelf together with the book, and lie behind the next spine.
function appendSolid(button, { book, box, width: w, height: h, solid, fit, opening }) {
  const top = solid.top * fit.height,
    foot = Math.min(0, solid.foot * fit.height),
    reach = solid.reach * fit.width,
    from = Math.min(0, (opening.left - box.x) * fit.width),
    to = Math.max(w, (opening.right - box.x) * fit.width);
  // Corners are relative to the upper left corner of the spine. The frame of the cavity hides
  // whatever lies past its edge.
  const appendFace = (name, corners) => {
    const visible = clipBetween(corners, from, to),
      xs = corners.map(([x]) => x),
      ys = corners.map(([, y]) => y),
      left = Math.min(...xs),
      above = Math.min(...ys);
    if (visible.length < 3) return null;
    const node = el('span', name);
    node.setAttribute('aria-hidden', 'true');
    Object.assign(node.style, {
      left: px(left),
      top: px(above),
      width: px(Math.max(...xs) - left),
      height: px(Math.max(...ys) - above),
      clipPath: `polygon(${visible.map(([x, y]) => px(x - left) + ' ' + px(y - above)).join(',')})`,
      // A leaning book turns as a whole, around the foot of its spine.
      transformOrigin: px(-left) + ' ' + px(h - above),
    });
    button.append(node);
    return node;
  };
  if (reach > 0.4) {
    const near = solid.side > 0 ? w : 0,
      far = near + solid.side * reach,
      side = appendFace('book-side', [
        [near, 0],
        [far, top],
        [far, h + foot],
        [near, h],
      ]);
    if (side) {
      side.dataset.face = solid.side > 0 ? 'front' : 'back';
      if (solid.side > 0 && /^[a-f0-9]{64}$/.test(book.coverId ?? ''))
        side.style.setProperty('--side-art', `url("/covers/${book.coverId}")`);
    }
  }
  if (top < -0.6) {
    const [left, right] = solid.shift.map((value) => value * fit.width);
    appendFace('book-top', [
      [left, top],
      [w + right, top],
      [w, 0.5],
      [0, 0.5],
    ]);
  }
}
// Soft occlusion around the row and the shadow it casts on the wall behind it.
function appendShade(section, { slot, bounds, placed, camera, fit, opening, lighting }) {
  if (!camera.shade || !placed.length) return null;
  const shade = el('div', 'shelf-shade'),
    left = (opening.left - bounds.x) * fit.width,
    top = -bounds.height * fit.height * 0.04;
  shade.setAttribute('aria-hidden', 'true');
  Object.assign(shade.style, {
    left: px(left),
    top: px(top),
    width: px((opening.right - opening.left) * fit.width),
    height: px((slot.front.y - bounds.y) * fit.height - top),
  });
  const layers = ['near', 'cast'].map((kind) => {
    const layer = el('div', 'shade-' + kind);
    for (const { book, x, width, height, solid } of placed) {
      const block = el('i');
      block.dataset.bookId = book.id;
      Object.assign(block.style, {
        left: px(x - left + solid.shift[0] * fit.width),
        top: px(bounds.height * fit.height - height - top),
        width: px(width + GAP),
        height: px(height),
      });
      layer.append(block);
    }
    shade.append(layer);
    return layer;
  });
  section.append(shade);
  const height = Math.max(...placed.map((book) => book.height));
  const light = (value) => {
    const [x, y] = camera.shade[value === 'evening' ? 'evening' : 'day'];
    layers[0].style.filter = `blur(${px(height * 0.045)})`;
    layers[1].style.filter = `blur(${px(height * 0.11)})`;
    layers[1].style.transform = `translate(${px(x * height * 0.2)},${px(y * height * 0.16)})`;
  };
  light(lighting);
  return light;
}
function lightBook(button, { sceneId, slotId, at, solid, tone, camera }, lighting) {
  const light = shelfLight(sceneId, slotId, lighting, at),
    [top, middle, foot] = lightColors(light, tone),
    from = camera.shade?.[lighting === 'evening' ? 'evening' : 'day'][0] ?? 0,
    // A cover turned away from the light is much darker than the spine.
    side = 0.66 - 0.2 * from * solid.side;
  const values = {
    '--light-top': top,
    '--light-middle': middle,
    '--light-foot': foot,
    '--light-side': lightColors(light, side)[1],
    '--light-side-far': lightColors(light, side * 0.55)[1],
    '--light-pages': lightColors(light, 0.86)[0],
  };
  for (const [key, value] of Object.entries(values)) button.style.setProperty(key, value);
}
function extendRoomEdges(root, { scene, fit, width, height, asset }) {
  const images = [];
  if (!scene.annual) return images;
  // Preserve the photograph's proportions and every month. On unusual display
  // ratios, continue only the quiet wall/curtain edge and floor outside it.
  const fragment = (left, top, w, h, imageStyle) => {
    const wrap = el('div', 'room-extension'),
      img = el('img');
    img.src = asset;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    Object.assign(wrap.style, {
      left: left + 'px',
      top: top + 'px',
      width: w + 'px',
      height: h + 'px',
    });
    Object.assign(img.style, imageStyle);
    wrap.append(img);
    root.append(wrap);
    images.push(img);
  };
  if (fit.x > 0.5)
    fragment(-fit.x, 0, fit.x, Math.min(height, fit.height), {
      width: fit.x / 0.18 + 'px',
      height: fit.height + 'px',
      left: '0',
      top: '0',
    });
  if (fit.y > 0.5) {
    // The top 2% of these photos is a plain ceiling or wall, continued upwards.
    const strip = { height: fit.y / 0.02 + 'px', left: '0', top: '0' };
    if (fit.x > 0.5)
      fragment(-fit.x, -fit.y, fit.x, fit.y, { ...strip, width: fit.x / 0.18 + 'px' });
    if (scene.grow === 'wall')
      fragment(0, -fit.y, fit.width, fit.y, { ...strip, width: fit.width + 'px' });
    else {
      // Enlarging the photo around its vanishing point keeps every line of the ceiling straight.
      // Each copy adds the next strip; the smaller ones lie on top.
      const { x, y } = scene.vanishing,
        scales = [];
      for (let scale = 1.07; ; scale *= 1.07) {
        scales.unshift(scale);
        if (y * (scale - 1) * fit.height >= fit.y) break;
      }
      for (const scale of scales)
        fragment(-fit.x, -fit.y, width, fit.y, {
          width: fit.width * scale + 'px',
          height: fit.height * scale + 'px',
          left: fit.x - x * (scale - 1) * fit.width + 'px',
          top: fit.y - y * (scale - 1) * fit.height + 'px',
        });
    }
  }
  const remaining = height - fit.y - fit.height;
  if (remaining > 0.5) {
    const imageHeight = remaining / 0.1;
    fragment(-fit.x, fit.height, width, remaining, {
      width: width + 'px',
      height: imageHeight + 'px',
      left: '0',
      top: -imageHeight * 0.9 + 'px',
    });
  }
  return images;
}
export function renderScene(
  root,
  { state, page, width, height, onBook, onTooltip, onLeave, date = new Date(), embedded = false },
) {
  let cached = scenes.get(root);
  if (!cached) {
    cached = { plan: createPagePlanner() };
    scenes.set(root, cached);
  }
  const scene = getRoomScene(state.settings.room),
    fit = fitScene(scene, { width, height, iconSpace: state.settings.iconSpace });
  const presentation = roomPresentation(scene, state.settings, date);
  const active = document.activeElement,
    focusedId = root.contains?.(active) ? active?.dataset?.bookId : null;
  const previousIndex = cached.result?.books.findIndex((book) => book.id === focusedId) ?? 0;
  root.dataset.sceneLighting = presentation.lighting;
  if (!embedded) {
    document.body.dataset.sceneLighting = presentation.lighting;
    document.body.style.background = presentation.wallColor;
  }
  Object.assign(root.style, {
    left: fit.x + 'px',
    top: fit.y + 'px',
    width: fit.width + 'px',
    height: fit.height + 'px',
  });
  let pages;
  try {
    pages = cached.plan(state, { width, height, scene });
  } catch (e) {
    if (e.code !== 'VIEWPORT_TOO_SMALL') throw e;
    const backdrop = el('img', 'room-background');
    backdrop.src = presentation.asset;
    backdrop.alt = '';
    backdrop.setAttribute('aria-hidden', 'true');
    root.replaceChildren(backdrop, el('p', 'room-error', e.message));
    cached.pages = null;
    cached.result = { page: 0, pageCount: 1, books: [] };
    return cached.result;
  }
  page = Math.max(0, Math.min(page, pages.length - 1));
  if (focusedId && pages !== cached.pages && page === cached.result?.page) {
    const focusedPage = pages.findIndex((item) =>
      item.rows.some((row) => row.books.some((item) => item.book.id === focusedId)),
    );
    if (focusedPage >= 0) page = focusedPage;
  }
  const tooltipFor = (book, button) => {
    const box = button.getBoundingClientRect();
    onTooltip(book, { clientX: box.right, clientY: box.top });
  };
  if (
    cached.pages === pages &&
    cached.result?.page === page &&
    cached.onBook === onBook &&
    cached.onTooltip === onTooltip &&
    cached.onLeave === onLeave
  ) {
    cached.backdrop.src = presentation.asset;
    for (const front of cached.fronts) front.src = presentation.asset;
    for (const img of cached.extensions ?? []) img.src = presentation.asset;
    if (cached.lighting !== presentation.lighting) {
      cached.lighting = presentation.lighting;
      for (const light of cached.lights) light(presentation.lighting);
    }
    const focused = cached.buttons.find((button) => button.dataset.bookId === focusedId);
    if (focused)
      tooltipFor(
        cached.result.books.find((book) => book.id === focusedId),
        focused,
      );
    return cached.result;
  }
  root.replaceChildren();
  const extensions = extendRoomEdges(root, {
    scene,
    fit,
    width,
    height,
    asset: presentation.asset,
  });
  const backdrop = el('img', 'room-background');
  backdrop.src = presentation.asset;
  backdrop.alt = '';
  backdrop.setAttribute('aria-hidden', 'true');
  root.append(backdrop);
  backdrop.onerror = () => {
    const note = el('p', 'room-error', t('Nie udało się wczytać pokoju. Odśwież tapetę.'));
    note.setAttribute('role', 'status');
    root.append(note);
  };
  const buttons = [],
    lights = [],
    visibleBooks = [],
    camera = roomCamera(scene.id);
  for (const row of pages[page].rows) {
    const slot = scene.slots.find((s) => s.id === row.slotId),
      r = row.bounds,
      section = el('section', 'room-cavity');
    section.dataset.slotId = slot.id;
    section.setAttribute('aria-label', row.label);
    Object.assign(section.style, {
      left: r.x * 100 + '%',
      top: r.y * 100 + '%',
      width: r.width * 100 + '%',
      height: r.height * 100 + '%',
    });
    const available = r.width * fit.width,
      last = row.books.at(-1),
      resting = last && restingBook(row.books, available, GAP, seed(last.book.id)),
      placed = [],
      opening = cavityOpening(slot, camera);
    let x = 0;
    for (const { book, width: w, height: h } of row.books) {
      const rests = resting && book === last.book;
      if (rests) x += resting.foot;
      const box = {
        x: r.x + x / fit.width,
        y: r.y + r.height - h / fit.height,
        width: w / fit.width,
        height: h / fit.height,
      };
      placed.push({
        book,
        box,
        x,
        width: w,
        height: h,
        solid: bookSolid(box, camera),
        rests,
        fit,
        opening,
      });
      x += w + GAP;
    }
    const shade = appendShade(section, {
      slot,
      bounds: r,
      placed,
      camera,
      fit,
      opening,
      lighting: presentation.lighting,
    });
    if (shade) lights.push(shade);
    for (const place of placed) {
      const { book, width: w, height: h, solid } = place;
      const button = createSpineElement(book, { interactive: true });
      button.classList.add('book');
      button.dataset.bookId = book.id;
      button.style.setProperty('--book-width', w + 'px');
      button.style.height = h + 'px';
      // The nearer a book is to the camera axis, the more it covers of its neighbours' sides.
      button.style.setProperty(
        '--book-order',
        String(
          1 +
            (solid.side > 0
              ? placed.indexOf(place)
              : placed.length - placed.indexOf(place) + (solid.side ? 0 : placed.length)),
        ),
      );
      if (place.rests) {
        button.dataset.resting = 'true';
        button.style.setProperty('--book-foot', px(resting.foot));
        button.style.setProperty('--book-lean', -resting.angle + 'deg');
      }
      appendSolid(button, place);
      const optics = {
        sceneId: scene.id,
        slotId: slot.id,
        at: (r.x + (place.x + w / 2) / fit.width - slot.books.x) / slot.books.width,
        solid,
        // Neighbouring volumes never catch exactly the same light.
        tone: 0.95 + (seed(book.id) % 8) * 0.01,
        camera,
      };
      lights.push((lighting) => lightBook(button, optics, lighting));
      if (!embedded) button.setAttribute('aria-describedby', 'tooltip');
      button.addEventListener('click', () => onBook(book));
      button.addEventListener('pointermove', (event) => onTooltip(book, event));
      button.addEventListener('pointerleave', () => {
        if (button.isConnected && document.activeElement !== button) onLeave();
      });
      button.addEventListener('focus', () => tooltipFor(book, button));
      button.addEventListener('blur', () => {
        if (button.isConnected) onLeave();
      });
      buttons.push(button);
      visibleBooks.push(book);
      section.append(button);
    }
    root.append(section);
    if (!(scene.annual && state.settings.grouping === 'months')) {
      const label = el('span', 'cavity-label', row.label);
      Object.assign(label.style, {
        left: r.x * 100 + '%',
        top: `calc(${(slot.front.y + slot.front.height) * 100}% + 4px)`,
      });
      root.append(label);
    }
  }
  const fronts = [];
  for (const { front: r } of scene.slots) {
    const front = el('img', 'room-front');
    front.src = presentation.asset;
    front.alt = '';
    front.setAttribute('aria-hidden', 'true');
    front.style.clipPath = `polygon(${r.x * 100}% ${r.y * 100}%,${(r.x + r.width) * 100}% ${r.y * 100}%,${(r.x + r.width) * 100}% ${(r.y + r.height) * 100}%,${r.x * 100}% ${(r.y + r.height) * 100}%)`;
    root.append(front);
    fronts.push(front);
  }
  for (const light of lights) light(presentation.lighting);
  dressSpines(root, { density: Math.max(1, (941 * 1.6) / fit.height) });
  const result = { page, pageCount: pages.length, books: visibleBooks };
  Object.assign(cached, {
    pages,
    result,
    onBook,
    onTooltip,
    onLeave,
    backdrop,
    fronts,
    buttons,
    lights,
    lighting: presentation.lighting,
    extensions,
  });
  if (focusedId) {
    const replacement =
      buttons.find((button) => button.dataset.bookId === focusedId) ??
      buttons[Math.max(0, Math.min(previousIndex, buttons.length - 1))];
    replacement?.focus({ preventScroll: true });
  }
  return result;
}
