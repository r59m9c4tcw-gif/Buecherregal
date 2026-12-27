// @ts-nocheck
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { install, response, root, state } from "../mock/runtime.mjs"
import * as backup from "../../Buecherregal/lib/backup"
import { coverPath, coversDirectory, downloadCover, temporaryPath } from "../../Buecherregal/lib/covers"
import { fileStamp, formatDay, fromDay, isDay, toDay } from "../../Buecherregal/lib/dates"
import { languageFromCode, languageOfIsbn, languageSummary, languagesIn } from "../../Buecherregal/lib/language"
import { groupEditions, parseDnbHits, parseOpenLibraryHits, searchBooks } from "../../Buecherregal/lib/search"
import { SCHEMA_VERSION, readFile, writeFile } from "../../Buecherregal/lib/schema"
import { earlierStates, keepTodaysState, loadAll } from "../../Buecherregal/lib/storage"
import { APP_VERSION } from "../../Buecherregal/lib/version"
import { findIsbn, normalizeIsbn, readIsbn } from "../../Buecherregal/lib/isbn"
import { lookupIsbn, parseBlurb, parseDnb, parseGoogle, parseOpenLibrary } from "../../Buecherregal/lib/lookup"
import { filterBooks, formatNumber, nextRating, reviewYear, reviewYears, withStatus, lastLanguageFor } from "../../Buecherregal/lib/query"
import { library } from "../../Buecherregal/lib/store"
import { emptyBook } from "../../Buecherregal/lib/types"

install()
console.log = () => {}

const book = (changes = {}) => ({ ...emptyBook(UUID.string(), Date.now()), title: "Buch", ...changes })

/** PNG-Kopf mit Maßen, aufgefüllt auf eine glaubwürdige Größe */
function png(width, height) {
  const b = Buffer.alloc(900)
  b.writeUInt32BE(0x89504e47, 0)
  b.writeUInt32BE(width, 16)
  b.writeUInt32BE(height, 20)
  return b
}
function coverFile(width = 300, height = 450) {
  const file = temporaryPath(".jpg")
  fs.writeFileSync(file, png(width, height))
  return file
}

test("ISBN: Schreibweisen, Prüfziffer, ISBN-10", () => {
  assert.equal(normalizeIsbn("978-3-551-55167-2"), "9783551551672")
  assert.equal(normalizeIsbn("3-551-55167-7"), "9783551551672")
  assert.equal(normalizeIsbn("080442957X"), "9780804429573")
  assert.equal(normalizeIsbn("080442957x"), "9780804429573")
  assert.equal(normalizeIsbn("9783551551673"), null)
  assert.equal(normalizeIsbn("4006381333931"), null, "normaler Produkt-Barcode")
  assert.equal(normalizeIsbn(""), null)
})

test("ISBN aus erkanntem Text lesen", async () => {
  const isbn = "9783551551672"
  assert.equal(findIsbn("Roman\nISBN 978-3-551-55167-2\n€ 26,00 [D]"), isbn)
  assert.equal(findIsbn("9 783551 551672"), isbn, "Ziffern unter dem Barcode")
  assert.equal(findIsbn("9\n783551\n551672\n01299"), isbn, "in Blöcke zerlegt, mit Preiscode")
  assert.equal(findIsbn("ISBN 978–3–551–55167–2"), isbn, "lange Striche")
  assert.equal(findIsbn("ISBN 978-3-S5I-55l67-2"), isbn, "verwechselte Zeichen")
  assert.equal(findIsbn("ISBN 3-551-55167-7"), isbn, "zehnstellig")
  assert.equal(findIsbn("ISBN 978-3-551-55167-3"), null, "falsche Prüfziffer")
  assert.equal(findIsbn("Tel. 3-551-55167-7, 4006381333931, € 12,99"), null)
  assert.equal(findIsbn("978-3-551-55167-3 und 978-3-551-55167-2"), isbn, "die gültige von zweien")
  state.recognized = { text: "a\n9 783551 551672", candidates: [{ content: "a" }, { content: "9 783551 551672" }] }
  assert.equal(await readIsbn({}), isbn)
  state.recognized = { text: "nichts", candidates: [] }
  assert.equal(await readIsbn({}), null)
})

test("Datum: Hin und zurück, Anzeige, ungültige Werte", () => {
  for (const day of ["2024-02-29", "2026-03-29", "2026-10-25", "1999-12-31"]) assert.equal(toDay(fromDay(day)), day)
  assert.equal(formatDay("2026-03-04"), "4. März 2026")
  assert.equal(formatDay("2015"), "2015")
  assert.ok(isDay("2024-02-29"))
  assert.ok(!isDay("2023-02-29"))
  assert.ok(!isDay("2023-13-01"))
  assert.match(fileStamp(Date.now()), /^\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d$/)
})

test("Sterne: ganz, halb, leer", () => {
  assert.equal(nextRating(0, 4), 4)
  assert.equal(nextRating(4, 4), 3.5)
  assert.equal(nextRating(3.5, 4), 0)
  assert.equal(nextRating(3.5, 2), 2)
  assert.equal(nextRating(0.5, 1), 0)
})

test("Zahlen auf Deutsch", () => {
  assert.equal(formatNumber(1234567), "1.234.567")
  assert.equal(formatNumber(4.25, 1), "4,3")
  assert.equal(formatNumber(4, 1), "4")
  assert.equal(formatNumber(1204.5, 1), "1.204,5")
})

