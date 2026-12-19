// The "Wallpaper" tab: everything about how the desktop looks, with a live preview on top.
// Settings save as soon as they change; only the custom arrangement editor has its own Save/Undo.
import { el } from '../shared/api.mjs';
import { t } from '../shared/i18n.mjs';
import { ROOM_SCENES, DEFAULT_ROOM_ID, getRoomScene } from '../shared/room-scene.mjs';
import { LIGHTING_OPTIONS, roomPresentation } from '../shared/lighting.mjs';
import { SORT_OPTIONS } from '../shared/book-order.mjs';
import { summarizeReadingYear } from '../shared/annual-reading.mjs';
import {
  roomSelectionPatch,
  isMonthlyView,
  readingYearPatch,
  readingYearValue,
} from './annual-settings.mjs';

let arrangementOpen = false;

/**
 * The live preview is the real wallpaper page, scaled down. It lives outside the re-rendered view
 * (in #wallpaper-preview) so changing a setting does not reload it: the page updates itself.
 */
export function syncWallpaperPreview(visible) {
  const host = document.getElementById('wallpaper-preview');
  if (!host) return;
  host.hidden = !visible;
  let frame = host.querySelector('iframe');
  if (!visible) {
    // Free the preview's renderer while another tab is shown.
    if (frame) frame.remove();
    return;
  }
  if (frame) return;
  const width = window.screen?.width || 1920,
    height = window.screen?.height || 1080,
    box = host.querySelector('.wallpaper-preview-frame');
  box.style.aspectRatio = width + ' / ' + height;
  // Fit the whole desktop while leaving most of the window for the settings below.
  box.style.width = 'min(100%, calc(32vh * ' + width + ' / ' + height + '))';
  frame = el('iframe');
  frame.src = '/wallpaper?preview=1';
  frame.title = t('Podgląd tapety');
  frame.tabIndex = -1;
  frame.style.width = width + 'px';
  frame.style.height = height + 'px';
  const fit = () => (frame.style.transform = 'scale(' + box.clientWidth / width + ')');
  new ResizeObserver(fit).observe(box);
  box.append(frame);
  fit();
}

