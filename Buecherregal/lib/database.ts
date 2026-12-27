import { Path } from "scripting"
import { dataDirectory } from "./covers"
import type { Book, BookStatus, Tag } from "./types"

const SCHEMA_VERSION = 1

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    authors TEXT NOT NULL DEFAULT '',
    isbn TEXT NOT NULL DEFAULT '',
    publisher TEXT NOT NULL DEFAULT '',
    year INTEGER,
    pages INTEGER,
    description TEXT NOT NULL DEFAULT '',
    cover TEXT,
    status TEXT NOT NULL DEFAULT 'read',
    rating REAL NOT NULL DEFAULT 0,
    started_at TEXT,
    finished_at TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL UNIQUE
  )`,
  `CREATE TABLE IF NOT EXISTS book_tags (
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (book_id, tag_id)
  )`,
]

/** Spalte → Feld im Book-Objekt. Reihenfolge gilt auch für INSERT. */
const COLUMNS: [column: string, field: Exclude<keyof Book, "tagIds">][] = [
  ["id", "id"],
  ["title", "title"],
  ["subtitle", "subtitle"],
  ["authors", "authors"],
  ["isbn", "isbn"],
  ["publisher", "publisher"],
  ["year", "year"],
  ["pages", "pages"],
  ["description", "description"],
  ["cover", "cover"],
  ["status", "status"],
  ["rating", "rating"],
  ["started_at", "startedAt"],
  ["finished_at", "finishedAt"],
  ["notes", "notes"],
  ["created_at", "createdAt"],
  ["updated_at", "updatedAt"],
]

const UPSERT_BOOK =
  `INSERT INTO books (${COLUMNS.map(([column]) => column).join(", ")}) ` +
  `VALUES (${COLUMNS.map(() => "?").join(", ")}) ` +
  `ON CONFLICT(id) DO UPDATE SET ` +
  COLUMNS.slice(1).map(([column]) => `${column} = excluded.${column}`).join(", ")

let connection: Database | null = null

async function open(): Promise<Database> {
  if (connection) return connection
  const db = SQLite.open(Path.join(dataDirectory(), "buecher.db"), {
    foreignKeysEnabled: true,
    journalMode: "wal",
    busyMode: 5,
  })
  const { user_version: version } =
    await db.fetchOne<{ user_version: number }>("PRAGMA user_version")
  if (version > SCHEMA_VERSION) {
    throw new Error("Die Bücherdaten stammen aus einer neueren Version. Bitte aktualisiere das Skript.")
  }
  if (version < SCHEMA_VERSION) {
    for (const sql of SCHEMA) await db.execute(sql)
    await db.execute(`PRAGMA user_version = ${SCHEMA_VERSION}`)
  }
  connection = db
  return db
}

export async function loadAll(): Promise<{ books: Book[]; tags: Tag[] }> {
  const db = await open()
  const select = COLUMNS.map(([column, field]) => `${column} AS "${field}"`).join(", ")
  const [rows, tags, links] = [
    await db.fetchAll<Omit<Book, "tagIds">>(`SELECT ${select} FROM books`),
    await db.fetchAll<Tag>("SELECT id, name FROM tags"),
    await db.fetchAll<{ bookId: string; tagId: string }>(
      `SELECT book_id AS "bookId", tag_id AS "tagId" FROM book_tags`,
    ),
  ]
  const tagIds = new Map<string, string[]>()
  for (const { bookId, tagId } of links) {
    const list = tagIds.get(bookId)
    if (list) list.push(tagId)
    else tagIds.set(bookId, [tagId])
  }
  return {
    books: rows.map(row => ({
      ...row,
      status: row.status as BookStatus,
      tagIds: tagIds.get(row.id) ?? [],
    })),
    tags,
  }
}

function bookSteps(book: Book): TransactionStep[] {
  return [
    { sql: UPSERT_BOOK, args: COLUMNS.map(([, field]) => book[field]) },
    { sql: "DELETE FROM book_tags WHERE book_id = ?", args: [book.id] },
    ...book.tagIds.map(tagId => ({
      sql: "INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)",
      args: [book.id, tagId],
    })),
  ]
}

export async function writeBooks(books: Book[]): Promise<void> {
  const db = await open()
  await db.transaction(books.flatMap(bookSteps))
}

export async function deleteBook(id: string): Promise<void> {
  const db = await open()
  await db.execute("DELETE FROM books WHERE id = ?", [id])
}

export async function writeTag(tag: Tag): Promise<void> {
  const db = await open()
  await db.execute(
    "INSERT INTO tags (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name",
    [tag.id, tag.name],
  )
}

export async function deleteTag(id: string): Promise<void> {
  const db = await open()
  await db.execute("DELETE FROM tags WHERE id = ?", [id])
}

/** Tauscht den gesamten Bestand in einem Schritt aus: entweder ganz oder gar nicht. */
export async function replaceAll(books: Book[], tags: Tag[]): Promise<void> {
  const db = await open()
  await db.transaction([
    { sql: "DELETE FROM book_tags" },
    { sql: "DELETE FROM books" },
    { sql: "DELETE FROM tags" },
    ...tags.map(tag => ({
      sql: "INSERT INTO tags (id, name) VALUES (?, ?)",
      args: [tag.id, tag.name],
    })),
    ...books.flatMap(bookSteps),
  ])
}