test("Filter: Suche, mehrere Tags, Status, Sortierung", () => {
  const tags = [{ id: "k", name: "Krimi" }, { id: "s", name: "Sommer" }]
  const books = [
    book({ title: "Der Prozess", authors: "Franz Kafka", tagIds: ["k"], finishedAt: "2020", rating: 3 }),
    book({ title: "Café Größenwahn", authors: "Zoë Beck", tagIds: ["k", "s"], finishedAt: "2024-05-01", rating: 5 }),
    book({ title: "Anfang", authors: "", status: "want" }),
    book({ title: "Offen", authors: "A. Adler", status: "reading" }),
  ]
  const find = f => filterBooks(books, tags, { search: "", status: null, language: null, tagIds: [], sort: "title", ...f }).map(b => b.title)
  assert.deepEqual(find({ search: "cafe" }), ["Café Größenwahn"])
  assert.deepEqual(find({ search: "kafka prozess" }), ["Der Prozess"])
  assert.deepEqual(find({ search: "groessenwahn" }), [])
  assert.deepEqual(find({ search: "sommer" }), ["Café Größenwahn"], "Tagname")
  assert.deepEqual(find({ tagIds: ["k"] }), ["Café Größenwahn", "Der Prozess"])
  assert.deepEqual(find({ tagIds: ["k", "s"] }), ["Café Größenwahn"])
  assert.deepEqual(find({ status: "want" }), ["Anfang"])
  assert.deepEqual(find({}), ["Anfang", "Café Größenwahn", "Offen", "Der Prozess"], "Artikel zählen nicht")
  assert.deepEqual(find({ sort: "finished" }), ["Offen", "Café Größenwahn", "Der Prozess", "Anfang"])
  assert.deepEqual(find({ sort: "author" }), ["Offen", "Café Größenwahn", "Der Prozess", "Anfang"])
  assert.equal(find({ sort: "rating" })[0], "Café Größenwahn")
})

test("Rückblick", () => {
  const books = [
    book({ finishedAt: "2025-01-10", pages: 100, rating: 4 }),
    book({ finishedAt: "2025-01-30", pages: 250, rating: 2.5 }),
    book({ finishedAt: "2025", pages: null }),
    book({ finishedAt: "2019-07-01", pages: 10 }),
    book({ finishedAt: null, pages: 1 }),
    book({ finishedAt: "2025-02-01", status: "reading", pages: 999 }),
  ]
  assert.deepEqual(reviewYears(books), [2025, 2019])
  const year = reviewYear(books, 2025)
  assert.equal(year.count, 3)
  assert.equal(year.pages, 350)
  assert.equal(year.averageRating, 3.25)
  assert.equal(year.months[0], 2)
  assert.equal(year.withoutMonth, 1)
  assert.equal(year.favorites.length, 1)
  assert.equal(reviewYear(books, null).count, 5)
  assert.equal(reviewYear([], null).averageRating, null)
})

test("Statuswechsel setzt Daten, überschreibt aber keine", () => {
  assert.equal(withStatus(book({ status: "want" }), "reading", "2026-01-02").startedAt, "2026-01-02")
  assert.equal(withStatus(book({ status: "reading" }), "read", "2026-01-02").finishedAt, "2026-01-02")
  assert.equal(withStatus(book({ status: "reading", finishedAt: "2019" }), "read", "2026-01-02").finishedAt, "2019")
})

const DNB = (fields, isbn = "9783551551672") => `<?xml version="1.0"?><searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/"><records><record><recordData>
<record xmlns="http://www.loc.gov/MARC21/slim" type="Bibliographic"><leader>00000</leader><controlfield tag="001">1</controlfield>
<datafield tag="020" ind1=" " ind2=" "><subfield code="a">${isbn}</subfield></datafield>${fields}</record></recordData></record></records></searchRetrieveResponse>`

test("DNB: MARC21 lesen", () => {
  const info = parseDnb(DNB(`
<datafield tag="100" ind1="1" ind2=" "><subfield code="a">Zeh, Juli</subfield><subfield code="4">aut</subfield></datafield>
<datafield tag="245" ind1="1" ind2="0"><subfield code="a">\u0098Die\u009c Stille &amp; das Meer</subfield><subfield code="b">Roman | Der Bestseller</subfield></datafield>
<datafield tag="264" ind1=" " ind2="1"><subfield code="a">Berlin</subfield><subfield code="b">Verlag X</subfield><subfield code="c">[2019]</subfield></datafield>
<datafield tag="300" ind1=" " ind2=" "><subfield code="a">334 Seiten</subfield><subfield code="c">20 cm</subfield></datafield>
<datafield tag="700" ind1="1" ind2=" "><subfield code="a">Muster, Ute</subfield><subfield code="4">trl</subfield></datafield>
<datafield tag="700" ind1="1" ind2=" "><subfield code="a">Urban, Simon</subfield><subfield code="4">aut</subfield></datafield>`), "9783551551672")
  assert.equal(info.title, "Die Stille & das Meer")
  assert.equal(info.subtitle, "Roman")
  assert.equal(info.authors, "Juli Zeh, Simon Urban")
  assert.equal(info.publisher, "Verlag X")
  assert.equal(info.year, 2019)
  assert.equal(info.pages, 334)
  assert.equal(parseDnb("<searchRetrieveResponse><numberOfRecords>0</numberOfRecords></searchRetrieveResponse>", "x"), null)
})

