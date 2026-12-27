import { languageFromCode, languageOfIsbn } from "./language"
import type { BookInfo } from "./types"

/**
 * Buchdaten zu einer ISBN. Drei freie Quellen ohne Anmeldung:
 * - Deutsche Nationalbibliothek: praktisch alle deutschsprachigen Bücher
 * - Open Library: international
 * - Google Books: gute Beschreibungen, aber mit geteiltem Tageslimit und
 *   deshalb nur eine Ergänzung
 */

type Source = "dnb" | "openLibrary" | "google"

export type LookupResult =
  | { kind: "found"; info: BookInfo }
  | { kind: "notFound" }
  /** Offline, oder eine wichtige Quelle hat nicht geantwortet: Es kann das Buch trotzdem geben. */
  | { kind: "unreachable" }

const EMPTY: BookInfo = {
  title: "",
  subtitle: "",
  authors: "",
  language: null,
  publisher: "",
  year: null,
  pages: null,
  description: "",
  coverUrls: [],
}

const TIMEOUT_SECONDS = 12
const BLURB_URL = /^https:\/\/services\.dnb\.de\/plus\/idn\/\w+\/blurb\/?$/

export const firstYear = (text: unknown): number | null => {
  const match = /(1[4-9]|20)\d{2}/.exec(String(text ?? ""))
  return match ? Number(match[0]) : null
}

const positive = (value: unknown): number | null => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

// ---------------------------------------------------------------- DNB

function decodeXml(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    // Die DNB klammert Artikel wie "Die" in unsichtbare Steuerzeichen ein.
    .replace(/[\u0080-\u009f]/g, "")
    .normalize("NFC")
    .trim()
}

export type MarcField = { tag: string; subfields: { code: string; value: string }[] }

function parseMarcRecord(xml: string): MarcField[] {
  const fields: MarcField[] = []
  const fieldPattern = /<(?:\w+:)?datafield\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?datafield>/g
  const subfieldPattern = /<(?:\w+:)?subfield\b[^>]*\bcode="([^"]*)"[^>]*>([\s\S]*?)<\/(?:\w+:)?subfield>/g
  for (const [, attributes, body] of xml.matchAll(fieldPattern)) {
    const tag = /\btag="(\d{3})"/.exec(attributes)?.[1]
    if (!tag) continue
    fields.push({
      tag,
      subfields: [...body.matchAll(subfieldPattern)].map(([, code, value]) => ({
        code,
        value: decodeXml(value),
      })),
    })
  }
  return fields
}

/** "Zeh, Juli" → "Juli Zeh" */
function naturalName(name: string): string {
  const [last, first, ...rest] = name.split(",").map(part => part.trim())
  return first && !rest.length ? `${first} ${last}` : name
}

export const dnbUrl = (query: string, limit: number) =>
  "https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve" +
  `&query=${encodeURIComponent(query)}&recordSchema=MARC21-xml&maximumRecords=${limit}`

export function dnbRecords(xml: string): MarcField[][] {
  return [...xml.matchAll(/<(?:\w+:)?record\b[^>]*type="Bibliographic"[^>]*>([\s\S]*?)<\/(?:\w+:)?record>/g)]
    .map(([, body]) => parseMarcRecord(body))
}

type DnbInfo = BookInfo & { blurbUrl: string | null }

export function parseDnb(xml: string, isbn: string): DnbInfo | null {
  const records = dnbRecords(xml)
  if (!records.length) return null

  const digits = (text: string) => text.replace(/[^0-9X]/gi, "")
  // Lieber der Eintrag, der genau diese ISBN trägt (statt z. B. der E-Book-Ausgabe).
  const fields = records.find(record =>
    record.some(field => field.tag === "020" &&
      field.subfields.some(s => (s.code === "a" || s.code === "9") && digits(s.value).startsWith(isbn))),
  ) ?? records[0]
  return dnbInfo(fields)
}

export function dnbInfo(fields: MarcField[]): DnbInfo | null {
  const get = (tag: string, code: string): string => {
    for (const field of fields) {
      if (field.tag !== tag) continue
      const hit = field.subfields.find(s => s.code === code)
      if (hit) return hit.value
    }
    return ""
  }

  let title = get("245", "a").replace(/\s*[/:=]\s*$/, "")
  if (!title) return null
  // Bei mehrbändigen Werken steht der Name des Bandes in p, die Nummer in n.
  const part = [get("245", "n"), get("245", "p")].filter(Boolean).join(": ")
  if (part) title = `${title}. ${part}`

  const people = fields
    .filter(field => field.tag === "100" || field.tag === "700")
    .map(field => ({
      name: naturalName(field.subfields.find(s => s.code === "a")?.value ?? ""),
      roles: field.subfields.filter(s => s.code === "4").map(s => s.value),
      main: field.tag === "100",
    }))
    .filter(person => person.name)
  const authors = people.filter(person =>
    person.roles.length ? person.roles.includes("aut") : person.main)

  return {
    ...EMPTY,
    title,
    // Verlage hängen hinter "|" gern Werbung an: "Roman | Der große Bestseller"
    subtitle: get("245", "b").split(" | ")[0].replace(/\s*\/\s*$/, ""),
    authors: [...new Set((authors.length ? authors : people.slice(0, 1)).map(p => p.name))].join(", "),
    language: languageFromCode(get("041", "a")),
    publisher: get("264", "b") || get("260", "b"),
    year: firstYear(get("264", "c") || get("260", "c")),
    pages: positive(/(\d+)\s*(?:S\.|Seiten)/.exec(get("300", "a"))?.[1]),
    blurbUrl: fields
      .filter(field => field.tag === "856")
      .flatMap(field => field.subfields)
      .find(s => s.code === "u" && BLURB_URL.test(s.value))?.value ?? null,
  }
}

