export type BookStatus = "read" | "reading" | "want"

export type Language = "de" | "en" | "other"

export type Book = {
  id: string
  title: string
  subtitle: string
  authors: string
  isbn: string
  /** Sprache dieser Ausgabe, null = nicht angegeben */
  language: Language | null
  publisher: string
  year: number | null
  pages: number | null
  description: string
  /** Dateiname im Cover-Ordner, kein ganzer Pfad (der ändert sich bei App-Updates). */
  cover: string | null
  status: BookStatus
  /** 0 = nicht bewertet, sonst 0,5 bis 5 in halben Schritten. */
  rating: number
  /** "JJJJ-MM-TT" */
  startedAt: string | null
  /** "JJJJ-MM-TT" oder nur "JJJJ", wenn der genaue Tag unbekannt ist. */
  finishedAt: string | null
  notes: string
  tagIds: string[]
  createdAt: number
  updatedAt: number
}

export type Tag = {
  id: string
  name: string
}

/** Was eine Buchdatenbank im Internet über ein Buch weiß. */
export type BookInfo = {
  title: string
  subtitle: string
  authors: string
  language: Language | null
  publisher: string
  year: number | null
  pages: number | null
  description: string
  coverUrls: string[]
}

export const STATUS_LABEL: Record<BookStatus, string> = {
  read: "Gelesen",
  reading: "Lese ich",
  want: "Merkliste",
}

export function emptyBook(id: string, now: number): Book {
  return {
    id,
    title: "",
    subtitle: "",
    authors: "",
    isbn: "",
    language: null,
    publisher: "",
    year: null,
    pages: null,
    description: "",
    cover: null,
    status: "read",
    rating: 0,
    startedAt: null,
    finishedAt: null,
    notes: "",
    tagIds: [],
    createdAt: now,
    updatedAt: now,
  }
}