test("Klappentext: HTML wird zu lesbarem Text", () => {
  assert.equal(
    parseBlurb('<html><head><title>x</title></head><body><div><p>Eins &amp;\n zwei.</p><br/><p>Drei<br />Vier</p><br/>Quelle/Source: <a href="x">b</a></div></body></html>'),
    "Eins & zwei.\n\nDrei\nVier",
  )
})

test("Open Library und Google", () => {
  const ol = parseOpenLibrary({ "ISBN:1": { title: "T", authors: [{ name: "A" }, { name: "B" }], publishers: [{ name: "P" }], publish_date: "May 1998", number_of_pages: 12, cover: { large: "https://x/l.jpg" } } }, "1")
  assert.deepEqual([ol.authors, ol.publisher, ol.year, ol.pages, ol.coverUrls[0]], ["A, B", "P", 1998, 12, "https://x/l.jpg"])
  assert.equal(parseOpenLibrary({}, "1"), null)
  const google = parseGoogle({ items: [{ volumeInfo: { title: "T", description: "D", pageCount: 0, publishedDate: "2001-02", imageLinks: { thumbnail: "http://g/c?id=1&edge=curl" } } }] })
  assert.deepEqual([google.description, google.pages, google.year], ["D", null, 2001])
  assert.ok(google.coverUrls.every(url => url.startsWith("https://")))
  assert.equal(parseGoogle({ totalItems: 0 }), null)
})

test("Suche: nicht erreichbar, nichts gefunden, eine Quelle fällt aus", async () => {
  state.fetch = async () => { throw new Error("offline") }
  assert.equal((await lookupIsbn("9783551551672")).kind, "unreachable")
  state.fetch = async url => (url.includes("dnb") ? response("", false) : response("{}"))
  assert.equal((await lookupIsbn("9783551551672")).kind, "unreachable", "DNB fehlt, also nicht „nichts gefunden“")
  let tries = 0
  state.fetch = async url => {
    if (url.includes("/blurb/")) return response("<p>Text</p>")
    if (url.includes("dnb")) return ++tries === 1 ? response("", false) : response(DNB(`<datafield tag="245"><subfield code="a">Da</subfield></datafield><datafield tag="856"><subfield code="u">https://services.dnb.de/plus/idn/1/blurb/</subfield></datafield>`))
    return response("{}")
  }
  const second = await lookupIsbn("9783551551672")
  assert.deepEqual([second.info.title, second.info.description], ["Da", "Text"], "zweiter Versuch, mit Klappentext")
  state.fetch = async url => response(url.includes("dnb") ? "<x/>" : "{}")
  assert.equal((await lookupIsbn("9783551551672")).kind, "notFound")
  state.fetch = async url => {
    if (url.includes("dnb")) return response("", false)
    if (url.includes("google")) return response("{}", false)
    return response(JSON.stringify({ "ISBN:9783551551672": { title: "Da" } }))
  }
  const result = await lookupIsbn("9783551551672")
  assert.equal(result.info.title, "Da")
  assert.ok(result.info.coverUrls[0].includes("dnb"))
})

// ---------------------------------------------------------------- Sprache

test("Sprache: Kürzel, ISBN, Zusammenfassung, Filter", () => {
  assert.deepEqual(["ger", "de", "DEU", "eng", "en-GB", "fre", "und", "", undefined].map(languageFromCode), ["de", "de", "de", "en", "en", "other", null, null, null])
  assert.deepEqual(["9783442719761", "9781784708245", "9782070360024"].map(languageOfIsbn), ["de", "en", null])
  const tags = [{ id: "k", name: "Krimi" }]
  const books = [
    book({ title: "A", language: "de", tagIds: ["k"] }), book({ title: "B", language: "en", tagIds: ["k"] }),
    book({ title: "C", language: "en" }), book({ title: "D" }),
  ]
  assert.equal(languageSummary(books), "2 Englisch, 1 Deutsch")
  assert.equal(languageSummary([books[3]]), "")
  assert.deepEqual(languagesIn(books), ["de", "en", "none"])
  const find = f => filterBooks(books, tags, { search: "", status: null, language: null, tagIds: [], sort: "title", ...f }).map(b => b.title).join("")
  assert.equal(find({}), "ABCD")
  assert.equal(find({ language: "en" }), "BC")
  assert.equal(find({ language: "en", tagIds: ["k"] }), "B")
  assert.equal(find({ language: "en", search: "krimi" }), "B")
  assert.equal(find({ search: "englisch krimi" }), "B")
  assert.equal(find({ language: "none" }), "D")
})

test("Sprache: Was lese ich bei dieser Autorin?", () => {
  const books = [
    book({ authors: "J. K. Rowling", language: "de", finishedAt: "2020" }),
    book({ authors: "J.K. Rowling, Jemand Anders", language: "en", finishedAt: "2024-03-01" }),
    book({ authors: "J.K. Rowling", language: "de", status: "want" }),
    book({ authors: "J.K. Rowling", finishedAt: "2026" }),
    book({ authors: "", language: "de", finishedAt: "2026" }),
  ]
  assert.deepEqual(lastLanguageFor(books, "J. K. Rowling"), { name: "J. K. Rowling", language: "en" })
  assert.equal(lastLanguageFor(books, "Rowling"), null)
  assert.equal(lastLanguageFor(books, ""), null)
})