/** Klappentext: eine kleine HTML-Seite, von der nur der Text gebraucht wird. */
export function parseBlurb(html: string): string {
  const body = html.split(/Quelle\/Source:/)[0].replace(/<head[\s\S]*?<\/head>/i, "")
  return decodeXml(body.replace(/\s+/g, " ").replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<[^>]*>/g, ""))
    .replace(/&nbsp;/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
}

// ---------------------------------------------------------------- Open Library

export function parseOpenLibrary(json: any, isbn: string): BookInfo | null {
  const book = json?.[`ISBN:${isbn}`]
  if (!book?.title) return null
  const names = (list: any): string[] =>
    Array.isArray(list) ? list.map(item => String(item?.name ?? "")).filter(Boolean) : []
  return {
    ...EMPTY,
    title: String(book.title),
    subtitle: String(book.subtitle ?? ""),
    authors: [...new Set(names(book.authors))].join(", "),
    publisher: names(book.publishers)[0] ?? "",
    year: firstYear(book.publish_date),
    pages: positive(book.number_of_pages),
    coverUrls: typeof book.cover?.large === "string" ? [book.cover.large] : [],
  }
}

// ---------------------------------------------------------------- Google Books

export function parseGoogle(json: any): BookInfo | null {
  const book = json?.items?.[0]?.volumeInfo
  if (!book?.title) return null
  const image: unknown = book.imageLinks?.thumbnail
  const cover = typeof image === "string"
    ? image.replace(/^http:/, "https:").replace(/&edge=curl/, "")
    : null
  return {
    ...EMPTY,
    title: String(book.title),
    subtitle: String(book.subtitle ?? ""),
    authors: Array.isArray(book.authors) ? book.authors.join(", ") : "",
    language: languageFromCode(book.language),
    publisher: String(book.publisher ?? ""),
    year: firstYear(book.publishedDate),
    pages: positive(book.pageCount),
    description: String(book.description ?? ""),
    coverUrls: cover ? [`${cover}&fife=w600`, cover] : [],
  }
}

// ---------------------------------------------------------------- Zusammenführen

/** Nimmt für jedes Feld die erste Quelle, die etwas dazu weiß. */
export function mergeInfo(infos: BookInfo[], extraCovers: string[] = []): BookInfo {
  const pick = <K extends keyof BookInfo>(key: K): BookInfo[K] =>
    infos.map(info => info[key]).find(Boolean) ?? EMPTY[key]
  const titleSource = infos.find(info => info.title)
  return {
    title: titleSource?.title ?? "",
    // Untertitel nur aus derselben Quelle, sonst passt er womöglich nicht zum Titel.
    subtitle: titleSource?.subtitle ?? "",
    authors: pick("authors"),
    language: pick("language"),
    publisher: pick("publisher"),
    year: pick("year"),
    pages: pick("pages"),
    description: pick("description"),
    coverUrls: [...new Set([...extraCovers, ...infos.flatMap(info => info.coverUrls)])],
  }
}

export function coverUrlsFor(isbn: string): string[] {
  const dnb = `https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}`
  const openLibrary = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`
  return isGerman(isbn) ? [dnb, openLibrary] : [openLibrary, dnb]
}

const isGerman = (isbn: string) => isbn.startsWith("9783")

export async function load(url: string) {
  const response = await fetch(url, { timeout: TIMEOUT_SECONDS })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response
}

async function request(source: Source, isbn: string): Promise<BookInfo | null> {
  const urls: Record<Source, string> = {
    dnb: dnbUrl(`NUM=${isbn}`, 5),
    openLibrary: `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
    google: `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&maxResults=1`,
  }
  const response = await load(urls[source])
  if (source === "dnb") {
    const info = parseDnb(await response.text(), isbn)
    return info?.blurbUrl ? { ...info, description: await loadBlurb(info.blurbUrl) } : info
  }
  const json = await response.json()
  return source === "google" ? parseGoogle(json) : parseOpenLibrary(json, isbn)
}

async function loadBlurb(url: string): Promise<string> {
  try {
    const response = await fetch(url, { timeout: TIMEOUT_SECONDS })
    return response.ok ? parseBlurb(await response.text()) : ""
  } catch {
    return ""
  }
}

/** Die Dienste haken manchmal kurz. Ein schneller Fehler bekommt deshalb eine zweite Chance. */
export async function retryOnce<T>(action: () => Promise<T>): Promise<T> {
  const start = Date.now()
  try {
    return await action()
  } catch (error) {
    if (Date.now() - start > 5000) throw error
    return action()
  }
}

export async function lookupIsbn(isbn: string): Promise<LookupResult> {
  const order: Source[] = isGerman(isbn)
    ? ["dnb", "openLibrary", "google"]
    : ["openLibrary", "google", "dnb"]

  let failed = false
  const results = await Promise.all(order.map(async source => {
    try {
      return source === "google"
        ? await request(source, isbn)
        : await retryOnce(() => request(source, isbn))
    } catch (error) {
      console.log(`Buchsuche ${source}: ${error}`)
      // Das Tageslimit von Google ist oft erschöpft, das sagt nichts über das Buch.
      if (source !== "google") failed = true
      return null
    }
  }))

  const infos = results.filter((info): info is BookInfo => info !== null)
  if (infos.length) {
    const info = mergeInfo(infos, coverUrlsFor(isbn))
    return { kind: "found", info: { ...info, language: info.language ?? languageOfIsbn(isbn) } }
  }
  return { kind: failed ? "unreachable" : "notFound" }
}
