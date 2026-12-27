import { useEffect, useState } from "scripting"
import * as database from "./database"
import { coverPath, prepareDirectories, removeQuietly, storeCover } from "./covers"
import { fold } from "./query"
import type { Book, Tag } from "./types"

/**
 * Hält alle Bücher im Speicher (das bleibt auch bei Tausenden klein) und
 * schreibt jede Änderung zuerst in die Datenbank, dann in die Oberfläche.
 */
class Library {
  books: Book[] = []
  tags: Tag[] = []
  ready = false
  error: string | null = null
  private version = 0
  private listeners = new Set<(version: number) => void>()

  subscribe(listener: (version: number) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private changed() {
    this.version++
    this.listeners.forEach(listener => listener(this.version))
  }

  async load(): Promise<void> {
    try {
      await prepareDirectories()
      const { books, tags } = await database.loadAll()
      this.books = books
      this.tags = sortTags(tags)
      this.ready = true
      this.error = null
    } catch (error) {
      this.error = String(error instanceof Error ? error.message : error)
    }
    this.changed()
  }

  book(id: string | null): Book | undefined {
    return this.books.find(book => book.id === id)
  }

  tag(id: string | null): Tag | undefined {
    return this.tags.find(tag => tag.id === id)
  }

  /** newCover: temporäre Bilddatei, null = Cover entfernen, undefined = unverändert. */
  async save(book: Book, newCover?: string | null): Promise<Book> {
    const previous = this.book(book.id)
    const stored = newCover ? await storeCover(newCover) : null
    const saved: Book = {
      ...book,
      cover: newCover === undefined ? book.cover : stored,
      updatedAt: Date.now(),
    }
    try {
      await database.writeBooks([saved])
    } catch (error) {
      if (stored) await removeQuietly(coverPath(stored))
      throw error
    }
    this.books = previous
      ? this.books.map(item => (item.id === saved.id ? saved : item))
      : [...this.books, saved]
    this.changed()
    if (previous?.cover && previous.cover !== saved.cover) {
      await removeQuietly(coverPath(previous.cover))
    }
    return saved
  }

  async remove(id: string): Promise<void> {
    const book = this.book(id)
    if (!book) return
    await database.deleteBook(id)
    this.books = this.books.filter(item => item.id !== id)
    this.changed()
    if (book.cover) await removeQuietly(coverPath(book.cover))
  }

  /** Findet einen Tag unabhängig von Groß- und Kleinschreibung. */
  findTag(name: string): Tag | undefined {
    const key = fold(name.trim())
    return this.tags.find(tag => fold(tag.name) === key)
  }

  /** Legt den Tag an oder gibt den vorhandenen mit diesem Namen zurück. */
  async addTag(name: string): Promise<Tag> {
    const existing = this.findTag(name)
    if (existing) return existing
    const tag = { id: UUID.string(), name: name.trim() }
    await database.writeTag(tag)
    this.tags = sortTags([...this.tags, tag])
    this.changed()
    return tag
  }

  async renameTag(id: string, name: string): Promise<void> {
    const other = this.findTag(name)
    if (other && other.id !== id) throw new Error(`„${other.name}“ gibt es schon.`)
    const tag = { id, name: name.trim() }
    await database.writeTag(tag)
    this.tags = sortTags(this.tags.map(item => (item.id === id ? tag : item)))
    this.changed()
  }

  /** Entfernt nur den Tag. Die Bücher bleiben. */
  async removeTag(id: string): Promise<void> {
    await database.deleteTag(id)
    this.tags = this.tags.filter(tag => tag.id !== id)
    this.books = this.books.map(book =>
      book.tagIds.includes(id)
        ? { ...book, tagIds: book.tagIds.filter(tagId => tagId !== id) }
        : book)
    this.changed()
  }

  /** Legt fest, welche Bücher in einer Liste stehen. */
  async setTagMembers(tagId: string, bookIds: Set<string>): Promise<void> {
    const now = Date.now()
    const updated = this.books
      .filter(book => book.tagIds.includes(tagId) !== bookIds.has(book.id))
      .map(book => ({
        ...book,
        tagIds: bookIds.has(book.id)
          ? [...book.tagIds, tagId]
          : book.tagIds.filter(id => id !== tagId),
        updatedAt: now,
      }))
    if (!updated.length) return
    await database.writeBooks(updated)
    const byId = new Map(updated.map(book => [book.id, book]))
    this.books = this.books.map(book => byId.get(book.id) ?? book)
    this.changed()
  }

  /** Für die Wiederherstellung einer Sicherung. */
  async replace(books: Book[], tags: Tag[]): Promise<void> {
    const oldCovers = this.books.map(book => book.cover)
    await database.replaceAll(books, tags)
    this.books = books
    this.tags = sortTags(tags)
    this.changed()
    for (const cover of oldCovers) {
      if (cover) await removeQuietly(coverPath(cover))
    }
  }
}

const sortTags = (tags: Tag[]) =>
  [...tags].sort((a, b) => (fold(a.name) < fold(b.name) ? -1 : 1))

export const library = new Library()

/** Zeichnet die Ansicht neu, sobald sich im Regal etwas ändert. */
export function useLibrary(): Library {
  const [, setVersion] = useState(0)
  useEffect(() => library.subscribe(setVersion), [])
  return library
}