test("Sprache kommt beim Laden mit, sonst aus der ISBN", async () => {
  const dnb = language => DNB(`<datafield tag="041"><subfield code="a">${language}</subfield><subfield code="a">fre</subfield></datafield><datafield tag="245"><subfield code="a">Da</subfield></datafield>`)
  state.fetch = async url => response(url.includes("dnb") ? dnb("eng") : "{}")
  assert.equal((await lookupIsbn("9783551551672")).info.language, "en", "englisches Buch aus deutschem Verlag")
  state.fetch = async url => response(url.includes("dnb") ? "<x/>" : url.includes("google") ? "{}" : JSON.stringify({ "ISBN:9781784708245": { title: "Da" } }))
  assert.equal((await lookupIsbn("9781784708245")).info.language, "en")
})

// ---------------------------------------------------------------- Titelsuche

const HIT = ({ title, author = "Zeh, Juli", isbn, year = "2020", note = "Broschur : EUR 12.00 (DE)" }) => `<record><recordData><record xmlns="http://www.loc.gov/MARC21/slim" type="Bibliographic">
${isbn ? `<datafield tag="020" ind1=" " ind2=" "><subfield code="a">${isbn}</subfield><subfield code="c">${note}</subfield><subfield code="9">978-x</subfield></datafield>` : ""}
<datafield tag="100" ind1="1" ind2=" "><subfield code="a">${author}</subfield><subfield code="4">aut</subfield></datafield>
<datafield tag="245" ind1="1" ind2="0"><subfield code="a">${title}</subfield></datafield>
<datafield tag="264" ind1=" " ind2="1"><subfield code="b">btb</subfield><subfield code="c">${year}</subfield></datafield></record></recordData></record>`
const HITS = (hits, total = hits.length) => `<searchRetrieveResponse><numberOfRecords>${total}</numberOfRecords><records>${hits.map(HIT).join("")}</records></searchRetrieveResponse>`
const OL_HITS = JSON.stringify({ numFound: 2, docs: [
  { title: "The Overstory", author_name: ["Richard Powers", "Richard Powers"], editions: { docs: [{ title: "Overstory", isbn: ["1784708240"], publisher: ["Penguin"], publish_date: ["May 2019"], cover_i: 7 }] } },
  { title: "Ohne ISBN", editions: { docs: [{ title: "Ohne ISBN" }] } },
  { title: "Ohne Ausgabe" },
] })

test("Titelsuche: Antworten lesen", () => {
  const { editions, total } = parseDnbHits(HITS([
    { title: "\u0098Der\u009c Wal", isbn: "9783442719761", year: "März 2020" },
    { title: "Hochschulschrift ohne ISBN" },
    { title: "Fest", isbn: "9783630874876", note: "Pp. : EUR 25.00" },
  ], 285))
  assert.equal(total, 285)
  assert.deepEqual(editions.map(e => [e.isbn, e.info.title, e.info.authors, e.info.year, e.binding]), [
    ["9783442719761", "Der Wal", "Juli Zeh", 2020, "Taschenbuch"],
    ["9783630874876", "Fest", "Juli Zeh", 2020, "Gebunden"],
  ])
  const [hit, ...rest] = parseOpenLibraryHits(JSON.parse(OL_HITS)).editions
  assert.deepEqual([hit.isbn, hit.info.title, hit.info.authors, hit.info.year], ["9781784708245", "Overstory", "Richard Powers", 2019])
  assert.equal(rest.length, 0)
  assert.deepEqual(parseOpenLibraryHits({}).editions, [])
})

test("Titelsuche: Ausgaben zusammenfassen und ordnen", () => {
  const { editions } = parseDnbHits(HITS([
    { title: "Fragen zu Corpus Delicti", isbn: "9783442719846", year: "2026" },
    { title: "Corpus Delicti", author: "Fremd, Ute", isbn: "9783551551672", year: "2025" },
    { title: "Corpus Delicti", isbn: "9783442719761", year: "2010" },
    { title: "Corpus delicti", isbn: "9783442715732", year: "2024" },
    { title: "Corpus Delicti", isbn: "9783442715732", year: "2024" },
  ]))
  const order = query => groupEditions(structuredClone(editions), query).map(w => [w.title, w.authors, w.editions.map(e => e.info.year)])
  assert.deepEqual(order({ title: "corpus delicti", author: "" })[0], ["Corpus Delicti", "Juli Zeh", [2024, 2010]])
  assert.deepEqual(order({ title: "corpus delicti", author: "zeh" }).map(w => w[1]), ["Juli Zeh", "Juli Zeh", "Ute Fremd"])
  assert.equal(order({ title: "", author: "Ute Fremd" })[0][1], "Ute Fremd")
})

