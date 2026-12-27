import { normalizeIsbn } from "./isbn"
import { languageFromCode, languageOfIsbn } from "./language"
import { dnbInfo, dnbRecords, dnbUrl, firstYear, load, retryOnce } from "./lookup"
import { fold } from "./query"
import type { BookInfo } from "./types"

/**
 * Bücher nach Titel und Autor:in suchen, um an ihre ISBN zu kommen.
 * Die Deutsche Nationalbibliothek kennt die deutschen Ausgaben, Open Library ergänzt
 * fremdsprachige Bücher. Alle übrigen Angaben lädt danach lookupIsbn().
 */

/** Eine Ausgabe, z. B. das Taschenbuch von 2020 */
export type Edition = {
  isbn: string
  /** "Gebunden", "Taschenbuch" oder leer */
  binding: string
  /** Kleines Cover zum Wiedererkennen. Es kann fehlen. */
  thumbnail: string
  info: BookInfo
}

/** Alle gefundenen Ausgaben eines Buchs, neueste zuerst */
export type Work = { key: string; title: string; authors: string; editions: Edition[] }

export type Query = { title: string; author: string; language: "all" | "de" | "en" }

export type SearchResult =
  | {
    kind: "found"
    works: Work[]
    /** Es gibt mehr Treffer, als geladen wurden. */
    more: boolean
    /** Eine der beiden Quellen hat nicht geantwortet. */
    incomplete: boolean
  }
  | { kind: "notFound" }
  | { kind: "unreachable" }

type Hits = { editions: Edition[]; total: number }

const DNB_LIMIT = 100
/** Englische Bücher kennt vor allem Open Library. */
const openLibraryLimit = ({ language }: Query) => (language === "en" ? 40 : 20)

/** So heißen die Sprachen in beiden Katalogen. */
const CATALOG_CODE = { de: "ger", en: "eng" }

/** Nur Wörter und Zahlen, damit Satzzeichen nicht als Suchbefehl gelten. */
export const wordsIn = (text: string): string[] => text.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? []

export const canSearch = ({ title, author }: Pick<Query, "title" | "author">) => wordsIn(title + " " + author).length > 0

// ---------------------------------------------------------------- Quellen

function bindingOf(note: string): string {
  if (/festeinband|gebunden|\bgeb\.|\bpp\.|leinen|gewebe/i.test(note)) return "Gebunden"
  if (/broschur|taschenbuch|kart\.|\bpb\./i.test(note)) return "Taschenbuch"
  return ""
}

export function parseDnbHits(xml: string): Hits {
  const editions = dnbRecords(xml).flatMap(fields => {
    const info = dnbInfo(fields)
    if (!info) return []
    for (const field of fields) {
      if (field.tag !== "020") continue
      const value = (code: string) => field.subfields.find(s => s.code === code)?.value ?? ""
      const isbn = normalizeIsbn(value("a") || value("9"))
      if (isbn) {
        const { blurbUrl, ...rest } = info
        const thumbnail = `https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}`
        return [{ isbn, binding: bindingOf(value("c")), thumbnail, info: rest }]
      }
    }
    return []
  })
  return { editions, total: Number(/numberOfRecords>(\d+)</.exec(xml)?.[1] ?? 0) }
}

/** Open Library nennt zu jedem Buch die Ausgabe, die am besten zur Suche passt. */
export function parseOpenLibraryHits(json: any): Hits {
  const works: any[] = Array.isArray(json?.docs) ? json.docs : []
  const editions = works.flatMap(work => {
    const edition = work?.editions?.docs?.[0]
    const isbns: string[] = Array.isArray(edition?.isbn) ? edition.isbn.map(String) : []
    const isbn = isbns.map(normalizeIsbn).find(Boolean)
    if (!isbn || !edition.title) return []
    const authors: string[] = Array.isArray(work.author_name) ? work.author_name.map(String) : []
    return [{
      isbn,
      binding: "",
      thumbnail: edition.cover_i ? `https://covers.openlibrary.org/b/id/${edition.cover_i}-M.jpg` : "",
      info: {
        title: String(edition.title),
        subtitle: "",
        authors: [...new Set(authors)].slice(0, 3).join(", "),
        language: languageFromCode(edition.language?.[0]) ?? languageOfIsbn(isbn),
        publisher: String(edition.publisher?.[0] ?? ""),
        year: firstYear(edition.publish_date?.[0]),
        pages: null,
        description: "",
        coverUrls: [],
      },
    }]
  })
  return { editions, total: Number(json?.numFound ?? 0) }
}

