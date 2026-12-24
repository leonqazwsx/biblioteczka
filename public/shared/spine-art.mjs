import { makeSpine } from './spines.mjs';
import { effectiveSpineFrame } from './spine-frame.mjs';
import { printSpine } from './spine-print.mjs';
export function createSpineElement(
  book,
  { document = globalThis.document, interactive = false } = {},
) {
  const visual = makeSpine(book),
    root = document.createElement(interactive ? 'button' : 'div');
  root.className = 'spine-art';
  root.dataset.style = String(visual.spineStyle);
  root.dataset.material = visual.material;
  if (interactive) root.type = 'button';
  else root.setAttribute('role', 'img');
  root.setAttribute('aria-label', book.title + ', ' + book.authors.join(', '));
  root.title = book.title + ' · ' + book.authors.join(', ');
  for (const [key, value] of Object.entries({
    '--book-width': visual.width + 'px',
    '--spine': visual.palette[0],
    '--letter': visual.foreground,
    '--spine-accent': visual.accent,
    '--accent-ink': visual.accentForeground,
    '--title-size': visual.titleSize + 'px',
  }))
    root.style.setProperty(key, value);
  const span = (cls, text) => {
    const node = document.createElement('span');
    node.className = cls;
    if (text != null) node.textContent = text;
    node.setAttribute('aria-hidden', 'true');
    return node;
  };
  const face = document.createElement('span');
  face.className = 'spine-visual';
  face.setAttribute('aria-hidden', 'true');
  const binding = { book, visual, face, source: null, loaded: true };
  bindings.set(root, binding);
  const hasSpine = /^[a-f0-9]{64}$/.test(book.spine?.assetId ?? ''),
    hasCover = /^[a-f0-9]{64}$/.test(book.coverId ?? '');
  if (hasSpine || hasCover) {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    function showArtwork(kind) {
      face.dataset.illustrated = 'true';
      face.dataset.artwork = kind;
      img.className = 'spine-image' + (kind === 'cover' ? ' spine-cover-image' : '');
      const crop = effectiveSpineFrame(kind === 'spine' ? book.spine.frame : null);
      img.style.setProperty('object-position', crop.x + '% ' + crop.y + '%');
      img.style.setProperty('transform-origin', crop.x + '% ' + crop.y + '%');
      img.style.setProperty('transform', crop.zoom === 1 ? 'none' : 'scale(' + crop.zoom + ')');
      Object.assign(binding, { source: img, artwork: kind, loaded: false });
      img.src = kind === 'spine' ? '/spines/' + book.spine.assetId : '/covers/' + book.coverId;
    }
    img.onload = () => {
      binding.loaded = true;
      dress(root);
    };
    img.onerror = () => {
      if (face.dataset.artwork === 'spine' && hasCover) showArtwork('cover');
      else {
        delete face.dataset.illustrated;
        delete face.dataset.artwork;
        img.remove?.();
        Object.assign(binding, { source: null, artwork: null, loaded: true });
        dress(root);
      }
      root.dataset.imageError = 'true';
      root.dispatchEvent?.(new Event('spine-image-error', { bubbles: true }));
    };
    showArtwork(hasSpine ? 'spine' : 'cover');
    face.append(img);
  }
  face.append(span('spine-title', book.title), span('spine-light'));
  root.append(face);
  return root;
}

const bindings = new WeakMap(),
  prints = new Map(),
  PRINT_LIMIT = 400;
// A printed spine replaces the raw cover once the element has a size on screen. An own
// illustration stays as the user framed it.
function dress(root) {
  const binding = bindings.get(root);
  if (!binding?.density || !binding.loaded || binding.artwork === 'spine' || !root.isConnected)
    return;
  const { book, visual, face, source, density } = binding,
    width = Math.round(root.offsetWidth * density),
    height = Math.round(root.offsetHeight * density);
  if (!width || !height) return;
  const key = JSON.stringify([
    source && book.coverId,
    book.title,
    book.authors,
    visual.palette,
    visual.material,
    width,
    height,
  ]);
  if (binding.key === key) return;
  binding.key = key;
  const document = root.ownerDocument;
  let print = prints.get(key);
  prints.delete(key);
  try {
    if (!print) {
      const canvas = document.createElement('canvas');
      Object.assign(canvas, { width, height });
      const ground = printSpine(canvas, { book, visual, cover: source });
      print = { ground, src: canvas.toDataURL('image/png') };
    }
  } catch {
    face.dataset.print = 'failed';
    return;
  }
  prints.set(key, print);
  if (prints.size > PRINT_LIMIT) prints.delete(prints.keys().next().value);
  const image = document.createElement('img');
  Object.assign(image, { className: 'spine-image spine-print', alt: '', draggable: false });
  image.src = print.src;
  face.querySelector('.spine-print')?.remove();
  face.prepend(image);
  face.dataset.print = 'ready';
  root.style.setProperty('--spine-ground', print.ground);
}
// Density is the number of printed pixels per CSS pixel. The wallpaper prints at about the
// resolution of its photograph, so that books are neither sharper nor softer than the room.
export function dressSpines(root, { density = 2 } = {}) {
  if (!root?.isConnected) return;
  const spines = [...root.querySelectorAll('.spine-art')].filter((art) => bindings.has(art));
  const fonts = root.ownerDocument?.fonts;
  const start = () => {
    for (const art of spines) {
      bindings.get(art).density = density;
      dress(art);
    }
  };
  if (!fonts || fonts.check('600 20px ShelfLiterata')) start();
  else fonts.load('600 20px ShelfLiterata').then(start, start);
}