test("Titelsuche: Anfragen, Ausfälle, nichts gefunden", async () => {
  const urls = []
  const serve = (dnb, openLibrary) => {
    urls.length = 0
    state.fetch = async url => {
      urls.push(decodeURIComponent(url))
      const body = url.includes("dnb.de") ? dnb : openLibrary
      return body === null ? response("", false) : response(typeof body === "function" ? body(decodeURIComponent(url)) : body)
    }
  }
  const query = { language: "all", title: 'L\'été: "Wal" or (x*)', author: "J.K. Müller" }
  const wal = HITS([{ title: "Wal", isbn: "9783442719761" }], 500)

  serve(wal, OL_HITS)
  const found = await searchBooks(query)
  assert.deepEqual([found.kind, found.works.length, found.more, found.incomplete], ["found", 2, true, false])
  const dnb = urls.find(url => url.includes("dnb.de"))
  assert.ok(dnb.includes('query=TIT="L" and TIT="été" and TIT="Wal" and TIT="or" and TIT="x" and PER="J" and PER="K" and PER="Müller" and MAT=books and SPR=ger&'))
  assert.ok(urls.some(url => url.includes("q=title:(l été wal or x) AND author:(j k müller)&")))

  serve(url => (url.includes("SPR=ger") ? HITS([]) : wal), "{}")
  assert.equal((await searchBooks(query)).works[0].title, "Wal", "ohne deutsche Ausgabe in allen Sprachen suchen")

  serve(HITS([]), OL_HITS)
  await searchBooks({ ...query, language: "en" })
  assert.ok(urls.some(url => url.includes("MAT=books and SPR=eng&")) && urls.some(url => url.includes(" AND language:eng&limit=40&")))
  assert.equal(urls.length, 2, "auf Englisch heißt nur auf Englisch")

  serve(null, OL_HITS)
  assert.equal((await searchBooks(query)).incomplete, true)
  serve(HITS([]), "{}")
  assert.equal((await searchBooks(query)).kind, "notFound")
  serve(HITS([]), null)
  assert.equal((await searchBooks(query)).kind, "unreachable")
})

test("Cover: Platzhalter überspringen, größtes nehmen", async () => {
  const seen = []
  const serve = sizes => {
    state.fetch = async url => {
      seen.push(url)
      return sizes[url] ? response(png(...sizes[url])) : response("", false)
    }
  }
  serve({ b: [1, 1], c: [120, 180], d: [150, 220] })
  assert.equal(UIImage.fromFile(await downloadCover(["a", "b", "c", "d"])).width, 150)
  seen.length = 0
  serve({ a: [400, 600], b: [900, 1200] })
  await downloadCover(["a", "b"])
  assert.deepEqual(seen, ["a"], "gutes Bild reicht")
  serve({})
  assert.equal(await downloadCover(["a"]), null)
})

test("Regal: speichern, Cover tauschen, Tags, löschen, neu laden", async () => {
  await library.load()
  assert.equal(library.error, null)
  assert.ok(library.ready)

  const krimi = await library.addTag(" Krimi ")
  assert.equal((await library.addTag("KRIMI")).id, krimi.id, "kein doppelter Tag")
  const oel = await library.addTag("Öl")
  assert.equal((await library.addTag("öl")).id, oel.id, "auch bei Umlauten")
  await assert.rejects(library.renameTag(oel.id, "krimi"), /gibt es schon/)
  await library.renameTag(oel.id, "Öle")

  const first = await library.save(book({ title: "O'Neill; DROP TABLE books", rating: 3.5, finishedAt: "2015", tagIds: [krimi.id, oel.id] }), coverFile())
  const second = await library.save(book({ title: "Zwei" }))
  assert.ok(fs.existsSync(coverPath(first.cover)))

  const changed = await library.save({ ...first, rating: 4 }, coverFile())
  assert.notEqual(changed.cover, first.cover)
  assert.equal((await library.save({ ...changed, notes: "x" })).cover, changed.cover, "Cover bleibt")

  await library.setTagMembers(krimi.id, new Set([second.id]))
  await library.load()
  assert.deepEqual(library.book(first.id).tagIds, [oel.id])
  assert.deepEqual(library.book(second.id).tagIds, [krimi.id])
  assert.equal(library.book(first.id).rating, 4)
  assert.equal(library.book(first.id).finishedAt, "2015")

  await library.removeTag(krimi.id)
  await library.remove(first.id)
  await library.load()
  assert.deepEqual(library.books.map(b => [b.title, b.tagIds]), [["Zwei", []]])
})

