Biblioteczka 1.0.0 is the first standalone release: the bookshelf wallpaper no longer needs Lively Wallpaper.

## What's new

- **A Windows app of its own.** Biblioteczka draws the wallpaper itself, under the desktop icons on the main monitor. Hovering over a spine slides the book out; clicking it opens its card.
- **Pauses when you don't see it.** The wallpaper is suspended while a fullscreen game or video covers the screen, and comes back after Explorer restarts.
- **The panel in its own window**, opened from the tray icon or the gear on the wallpaper.
- **Starts with Windows** (on by default, switch it off in the tray menu).
- **English and Polish**, following the Windows display language.
- **Your collection in `Documents\Biblioteczka`**, so it survives reinstalling. On first start the app offers to copy the collection from the old Lively-based version; the old copy is left untouched.
- **No account, no telemetry.** See the [privacy policy](https://github.com/leonqazwsx/biblioteczka/blob/main/PRIVACY.md).

## Install

1. Download `Biblioteczka-1.0.0-win-x64.zip` below and unpack it, for example to `C:\Users\<you>\Apps\Biblioteczka`.
2. Run `Biblioteczka.exe`. The app is not code-signed yet, so Windows SmartScreen may warn you: choose **More info → Run anyway**.
3. If you used the older version with Lively, close it first (tray icon → Close) and remove the Biblioteczka wallpaper in Lively.

Requires Windows 11 (23H2 or later). .NET and Node.js are included. Check the download with `Get-FileHash Biblioteczka-1.0.0-win-x64.zip` against `SHA256SUMS.txt`.

---

## Po polsku

Biblioteczka 1.0.0 to pierwsza samodzielna wersja: tapeta z biblioteczką nie potrzebuje już Lively Wallpaper. Aplikacja sama wyświetla tapetę pod ikonami pulpitu, wstrzymuje ją przy grach i filmach na pełnym ekranie, otwiera panel we własnym oknie, uruchamia się z Windows i mówi po polsku lub angielsku. Kolekcja jest w `Dokumenty\Biblioteczka`; przy pierwszym uruchomieniu aplikacja proponuje skopiowanie jej ze starej wersji.

Instalacja: pobierz `Biblioteczka-1.0.0-win-x64.zip`, rozpakuj i uruchom `Biblioteczka.exe`. Aplikacja nie jest jeszcze podpisana cyfrowo – jeśli Windows pokaże ostrzeżenie SmartScreen, wybierz **Więcej informacji → Uruchom mimo to**. Starą wersję z Lively najpierw zamknij. Wymaga Windows 11 (23H2 lub nowszego).
