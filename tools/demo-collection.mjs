// Builds the demo collection used for Store screenshots: 64 public-domain classics with covers of old
// editions (published up to 1940), so neither the texts nor the cover art belong to anyone today.
//
//   node src/main.mjs --port 47835 --data-dir output/demo-collection   (empty data directory)
//   node tools/demo-collection.mjs [http://127.0.0.1:47835]
//
// Books are added through the app's own API, like the panel does. Titles already present are skipped.
import { makeSpine } from '../public/shared/spines.mjs';

const ORIGIN = process.argv[2] ?? 'http://127.0.0.1:47835';
const AGENT = { 'User-Agent': 'Biblioteczka demo-collection builder' };
// [title, author, shelf (existing id or new name), read date, Open Library cover id chosen by hand
// or null for no cover, when Open Library has only modern editions]
const BOOKS = [
  ['Lalka', 'Bolesław Prus', 'Polska klasyka', '2026-01-08', null],
  ['Faraon', 'Bolesław Prus', 'Polska klasyka', '2026-01-27'],
  ['Quo vadis', 'Henryk Sienkiewicz', 'Polska klasyka', '2026-02-14'],
  ['Ogniem i mieczem', 'Henryk Sienkiewicz', 'Polska klasyka', '2026-03-03'],
  ['Krzyżacy', 'Henryk Sienkiewicz', 'Polska klasyka', '2026-03-29'],
  ['W pustyni i w puszczy', 'Henryk Sienkiewicz', 'Przygoda', '2026-04-11'],
  ['Pan Tadeusz', 'Adam Mickiewicz', 'Polska klasyka', '2026-04-25'],
  ['Chłopi', 'Władysław Reymont', 'Polska klasyka', '2026-05-16', 6387418],
  ['Ziemia obiecana', 'Władysław Reymont', 'Polska klasyka', '2026-06-02'],
  ['Potop', 'Henryk Sienkiewicz', 'Polska klasyka', '2026-06-21', 6883101],
  ['Nad Niemnem', 'Eliza Orzeszkowa', 'Polska klasyka', '2026-07-09', null],
  ['Sklepy cynamonowe', 'Bruno Schulz', 'Polska klasyka', '2026-07-30', null],
  ['Pride and Prejudice', 'Jane Austen', 'Powieść', '2026-01-15', 14534643],
  ['Emma', 'Jane Austen', 'Powieść', '2026-02-05'],
  ['Jane Eyre', 'Charlotte Brontë', 'Powieść', '2026-02-24', 11887006],
  ['Wuthering Heights', 'Emily Brontë', 'Powieść', '2026-03-18'],
  ['Great Expectations', 'Charles Dickens', 'Powieść', '2026-04-04'],
  ['Oliver Twist', 'Charles Dickens', 'Powieść', '2026-05-02'],
  ['Moby-Dick', 'Herman Melville', 'Przygoda', '2026-05-27'],
  ['Anna Karenina', 'Leo Tolstoy', 'Powieść', '2026-06-12'],
  ['War and Peace', 'Leo Tolstoy', 'Powieść', '2026-07-18'],
  ['Crime and Punishment', 'Fyodor Dostoevsky', 'Powieść', '2026-08-06'],
  ['The Brothers Karamazov', 'Fyodor Dostoevsky', 'Powieść', '2026-08-28', 15161471],
  ['Madame Bovary', 'Gustave Flaubert', 'Powieść', '2026-09-10'],
  ['Les Misérables', 'Victor Hugo', 'Powieść', '2026-09-30'],
  ['The Picture of Dorian Gray', 'Oscar Wilde', 'Powieść', '2026-10-14'],
  ['The Count of Monte Cristo', 'Alexandre Dumas', 'Przygoda', '2026-08-15'],
  ['Don Quixote', 'Miguel de Cervantes', 'Przygoda', '2026-09-05'],
  ['Treasure Island', 'Robert Louis Stevenson', 'Przygoda', '2026-10-02'],
  ['Twenty Thousand Leagues Under the Sea', 'Jules Verne', 'Przygoda', '2026-10-24', 7063711],
  ['Around the World in Eighty Days', 'Jules Verne', 'Przygoda', '2026-11-07'],
  ['Frankenstein', 'Mary Shelley', 'fantasy', '2026-10-31'],
  ['Dracula', 'Bram Stoker', 'fantasy', '2026-11-13'],
  ['The Time Machine', 'H. G. Wells', 'fantasy', '2026-11-22'],
  ['Strange Case of Dr Jekyll and Mr Hyde', 'Robert Louis Stevenson', 'fantasy', '2026-12-01'],
  ["Alice's Adventures in Wonderland", 'Lewis Carroll', 'fantasy', '2026-12-09'],
  ['The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', 'crime', '2026-11-28'],
  ['The Hound of the Baskervilles', 'Arthur Conan Doyle', 'crime', '2026-12-05'],
  ['The Moonstone', 'Wilkie Collins', 'crime', '2026-12-12'],
  ['The Murders in the Rue Morgue', 'Edgar Allan Poe', 'crime', '2026-12-16'],
  ['Sense and Sensibility', 'Jane Austen', 'Powieść', '2026-01-22'],
  ['David Copperfield', 'Charles Dickens', 'Powieść', '2026-02-18', null],
  ['Middlemarch', 'George Eliot', 'Powieść', '2026-04-19'],
  ['Vanity Fair', 'William Makepeace Thackeray', 'Powieść', '2026-05-22'],
  ['Little Women', 'Louisa May Alcott', 'Powieść', '2026-07-04'],
  ['The Scarlet Letter', 'Nathaniel Hawthorne', 'Powieść', '2026-08-11'],
  ['A Tale of Two Cities', 'Charles Dickens', 'Powieść', '2026-11-18', null],
  ['The Three Musketeers', 'Alexandre Dumas', 'Przygoda', '2026-01-31'],
  ['Robinson Crusoe', 'Daniel Defoe', 'Przygoda', '2026-03-10'],
  ['The Jungle Book', 'Rudyard Kipling', 'Przygoda', '2026-05-09'],
  ['The Call of the Wild', 'Jack London', 'Przygoda', '2026-06-08'],
  ["Gulliver's Travels", 'Jonathan Swift', 'Przygoda', '2026-07-24'],
  ["King Solomon's Mines", 'H. Rider Haggard', 'Przygoda', '2026-09-19'],
  ['The Last of the Mohicans', 'James Fenimore Cooper', 'Przygoda', '2026-06-27'],
  ['The War of the Worlds', 'H. G. Wells', 'fantasy', '2026-02-10'],
  ['The Invisible Man', 'H. G. Wells', 'fantasy', '2026-03-23'],
  ['Peter Pan', 'J. M. Barrie', 'fantasy', '2026-04-15'],
  ['The Wonderful Wizard of Oz', 'L. Frank Baum', 'fantasy', '2026-06-16'],
  ['A Christmas Carol', 'Charles Dickens', 'fantasy', '2026-12-20'],
  ['The Sign of the Four', 'Arthur Conan Doyle', 'crime', '2026-03-14'],
  ['The Memoirs of Sherlock Holmes', 'Arthur Conan Doyle', 'crime', '2026-05-12'],
  ['The Woman in White', 'Wilkie Collins', 'crime', '2026-08-20'],
  ['The Innocence of Father Brown', 'G. K. Chesterton', 'crime', '2026-09-25'],
  ['A Study in Scarlet', 'Arthur Conan Doyle', 'crime', '2026-10-20'],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { token } = await (await fetch(ORIGIN + '/api/bootstrap')).json();
async function post(route, body) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(ORIGIN + route, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Bookshelf-Token': token },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (res.ok) return json;
    if (attempt === 3 || json.code !== 'COVER_UNAVAILABLE') throw new Error(JSON.stringify(json));
    await sleep(2000);
  }
}
const state = async () => (await fetch(ORIGIN + '/api/state')).json();
const command = async (cmd) =>
  post('/api/commands', { command: cmd, expectedRevision: (await state()).revision });