test("Datei: Abbruch, Beschädigung, doppelt geöffnet", async () => {
  const folder = path.join(root, "group", "Buecherregal")
  const files = () => fs.readdirSync(folder).filter(f => /^buecher-/.test(f)).sort()
  const number = name => Number(name.slice(8, 16))
  const inFormat = data => writeFile(data)
  const put = (n, content) => fs.writeFileSync(path.join(folder, `buecher-${String(n).padStart(8, "0")}.json`), content)
  const titles = async () => (await loadAll()).books.map(b => b.title).sort()
  assert.equal(files().length, 2, "aktueller Stand und eine Reserve")

  // Schreiben bricht ab: nichts geht verloren, auch nicht in der Anzeige.
  const { rename, writeAsString } = FileManager
  for (const broken of ["rename", "writeAsString"]) {
    FileManager[broken] = async () => { throw new Error("kein Platz") }
    await assert.rejects(library.save(book({ title: "Verloren" })), /kein Platz/)
    Object.assign(FileManager, { rename, writeAsString })
    assert.deepEqual(library.books.map(b => b.title), ["Zwei"])
    assert.deepEqual(await titles(), ["Zwei"])
  }

  // Neueste Datei kaputt: die Reserve springt ein, danach geht es normal weiter.
  const newest = number(files().at(-1))
  put(newest + 1, '{"version":1,"boo')
  assert.deepEqual(await titles(), ["Zwei"])
  await library.save(book({ title: "Drei" }))
  assert.deepEqual(await titles(), ["Drei", "Zwei"])
  assert.equal(number(files().at(-1)), newest + 2)

  // Ein zweites Fenster hat inzwischen gespeichert: sein Buch bleibt erhalten.
  const elsewhere = await loadAll()
  put(newest + 3, inFormat({ tags: elsewhere.tags, books: [...elsewhere.books, book({ title: "Vom anderen Fenster" })] }))
  await library.save(book({ title: "Vier" }))
  assert.deepEqual(await titles(), ["Drei", "Vier", "Vom anderen Fenster", "Zwei"])

  // Viele Änderungen gleichzeitig: keine überholt die andere.
  await Promise.all(Array.from({ length: 20 }, (_, i) => library.save(book({ title: `Gleichzeitig ${i}` }))))
  assert.equal((await titles()).length, 24)
  assert.equal(files().length, 2)

  // Neuere Version und Totalschaden: melden, nichts überschreiben.
  const good = files()
  const last = number(good.at(-1))
  put(last + 1, JSON.stringify({ version: 99, books: [], tags: [] }))
  await library.load()
  assert.match(library.error, /neueren Version/)
  await assert.rejects(library.save(book()), /neueren Version/)
  fs.rmSync(path.join(folder, `buecher-${String(last + 1).padStart(8, "0")}.json`))
  const saved = good.map(f => [f, fs.readFileSync(path.join(folder, f))])
  put(last + 1, "")
  good.forEach(f => fs.writeFileSync(path.join(folder, f), "kaputt"))
  await library.load()
  assert.match(library.error, /beschädigt/)
  fs.rmSync(path.join(folder, `buecher-${String(last + 1).padStart(8, "0")}.json`))
  saved.forEach(([f, content]) => fs.writeFileSync(path.join(folder, f), content))
  put(last + 1, saved.at(-1)[1])
  await library.load()
  assert.equal(library.error, null)
  for (const b of library.books.filter(b => b.title !== "Zwei")) await library.remove(b.id)
  assert.deepEqual(await titles(), ["Zwei"])
})

// ---------------------------------------------------------------- Versionen

const project = file => path.join(process.env.PROJEKT, file)
const example = name => fs.readFileSync(project(`dev/test/daten/${name}.json`), "utf8")

/** Alle Beispieldateien enthalten dieselben vier Bücher. */
function checkExample({ books, tags }, version = 1) {
  const names = b => b.tagIds.map(id => tags.find(t => t.id === id).name).sort()
  assert.deepEqual(tags.map(t => t.name).sort(), ["Krimi", "Noch leer", "Sommer in Italien"])
  assert.deepEqual(books.map(b => b.title), ["Die Uhrmacherin von Triest", "Moos", "Später", "Gerade dabei"])
  const { cover, tagIds, updatedAt, ...first } = books[0]
  assert.match(cover, /^[0-9A-F-]{36}\.jpg$/)
  assert.deepEqual(first, {
    id: "buch-1", title: "Die Uhrmacherin von Triest", subtitle: "Roman", authors: "Elena Marchetti", isbn: "9783551551672",
    language: "de", publisher: "Birkenverlag", year: 2019, pages: 356, description: "Zeile 1\nZeile 2", status: "read", rating: 4.5,
    startedAt: "2026-01-05", finishedAt: "2026-02-03", notes: "„Schön“ 🌻", createdAt: 1700000000000,
  })
  // Vor Format 3 gab es keine Sprache, dort verrät sie nur die ISBN.
  assert.deepEqual(books.map(b => b.language), version < 3 ? ["de", null, null, null] : ["de", null, "en", "other"])
  assert.deepEqual(books.map(names), [["Krimi", "Sommer in Italien"], ["Sommer in Italien"], [], []])
  assert.deepEqual(books.map(b => [b.status, b.startedAt, b.finishedAt]), [["read", "2026-01-05", "2026-02-03"], ["read", null, "2015"], ["want", null, null], ["reading", "2026-03-01", null]])
}

for (let version = 1; version <= SCHEMA_VERSION; version++) {
  for (const kind of ["daten", "sicherung"]) {
    test(`Format ${version} (${kind}) bleibt für immer lesbar`, () => {
      const { data, changed } = readFile(example(`v${version}-${kind}`))
      checkExample(data, version)
      assert.equal(changed, version < SCHEMA_VERSION)
      assert.deepEqual(readFile(writeFile(data)), { data, changed: false }, "danach stabil")
    })
  }
}

test("Geänderte Felder brauchen eine neue Formatnummer", () => {
  // Schlägt das fehl: SCHEMA_VERSION erhöhen und die Schritte in lib/schema.ts befolgen.
  const saved = JSON.parse(example(`v${SCHEMA_VERSION}-daten`))
  const now = JSON.parse(writeFile(readFile(example("v1-daten")).data))
  assert.equal(now.version, SCHEMA_VERSION)
  assert.deepEqual(Object.keys(now), Object.keys(saved))
  assert.deepEqual(Object.keys(now.books[0]), Object.keys(saved.books[0]))
  assert.deepEqual(Object.keys(now.tags[0]), Object.keys(saved.tags[0]))
  assert.deepEqual(Object.keys(emptyBook("x", 1)).sort(), Object.keys(saved.books[0]).sort())
})

test("Versionsnummern passen zusammen", () => {
  const { version } = JSON.parse(fs.readFileSync(project("Buecherregal/script.json"), "utf8"))
  assert.equal(APP_VERSION, version)
  assert.match(fs.readFileSync(project("CHANGELOG.md"), "utf8"), new RegExp(`^## ${version.replaceAll(".", "\\.")} `, "m"))
})