export function renderWallpaperView(main, ctx) {
  const { state, command, notice, section, select, button, mountArrangement, openBooks } = ctx;
  const save = (patch) =>
    command({ type: 'updateSettings', patch }).catch((e) => notice(e.message, true));
  const settings = state.settings,
    roomId = settings.room ?? DEFAULT_ROOM_ID,
    scene = getRoomScene(roomId);

  // Room
  const rooms = section(
      main,
      t('Pokój'),
      t('Wybierz miejsce dla swoich książek. Możesz je zmieniać w dowolnym momencie.'),
    ),
    choices = el('div', 'room-options');
  rooms.classList.add('room-settings');
  for (const option of ROOM_SCENES) {
    const chosen = roomId === option.id,
      b = button('', () => save(roomSelectionPatch(option)), 'room-choice');
    b.classList.toggle('active', chosen);
    b.setAttribute('aria-pressed', chosen);
    b.dataset.room = option.id;
    const photo = el('img');
    photo.src = roomPresentation(option, settings).asset;
    photo.alt = '';
    photo.loading = 'lazy';
    photo.decoding = 'async';
    const copy = el('span', 'room-choice-copy');
    copy.append(el('strong', '', option.name), el('small', '', option.description));
    b.append(photo, copy, el('span', 'room-choice-selected', chosen ? t('Wybrany') : t('Wybierz')));
    choices.append(b);
  }
  rooms.append(choices);

  // Light
  const light = section(
    main,
    t('Światło w pokoju'),
    t(
      'Wybierz porę dnia niezależnie od panelu. Automatycznie: dzień od 07:00 do 19:00 według zegara komputera, poza tym wieczór.',
    ),
  );
  const lightMode = select(LIGHTING_OPTIONS, settings.lighting ?? 'theme');
  lightMode.id = 'settings-lighting';
  lightMode.setAttribute('aria-label', t('Światło w pokoju'));
  lightMode.onchange = () => save({ lighting: lightMode.value });
  light.append(lightMode);

  // How books are arranged: genres or months of a year, and their order on the wallpaper.
  const monthly = isMonthlyView(settings, scene);
  const arrange = section(
    main,
    t('Jak ułożyć książki'),
    scene.annual
      ? t(
          'Gatunki układają książki na półkach według kategorii. Miesiące wybranego roku układają je według daty przeczytania, w 12 stałych wnękach.',
        )
      : t('W tym pokoju książki układają się według gatunków.'),
  );
  if (scene.annual) {
    const grouping = select(
      [
        ['shelves', t('Gatunki')],
        ['months', t('Miesiące wybranego roku')],
      ],
      monthly ? 'months' : 'shelves',
    );
    grouping.id = 'settings-grouping';
    grouping.setAttribute('aria-label', t('Grupowanie książek na tapecie'));
    grouping.onchange = () => save({ grouping: grouping.value });
    arrange.append(grouping);
    if (monthly) {
      const year = readingYearValue(settings),
        line = el('div', 'setting-line'),
        label = el('label', '', t('Rok przeczytania')),
        input = el('input');
      input.id = 'settings-reading-year';
      input.type = 'number';
      input.min = '1';
      input.max = '9999';
      input.step = '1';
      input.value = year;
      label.htmlFor = input.id;
      input.setAttribute('aria-describedby', 'annual-reading-summary');
      input.onchange = () => {
        if (!input.checkValidity() || !input.value) {
          notice(t('Wpisz pełny rok od 1 do 9999.'), true);
          return;
        }
        save(readingYearPatch(input.value));
      };
      line.append(label, input);
      const summary = summarizeReadingYear(state.books, year),
        count = el(
          'p',
          'muted',
          t('Rok {year}: {total} książek · Bez daty: {undated} · Inne lata: {other}', {
            year,
            total: summary.total,
            undated: summary.undated,
            other: summary.otherYears,
          }),
        );
      count.id = 'annual-reading-summary';
      count.setAttribute('role', 'status');
      arrange.append(line, count);
      if (summary.undated)
        arrange.append(
          el(
            'p',
            'muted',
            t(
              'Książki bez daty pozostają w kolekcji i widoku gatunków. Uzupełnij datę przeczytania w Książkach, aby pokazać je w odpowiednim miesiącu.',
            ),
          ),
          button(t('Otwórz książki'), openBooks),
        );
    }
  }
  const order = el('div', 'setting-line'),
    orderLabel = el('label', '', t('Kolejność na tapecie')),
    sort = select(SORT_OPTIONS, settings.sort);
  sort.id = 'settings-book-sort';
  orderLabel.htmlFor = sort.id;
  sort.onchange = () => save({ sort: sort.value });
  order.append(orderLabel, sort);
  arrange.append(
    order,
    el(
      'p',
      'muted',
      monthly
        ? t('Miesiące zostają na swoich miejscach; kolejność dotyczy książek w każdym miesiącu.')
        : t(
            'Kolejność dotyczy książek na każdej półce. Sortowanie listy w panelu jej nie zmienia.',
          ),
    ),
  );

  // Size and space for icons
  const sizing = section(
    main,
    t('Rozmiar książek i miejsce na ikony'),
    t('Rozmiar jest dobrany do mebli i zapamiętywany osobno dla każdego pokoju.'),
  );
  const slider = (id, label, min, max, step, value, caption, onSave) => {
    const wrap = el('div', 'setting-slider'),
      name = el('label', '', label),
      input = el('input'),
      text = el('span', 'muted', caption(value));
    input.id = id;
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = value;
    name.htmlFor = id;
    input.oninput = () => (text.textContent = caption(input.value));
    input.onchange = () => onSave(Number(input.value));
    wrap.append(name, input, text);
    return wrap;
  };
  const scale = Math.round((settings.bookScales?.[roomId] ?? 1) * 100);
  const saveScale = (value) => save({ bookScales: { ...settings.bookScales, [roomId]: value } });
  sizing.append(
    slider(
      'settings-book-scale',
      t('Rozmiar książek'),
      60,
      140,
      5,
      scale,
      (v) => t('{value}% rozmiaru dopasowanego do pokoju', { value: v }),
      (v) => saveScale(v / 100),
    ),
  );
  if (scale !== 100) sizing.append(button(t('Przywróć 100%'), () => saveScale(1)));
  sizing.append(
    slider(
      'settings-icon-space',
      t('Miejsce na ikony'),
      0,
      30,
      1,
      Math.round(settings.iconSpace * 100),
      (v) => t('{value}% szerokości pulpitu po lewej, bez książek', { value: v }),
      (v) => save({ iconSpace: v / 100 }),
    ),
  );

  // Custom arrangement (advanced): its own draft with Save and Undo.
  const details = el('details', 'settings-section arrangement-section');
  details.open = arrangementOpen;
  // The editor has its own large preview, so the sticky one stops following the scroll.
  const syncSticky = () =>
    document.querySelector('#wallpaper-preview')?.classList.toggle('is-static', details.open);
  details.ontoggle = () => {
    arrangementOpen = details.open;
    syncSticky();
  };
  syncSticky();
  const summary = el('summary', '', t('Własne rozmieszczenie'));
  details.append(
    summary,
    el(
      'p',
      '',
      t(
        'Przypisz gatunki i pojedyncze książki do wybranych wnęk. Zmiany zapisujesz przyciskiem w edytorze.',
      ),
    ),
  );
  const editor = el('div', 'room-layout-editor');
  details.append(editor);
  main.append(details);
  mountArrangement(editor);
}