/** The work and the cover of its best-matching edition published up to 1940. */
async function oldEdition(title, author) {
  const q = `${title} ${author.split(' ').at(-1)} publish_year:[1700 TO 1940]`;
  const url =
    'https://openlibrary.org/search.json?q=' +
    encodeURIComponent(q) +
    '&fields=key,editions,editions.cover_i,editions.publish_year&limit=5';
  const data = await (await fetch(url, { headers: AGENT })).json();
  for (const doc of data.docs ?? []) {
    const edition = doc.editions?.docs?.[0];
    if (edition?.cover_i && edition.publish_year?.[0] <= 1940)
      return { work: doc.key, cover: edition.cover_i, year: String(edition.publish_year[0]) };
  }
  // The search index misses some Polish editions: walk the editions of the work the app itself finds.
  const hits = await (
    await fetch(ORIGIN + '/api/search?q=' + encodeURIComponent(`${title} ${author}`))
  ).json();
  const work = hits.find((hit) => hit.id?.startsWith('/works/'));
  if (!work) return null;
  const editions = await (
    await fetch(
      `https://openlibrary.org${work.id}/editions.json?limit=200&fields=covers,publish_date`,
      {
        headers: AGENT,
      },
    )
  ).json();
  const year = (date) => Number(String(date ?? '').match(/\b1[5-9]\d\d\b/)?.[0] ?? NaN);
  const old = (editions.entries ?? [])
    .map((e) => ({ year: year(e.publish_date), cover: e.covers?.find((c) => c > 0) }))
    .filter((e) => e.cover && e.year <= 1940)
    .sort((a, b) => a.year - b.year)[0];
  // Last resort: the cover the app would pick. Check such books by eye before taking screenshots.
  return {
    work: work.id,
    cover: old?.cover ?? work.coverId ?? null,
    year: String(old?.year ?? work.publicationYear ?? '') || null,
  };
}

for (const [title, author, shelf, readDate, fixedCover] of BOOKS) {
  const current = await state();
  if (current.books.some((b) => b.title === title)) continue;
  const found = fixedCover === null ? null : await oldEdition(title, author);
  const cover = fixedCover ?? found?.cover ?? null;
  const coverId = cover ? (await post('/api/covers', { catalogCoverId: cover })).coverId : null;
  const existing = current.shelves.find((s) => s.id === shelf || s.name === shelf);
  await command({
    type: 'addBook',
    newShelfName: existing ? null : shelf,
    draft: {
      title,
      authors: [author],
      isbn: null,
      pageCount: null,
      subjects: [],
      shelfId: existing?.id ?? null,
      status: 'read',
      readDate,
      provider: found ? 'openlibrary' : null,
      providerId: found?.work ?? null,
      publisher: null,
      publicationYear: found?.year ?? null,
      language: null,
      coverId,
      // Spines are composed from the saved cover; the palette only backs the colour picker.
      palette: [],
      spineStyle: makeSpine({ title, authors: [author] }).spineStyle,
    },
  });
  console.log((coverId ? 'cover ' : 'NO COVER ') + title);
  await sleep(400);
}
const final = await state();
if (final.shelves.some((s) => s.id === 'other') && !final.books.some((b) => b.shelfId === 'other'))
  await command({ type: 'deleteShelf', id: 'other' });
console.log((await state()).books.length + ' books');