test("Umstellung auf Format 3 liest die Sprache aus der ISBN", () => {
  const isbns = ["9783551551672", "9780141036137", "9781784708245", "9782070360024", "9798600000000", "", undefined]
  const { data } = readFile(JSON.stringify({ format: "buecherregal", version: 2, tags: [], books: isbns.map((isbn, i) => ({ id: `${i}`, title: "T", isbn })) }))
  assert.deepEqual(data.books.map(b => b.language), ["de", "en", "en", null, null, null, null])
})

test("Fremde und beschädigte Angaben", () => {
  const read = file => readFile(JSON.stringify(file))
  for (const wrong of [[], null, 3, {}, { version: 2, books: [] }, { format: "anderes", version: 2, books: [] }, { format: "buecherregal", version: 0, books: [] }]) {
    assert.throws(() => read(wrong), /keine Bücherregal-Datei/)
  }
  assert.throws(() => read({ format: "buecherregal", version: SCHEMA_VERSION + 1, books: [] }), /neueren Version/)
  const { data: { books, tags }, changed } = read({
    format: "buecherregal", version: 2,
    tags: [{ id: "1", name: "X" }, { id: "2", name: " x " }, { id: "", name: "Y" }, null],
    books: [
      null, {}, { title: "  " }, { title: "", isbn: "9783551551672" },
      { id: "a", title: "A", rating: 99, status: "quatsch", finishedAt: "gestern", cover: "../../geheim.jpg", pages: "12", tagIds: ["1", "2", "3"] },
      { id: "a", title: "B" },
    ],
  })
  assert.ok(changed)
  assert.deepEqual(books.map(b => b.title), ["Ohne Titel", "A", "B"], "Buch mit ISBN bleibt auch ohne Titel")
  assert.notEqual(books[1].id, books[2].id)
  assert.deepEqual([books[1].rating, books[1].status, books[1].finishedAt, books[1].cover, books[1].pages], [5, "read", null, "geheim.jpg", null])
  assert.deepEqual(tags, [{ id: "1", name: "X" }])
  assert.deepEqual(books[1].tagIds, ["1"])
})

test("Update auf dem iPhone: Original ins Archiv, dann umstellen", async () => {
  const folder = path.join(root, "group", "Buecherregal")
  const keep = library.books, keepTags = library.tags
  const files = () => fs.readdirSync(folder).filter(f => /^buecher-/.test(f)).sort()
  const next = `buecher-${String(Number(files().at(-1).slice(8, 16)) + 1).padStart(8, "0")}.json`
  fs.writeFileSync(path.join(folder, next), example("v1-daten"))

  // Klappt das Archivieren nicht, wird auch nichts umgestellt.
  const { rename } = FileManager
  FileManager.rename = async () => { throw new Error("kein Platz") }
  await library.load()
  assert.match(library.error, /kein Platz/)
  assert.equal(fs.readFileSync(path.join(folder, next), "utf8"), example("v1-daten"))
  FileManager.rename = rename

  await library.load()
  assert.equal(library.error, null)
  checkExample(library)
  assert.equal(JSON.parse(fs.readFileSync(path.join(folder, files().at(-1)), "utf8")).version, SCHEMA_VERSION)
  const before = (await earlierStates()).filter(s => s.beforeUpdate)
  assert.equal(before.length, 1)
  assert.equal(fs.readFileSync(path.join(folder, "Archiv", before[0].name), "utf8"), example("v1-daten"), "unverändertes Original")
  await library.load()
  assert.equal((await earlierStates()).filter(s => s.beforeUpdate).length, 1, "nur einmal")
  await library.replace(keep, keepTags)
})

test("Tagesstände: zurückholen samt Cover, aufräumen", async () => {
  const realNow = Date.now
  const base = new Date(2027, 0, 1, 9).getTime()
  const day = n => { Date.now = () => base + n * 86400000 }
  const days = async () => (await earlierStates()).filter(s => !s.beforeUpdate).map(s => s.day)
  try {
    day(0)
    const treasure = await library.save(book({ title: "Schatz" }), coverFile(333, 500))
    day(1)
    await keepTodaysState()
    await library.remove(treasure.id) // aus Versehen
    await keepTodaysState()
    assert.equal((await days())[0], "2027-01-02")
    day(2)
    await keepTodaysState()
    assert.ok(fs.existsSync(coverPath(treasure.cover)), "Cover bleibt, solange ein Stand es braucht")
    const count = (await days()).length
    day(3)
    await keepTodaysState()
    assert.equal((await days()).length, count, "ohne Änderung kein neuer Stand")

    const [state] = (await earlierStates()).filter(s => s.day === "2027-01-02")
    const snapshot = await backup.readEarlier(state.name)
    await backup.restore(snapshot)
    await backup.discardSnapshot(snapshot)
    const back = library.books.find(b => b.title === "Schatz")
    assert.equal(UIImage.fromFile(coverPath(back.cover)).width, 333)

    await library.remove(back.id)
    for (let n = 4; n < 24; n++) {
      day(n)
      await library.save({ ...library.books[0], notes: `Tag ${n}` })
      await keepTodaysState()
    }
    assert.equal((await days()).length, 14)
    const used = library.books.filter(b => b.cover).length
    assert.equal(fs.readdirSync(coversDirectory()).length, used, "verwaiste Cover sind weg")
  } finally {
    Date.now = realNow
    fs.rmSync(iCloudFolder(), { recursive: true, force: true }) // Sicherungen aus der simulierten Zukunft
  }
})