async function searchDnb({ title, author, language }: Query): Promise<Hits> {
  // MAT=books: nur Gedrucktes, also keine Hörbücher und Filme
  const terms = [
    ...wordsIn(title).map(word => `TIT="${word}"`),
    ...wordsIn(author).map(word => `PER="${word}"`),
    "MAT=books",
  ]
  const ask = (query: string[]) => retryOnce(async () =>
    parseDnbHits(await (await load(dnbUrl(query.join(" and "), DNB_LIMIT))).text()))
  if (language !== "all") return ask([...terms, `SPR=${CATALOG_CODE[language]}`])
  const german = await ask([...terms, "SPR=ger"])
  return german.editions.length ? german : ask(terms)
}

function searchOpenLibrary(search: Query): Promise<Hits> {
  const { title, author, language } = search
  const part = (field: string, text: string) => {
    const words = wordsIn(text).map(word => word.toLowerCase())
    return words.length ? [`${field}:(${words.join(" ")})`] : []
  }
  const query = [
    ...part("title", title),
    ...part("author", author),
    ...(language === "all" ? [] : [`language:${CATALOG_CODE[language]}`]),
  ].join(" AND ")
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${openLibraryLimit(search)}` +
    "&fields=key,title,author_name,editions,editions.key,editions.title,editions.isbn,editions.language,editions.publisher," +
    "editions.publish_date,editions.cover_i"
  return retryOnce(async () => parseOpenLibraryHits(await (await load(url)).json()))
}

// ---------------------------------------------------------------- Ordnen

const plain = (text: string) => wordsIn(fold(text)).join(" ")

/** Fasst Ausgaben desselben Buchs zusammen und stellt die besten Treffer nach vorn. */
export function groupEditions(editions: Edition[], { title, author }: Pick<Query, "title" | "author">): Work[] {
  const works = new Map<string, Work>()
  const seen = new Set<string>()
  for (const edition of editions) {
    if (seen.has(edition.isbn)) continue
    seen.add(edition.isbn)
    const firstAuthor = plain(edition.info.authors.split(",")[0]).split(" ").sort().join(" ")
    const key = `${plain(edition.info.title)}|${firstAuthor}`
    const work = works.get(key) ??
      { key, title: edition.info.title, authors: edition.info.authors, editions: [] }
    work.editions.push(edition)
    works.set(key, work)
  }

  const wantedTitle = plain(title)
  const wantedAuthor = wordsIn(fold(author))
  const score = (work: Work) => {
    const found = plain(work.title)
    const words = plain(work.authors).split(" ")
    // Bücher über eine Autorin nennen sie auch, sollen aber hinter ihren eigenen stehen.
    const byAuthor = wantedAuthor.every(word => words.some(w => w.startsWith(word))) ? 10 : 0
    if (!wantedTitle) return byAuthor
    const byTitle = found === wantedTitle || found.replace(/^(der|die|das|ein|eine|the|a|an) /, "") === wantedTitle
      ? 3
      : found.startsWith(wantedTitle) ? 2 : ` ${found} `.includes(` ${wantedTitle} `) ? 1 : 0
    return byAuthor + byTitle
  }
  const newest = (work: Work) => work.editions[0].info.year ?? 0

  return [...works.values()]
    .map(work => {
      work.editions.sort((a, b) => (b.info.year ?? 0) - (a.info.year ?? 0))
      return { work, score: score(work) }
    })
    .sort((a, b) =>
      b.score - a.score ||
      // Viele Ausgaben sprechen für das bekanntere von zwei gleichnamigen Büchern.
      (wantedTitle ? b.work.editions.length - a.work.editions.length : 0) ||
      newest(b.work) - newest(a.work))
    .map(({ work }) => work)
}

export async function searchBooks(query: Query): Promise<SearchResult> {
  let failed = false
  const attempt = async (name: string, search: Promise<Hits>): Promise<Hits> => {
    try {
      return await search
    } catch (error) {
      console.log(`Titelsuche ${name}: ${error}`)
      failed = true
      return { editions: [], total: 0 }
    }
  }
  const [dnb, openLibrary] = await Promise.all([
    attempt("DNB", searchDnb(query)),
    attempt("Open Library", searchOpenLibrary(query)),
  ])
  const works = groupEditions([...dnb.editions, ...openLibrary.editions], query)
  if (!works.length) return { kind: failed ? "unreachable" : "notFound" }
  const more = dnb.total > DNB_LIMIT ||
    (query.language === "en" && openLibrary.total > openLibraryLimit(query))
  return { kind: "found", works, more, incomplete: failed }
}
