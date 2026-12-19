// "About" in Settings: version, license and source, privacy policy and problem reporting.
import { el } from '../shared/api.mjs';
import { t } from '../shared/i18n.mjs';

export const REPOSITORY = 'https://github.com/leonqazwsx/biblioteczka';

function link(text, href) {
  const a = el('a', 'text-button', text + ' ↗');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

export function renderAboutSettings(root, { version, request, notice, button }) {
  root.append(
    el(
      'p',
      '',
      t('Biblioteczka – Bookshelf Wallpaper, wersja {version}.', { version: version || '—' }),
    ),
    el(
      'p',
      'muted',
      t(
        'Wolne oprogramowanie na licencji GNU GPL 3.0. Kolekcja zostaje na tym komputerze: bez konta, reklam i zbierania danych.',
      ),
    ),
  );
  const links = el('div', 'about-links');
  links.append(
    link(t('Kod źródłowy i licencja'), REPOSITORY),
    link(t('Polityka prywatności'), REPOSITORY + '/blob/main/PRIVACY.md'),
    link(t('Zgłoś problem'), REPOSITORY + '/issues/new'),
  );
  root.append(links);
  // Shown when the clipboard refuses the write, so the report can still be copied by hand.
  const fallback = el('textarea', 'report-text');
  fallback.readOnly = true;
  fallback.hidden = true;
  fallback.setAttribute('aria-label', t('Raport o problemie'));
  root.append(
    button(t('Skopiuj raport o problemie'), async () => {
      const { report } = await request('/api/windows/report', { method: 'POST', body: {} });
      try {
        await navigator.clipboard.writeText(report);
        fallback.hidden = true;
        notice(t('Raport skopiowany do schowka. Wklej go do zgłoszenia problemu.'));
      } catch {
        fallback.value = report;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
        notice(t('Raport jest zaznaczony poniżej. Skopiuj go skrótem Ctrl+C.'));
      }
    }),
    fallback,
    el(
      'p',
      'muted',
      t(
        'Raport zawiera wersję aplikacji i Windows, rozmiar ekranu i ostatnie wpisy dziennika, bez tytułów książek.',
      ),
    ),
  );
}