const iCloudFolder = () => path.join(root, "icloud", "Bücherregal Sicherungen")

test("Sicherung: hin und zurück ist verlustfrei", async () => {
  const tag = await library.addTag("Lieblinge")
  await library.addTag("Leere Liste")
  await library.save(book({ title: "Mit Cover", notes: "Zeile 1\n„Zeile“ 2 🌻", rating: 4.5, startedAt: "2026-01-01", finishedAt: "2026-02-03", tagIds: [tag.id] }), coverFile(321, 480))
  const view = () => library.books
    .map(({ cover, tagIds, ...b }) => ({
      ...b,
      cover: cover && UIImage.fromFile(coverPath(cover)).width,
      tags: tagIds.map(id => library.tag(id).name),
    }))
    .sort((a, b) => (a.title < b.title ? -1 : 1))
  const before = view()

  await backup.backupToICloud()
  assert.ok(backup.lastBackup())
  const [file] = await backup.listBackups()
  assert.match(file.label, /^\d+\.\d+\.\d{4}, \d\d:\d\d Uhr$/)

  for (const b of [...library.books]) await library.remove(b.id)
  await library.save(book({ title: "Nur jetzt da" }), coverFile())
  await new Promise(done => setTimeout(done, 1100)) // Sicherungen heißen sekundengenau

  const snapshot = await backup.readBackup(file.path)
  await backup.restore(snapshot)
  await backup.discardSnapshot(snapshot)
  assert.deepEqual(view(), before)
  await library.load()
  assert.deepEqual(view(), before, "auch nach dem Neuladen")
  assert.deepEqual(library.tags.map(t => t.name), ["Leere Liste", "Lieblinge", "Öle"])

  const backups = await backup.listBackups()
  assert.equal(backups.length, 2, "der ersetzte Stand wurde vorher gesichert")
  const safety = await backup.readBackup(backups[0].path)
  assert.deepEqual(safety.books.map(b => b.title), ["Nur jetzt da"])
  await backup.discardSnapshot(safety)
  assert.deepEqual(fs.readdirSync(path.join(root, "tmp")).filter(f => !/\.(jpg|img)$/.test(f)), [], "temporäre Ordner aufgeräumt")
})

test("Sicherung: nur die eigenen alten Dateien werden aufgeräumt", async () => {
  for (let i = 10; i < 25; i++) fs.writeFileSync(path.join(iCloudFolder(), `Buecherregal 2020-01-${i} 10.00.00.zip`), "x")
  fs.writeFileSync(path.join(iCloudFolder(), ".Buecherregal 2021-01-01 10.00.00.zip.icloud"), "")
  fs.writeFileSync(path.join(iCloudFolder(), "Urlaub.zip"), "x")
  assert.ok((await backup.listBackups()).some(b => b.name === "Buecherregal 2021-01-01 10.00.00.zip"), "nicht geladene Datei")
  await backup.pruneBackups()
  assert.equal((await backup.listBackups()).length, 10)
  assert.ok(fs.existsSync(path.join(iCloudFolder(), "Urlaub.zip")))
})

test("Wiederherstellen: kaputte Dateien ändern nichts", async () => {
  const count = library.books.length
  const bad = path.join(iCloudFolder(), "Urlaub.zip")
  await assert.rejects(backup.readBackup(bad))
  await library.load()
  assert.equal(library.books.length, count)
})

test("Wiederherstellen: scheitert die Vorab-Sicherung, bleibt alles wie es ist", async () => {
  const before = (await loadAll()).books.length
  const [file] = await backup.listBackups()
  const snapshot = await backup.readBackup(file.path)
  const zip = FileManager.zip
  FileManager.zip = async () => { throw new Error("kein Platz") }
  await assert.rejects(backup.restore(snapshot), /kein Platz/)
  FileManager.zip = zip
  assert.equal((await loadAll()).books.length, before)
  await backup.discardSnapshot(snapshot)
})

test("Automatisch sichern: nur wenn an, fällig und geändert", async () => {
  const count = () => fs.readdirSync(iCloudFolder()).length
  const start = count()
  await backup.backupIfDue()
  assert.equal(count(), start, "ausgeschaltet")
  backup.setAutomatic(true)
  await backup.backupIfDue()
  assert.equal(count(), start, "heute schon gesichert")
  state.storage.set("letzteSicherung", Date.now() - 2 * 86400000)
  await library.save(book({ title: "Neu" }))
  await new Promise(done => setTimeout(done, 1100))
  await backup.backupIfDue()
  assert.ok(Date.now() - backup.lastBackup() < 5000)
  state.iCloud = false
  await assert.rejects(backup.backupToICloud(), /nicht verfügbar/)
  assert.deepEqual(await backup.listBackups(), [])
})

test("Viele Bücher bleiben schnell", async () => {
  state.iCloud = true
  const many = Array.from({ length: 3000 }, (_, i) => book({ title: `Buch ${i}`, authors: `Autorin ${i % 50}`, finishedAt: "2024-01-01" }))
  await library.replace(many, [])
  const start = performance.now()
  await library.load()
  filterBooks(library.books, [], { search: "autorin 7", status: "read", language: null, tagIds: [], sort: "title" })
  assert.ok(performance.now() - start < 1000)
  fs.rmSync(root, { recursive: true })
})
