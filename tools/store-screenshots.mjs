// Takes the five Store screenshots (1920x1080) of the demo collection in headless Edge.
//
//   node src/main.mjs --port 47835 --data-dir output/demo-collection   (filled by tools/demo-collection.mjs)
//   node tools/store-screenshots.mjs pl|en [output directory] [http://127.0.0.1:47835]
//
// Changes the settings and genre names of the collection it runs on, so never point it at a real one.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const lang = process.argv[2] === 'en' ? 'en' : 'pl';
const OUT = process.argv[3] ?? 'docs/store-screenshots/' + lang;
const ORIGIN = process.argv[4] ?? 'http://127.0.0.1:47835';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SHELVES = [
  ['Polska klasyka', 'Polish classics'],
  ['Powieść', 'Novels'],
  ['Przygoda', 'Adventure'],
  ['Fantastyka', 'Fantasy'],
  ['Kryminał', 'Crime'],
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { token } = await (await fetch(ORIGIN + '/api/bootstrap')).json();
const state = async () => (await fetch(ORIGIN + '/api/state')).json();
async function command(cmd) {
  const res = await fetch(ORIGIN + '/api/commands', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Bookshelf-Token': token },
    body: JSON.stringify({ command: cmd, expectedRevision: (await state()).revision }),
  });
  if (!res.ok) throw new Error(JSON.stringify(await res.json()));
}
const settings = (patch) => command({ type: 'updateSettings', patch });

if (!(await state()).books.some((b) => b.title === 'The Wonderful Wizard of Oz'))
  throw new Error('This is not the demo collection.');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'biblioteczka-shots-'));
const locale = lang === 'en' ? 'en-US' : 'pl-PL';
const edge = spawn(
  EDGE,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    '--no-first-run',
    '--disable-extensions',
    '--hide-scrollbars',
    '--lang=' + locale,
    '--accept-lang=' + locale,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function connect() {
  for (let attempt = 0; attempt < 80; attempt++) {
    await sleep(250);
    try {
      const port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = targets.find((target) => target.type === 'page');
      if (page) return new WebSocket(page.webSocketDebuggerUrl);
    } catch {
      // Edge is still starting.
    }
  }
  throw new Error('Edge did not start.');
}
const socket = await connect();
await new Promise((resolve) => (socket.onopen = resolve));
let lastId = 0;
const pending = new Map();
socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown')
    console.error('PAGE ERROR', message.params.exceptionDetails.exception?.description);
  pending.get(message.id)?.(message);
  pending.delete(message.id);
};
const cdp = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++lastId;
    pending.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
async function evaluate(expression) {
  const options = { expression, awaitPromise: true, returnByValue: true };
  const { result, exceptionDetails } = await cdp('Runtime.evaluate', options);
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
  return result.value;
}
async function open(url) {
  await cdp('Page.navigate', { url: ORIGIN + url });
  await sleep(2500);
  // Spines are printed after their covers load.
  await evaluate(`(async () => {
    const unfinished = () => [...document.querySelectorAll('#bookcase .spine-visual')]
      .some((spine) => spine.dataset.artwork !== 'spine' && !spine.dataset.print);
    for (let i = 0; i < 100 && unfinished(); i++) await new Promise((r) => setTimeout(r, 50));
    await document.fonts.ready;
    const images = [...document.images].filter((image) => image.loading !== 'lazy' || image.complete);
    await Promise.all(images.map((image) => image.decode().catch(() => null)));
    await new Promise((r) => setTimeout(r, 500));
  })()`);
}
async function shot(name) {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
  console.log(path.join(OUT, name + '.png'));
}
const scale = (room, value) => ({ room, bookScales: { [room]: value } });

try {
  fs.mkdirSync(OUT, { recursive: true });
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  // The live preview in the panel takes its proportions from the screen.
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1920,
    height: 1080,
    screenWidth: 1920,
    screenHeight: 1080,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (const shelf of (await state()).shelves) {
    const names = SHELVES.find((pair) => pair.includes(shelf.name));
    const name = names?.[lang === 'en' ? 1 : 0];
    if (name && name !== shelf.name) await command({ type: 'renameShelf', id: shelf.id, name });
  }
  const day = { theme: 'light', lighting: 'day', sort: 'manual', iconSpace: 0.2 };

  await settings({ ...day, ...scale('green-library', 1.1), grouping: 'shelves' });
  await open('/wallpaper');
  await shot('1-wallpaper');

  await settings({ ...scale('annual-teak', 1.25), grouping: 'months', readingYear: 2026 });
  await open('/wallpaper');
  await evaluate(`(() => {
    const book = [...document.querySelectorAll('.book')]
      .find((b) => (b.getAttribute('aria-label') ?? b.textContent).includes('Wizard of Oz'));
    book.click();
  })()`);
  await sleep(2500);
  await shot('2-open-book');

  await open('/manager#books');
  await evaluate("localStorage.setItem('biblioteczka.panelSort', 'read-newest')");
  await open('/manager?sorted#books');
  await shot('3-panel-books');

  await settings({ ...scale('annual-burgundy', 1.25), theme: 'dark', grouping: 'shelves' });
  await open('/manager?dark#wallpaper');
  await shot('4-panel-wallpaper');

  await settings({ ...scale('annual-cabin', 1.25), lighting: 'evening', grouping: 'months' });
  await open('/wallpaper');
  await shot('5-evening-months');
} finally {
  // Closing Edge ends the connection, so there may be no answer.
  await Promise.race([cdp('Browser.close').catch(() => null), sleep(3000)]);
  socket.close();
  if (edge.exitCode === null) edge.kill();
  for (let attempt = 0; attempt < 20 && fs.existsSync(profile); attempt++) {
    await sleep(500);
    try {
      fs.rmSync(profile, { recursive: true, force: true });
    } catch {
      // Edge still holds its profile.
    }
  }
  if (fs.existsSync(profile)) console.warn('Could not remove ' + profile);
}
