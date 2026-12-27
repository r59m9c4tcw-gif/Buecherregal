import {
  Button, FlowLayout, HStack, Image, Menu, ScrollView, Spacer, Text, VStack, modifiers, useRef, useState,
} from "scripting"
import { formatDay, toDay } from "../lib/dates"
import { LANGUAGE_LABEL } from "../lib/language"
import { formatNumber, withStatus } from "../lib/query"
import { library, useLibrary } from "../lib/store"
import { STATUS_LABEL } from "../lib/types"
import type { Book, BookStatus } from "../lib/types"
import { BookEditor } from "./editor"
import { Card, Chip, Cover, EmptyState, LinkButton, StarPicker, attempt, pageStyle, useSheet } from "./parts"
import { TagSheet } from "./tags"
import { C } from "./theme"

export function BookDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { tags } = useLibrary()
  // Das gelöschte Buch bleibt sichtbar, bis die Seite weggeglitten ist.
  const known = useRef(library.book(id))
  const book = library.book(id) ?? known.current
  known.current = book

  const editor = useSheet(close => {
    const current = library.book(id)
    return current
      ? <BookEditor
        title="Bearbeiten"
        book={current}
        onCancel={close}
        onSave={async (changed, newCover) => {
          await library.save(changed, newCover)
          close()
        }}
      />
      : <EmptyState systemImage="book.closed" title="Nicht mehr da" text="Dieses Buch wurde gelöscht." />
  })
  const tagSheet = useSheet(close => {
    const current = library.book(id)
    return current ? <TagSheet book={current} onClose={close} /> : <Text>Dieses Buch wurde gelöscht.</Text>
  })

  if (!book) {
    return <EmptyState systemImage="book.closed" title="Nicht mehr da" text="Dieses Buch steht nicht mehr im Regal." />
  }

  const remove = async () => {
    const confirmed = await Dialog.confirm({
      title: "Buch löschen?",
      message: `„${book.title}“ wird mit Bewertung und Notizen aus dem Regal entfernt.`,
      cancelLabel: "Behalten",
      confirmLabel: "Löschen",
    })
    if (!confirmed) return
    onClose()
    await attempt(() => library.remove(id))
  }

  const bookTags = tags.filter(tag => book.tagIds.includes(tag.id))

  return <ScrollView
    background={C.page}
    navigationTitle=""
    navigationBarTitleDisplayMode="inline"
    sheet={[editor.sheet, tagSheet.sheet]}
    toolbar={{
      topBarTrailing: [
        <Button title="Bearbeiten" action={editor.open} />,
        <Menu title="Mehr" systemImage="ellipsis">
          <Button title="Buch löschen" systemImage="trash" role="destructive" action={remove} />
        </Menu>,
      ],
    }}
  >
    <VStack spacing={18} modifiers={pageStyle()}>
      <VStack spacing={10} modifiers={modifiers().padding({ vertical: 8 }).frame({ maxWidth: "infinity" })}>
        <Cover book={book} width={176} />
        <Text
          font="title"
          fontDesign="serif"
          fontWeight="semibold"
          multilineTextAlignment="center"
          foregroundStyle={C.ink}
          padding={{ top: 12 }}
          accessibilityAddTraits="isHeader"
        >{book.title}</Text>
        {book.subtitle
          ? <Text multilineTextAlignment="center" foregroundStyle={C.quiet}>{book.subtitle}</Text>
          : null}
        {book.authors
          ? <Text font="headline" fontWeight="medium" multilineTextAlignment="center" foregroundStyle={C.accent}>
            {book.authors}
          </Text>
          : null}
        {book.status === "want"
          ? null
          : <StarPicker
            rating={book.rating}
            onChanged={rating => attempt(() => library.save({ ...book, rating }))}
          />}
        <StatusMenu book={book} />
        {datesText(book)
          ? <Text font="subheadline" multilineTextAlignment="center" foregroundStyle={C.quiet}>{datesText(book)!}</Text>
          : null}
      </VStack>

      <Card title="Tags">
        {bookTags.length
          ? <FlowLayout spacing={8}>
            {bookTags.map(tag => <Chip key={tag.id} title={tag.name} />)}
          </FlowLayout>
          : null}
        <LinkButton
          title={bookTags.length ? "Tags ändern" : "Tags hinzufügen"}
          systemImage="tag"
          action={tagSheet.open}
        />
      </Card>

      <Card title="Deine Notizen">
        {book.notes
          ? <Text fontDesign="serif" lineSpacing={5} foregroundStyle={C.ink}>{book.notes}</Text>
          : <LinkButton title="Notiz schreiben" systemImage="pencil" action={editor.open} />}
      </Card>

      {book.description ? <Description text={book.description} /> : null}
      <Facts book={book} />
    </VStack>
  </ScrollView>
}

function StatusMenu({ book }: { book: Book }) {
  return <Menu
    label={<HStack
      spacing={6}
      modifiers={modifiers()
        .padding({ horizontal: 16, vertical: 9 })
        .background({ style: C.soft, shape: "capsule" })
        .contentShape("capsule")}
    >
      <Text font="subheadline" fontWeight="medium" foregroundStyle={C.ink}>{STATUS_LABEL[book.status]}</Text>
      <Image systemName="chevron.down" font="caption" foregroundStyle={C.quiet} />
    </HStack>}
  >
    {(Object.keys(STATUS_LABEL) as BookStatus[])
      .filter(status => status !== book.status)
      .map(status => <Button
        key={status}
        title={STATUS_LABEL[status]}
        action={() => attempt(() => library.save(withStatus(book, status, toDay(Date.now()))))}
      />)}
  </Menu>
}

function datesText(book: Book): string | null {
  const started = book.startedAt ? formatDay(book.startedAt) : null
  if (book.status === "reading") return started && `Begonnen am ${started}`
  if (book.status !== "read") return null
  const finished = book.finishedAt ? formatDay(book.finishedAt) : null
  if (started && finished) return `${started} bis ${finished}`
  if (finished) return `Ausgelesen ${finished.length > 4 ? "am " : ""}${finished}`
  return started && `Begonnen am ${started}`
}

function Description({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const long = text.length > 320
  return <Card title="Über das Buch">
    <Text lineSpacing={4} lineLimit={long && !expanded ? 7 : undefined} foregroundStyle={C.ink}>{text}</Text>
    {long
      ? <LinkButton title={expanded ? "Weniger" : "Weiterlesen"} action={() => setExpanded(!expanded)} />
      : null}
  </Card>
}

function Facts({ book }: { book: Book }) {
  const facts: [string, string][] = [
    ["Sprache", book.language ? LANGUAGE_LABEL[book.language] : ""],
    ["Seiten", book.pages ? formatNumber(book.pages) : ""],
    ["Verlag", book.publisher],
    ["Erschienen", book.year ? String(book.year) : ""],
    ["ISBN", book.isbn],
  ]
  const known = facts.filter(([, value]) => value)
  if (!known.length) return null
  return <Card>
    {known.map(([label, value]) =>
      <HStack key={label} alignment="top" spacing={16}>
        <Text foregroundStyle={C.quiet}>{label}</Text>
        <Spacer />
        <Text multilineTextAlignment="trailing" foregroundStyle={C.ink}>{value}</Text>
      </HStack>)}
  </Card>
}
