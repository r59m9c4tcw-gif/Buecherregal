import { useEffect, useState } from "scripting"
import * as storage from "./storage"
import type { LibraryData } from "./storage"
import { coverPath, prepareDirectories, removeQuietly, storeCover } from "./covers"
import { fold } from "./query"
import type { Book, Tag } from "./types"

/**
 * Hält alle Bücher im Speicher (das bleibt auch bei Tausenden klein) und
 * schreibt jede Änderung zuerst in die Datei, dann in die Oberfläche.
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
      this.show(await storage.loadAll())
    } catch (error) {
      this.error = String(error instanceof Error ? error.message : error)
      this.changed()
    }
  }

  private show({ books, tags }: LibraryData) {
    this.books = books
    this.tags = sortTags(tags)
    this.ready = true
    this.error = null
    this.changed()
  }

  private async commit(change: (data: LibraryData) => LibraryData): Promise<void> {
    this.show(await storage.update(change))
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
      await this.commit(({ books, tags }) => ({
        tags,
        books: books.some(item => item.id === saved.id)
          ? books.map(item => (item.id === saved.id ? saved : item))
          : [...books, saved],
      }))
    } catch (error) {
      if (stored) await removeQuietly(coverPath(stored))
      throw error
    }
    if (previous?.cover && previous.cover !== saved.cover) {
      await removeQuietly(coverPath(previous.cover))
    }
    return saved
  }

  async remove(id: string): Promise<void> {
    const book = this.book(id)
    if (!book) return
    await this.commit(({ books, tags }) => ({ tags, books: books.filter(item => item.id !== id) }))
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
    await this.commit(({ books, tags }) => ({ books, tags: [...tags, tag] }))
    return tag
  }

  async renameTag(id: string, name: string): Promise<void> {
    const other = this.findTag(name)
    if (other && other.id !== id) throw new Error(`„${other.name}“ gibt es schon.`)
    await this.commit(({ books, tags }) => ({
      books,
      tags: tags.map(tag => (tag.id === id ? { id, name: name.trim() } : tag)),
    }))
  }

  /** Entfernt nur den Tag. Die Bücher bleiben. */
  async removeTag(id: string): Promise<void> {
    await this.commit(({ books, tags }) => ({
      tags: tags.filter(tag => tag.id !== id),
      books: books.map(book =>
        book.tagIds.includes(id)
          ? { ...book, tagIds: book.tagIds.filter(tagId => tagId !== id) }
          : book),
    }))
  }

  /** Legt fest, welche Bücher in einer Liste stehen. */
  async setTagMembers(tagId: string, bookIds: Set<string>): Promise<void> {
    const now = Date.now()
    await this.commit(({ books, tags }) => ({
      tags,
      books: books.map(book => {
        const member = bookIds.has(book.id)
        if (book.tagIds.includes(tagId) === member) return book
        return {
          ...book,
          tagIds: member ? [...book.tagIds, tagId] : book.tagIds.filter(id => id !== tagId),
          updatedAt: now,
        }
      }),
    }))
  }

  /** Für die Wiederherstellung einer Sicherung. */
  async replace(books: Book[], tags: Tag[]): Promise<void> {
    const oldCovers = this.books.map(book => book.cover)
    await storage.replaceAll({ books, tags })
    this.show({ books, tags })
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
