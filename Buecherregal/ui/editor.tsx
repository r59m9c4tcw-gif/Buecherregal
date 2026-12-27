import {
  Button, DatePicker, HStack, Menu, NavigationStack, Picker, ProgressView, ScrollView, Spacer, Text,
  TextField, Toggle, VStack, modifiers, useRef, useState,
} from "scripting"
import type { KeyboardType, VirtualNode } from "scripting"
import { downloadCover, imageToTemporaryCover } from "../lib/covers"
import { fromDay, isYear, toDay } from "../lib/dates"
import { normalizeIsbn } from "../lib/isbn"
import { coverUrlsFor, lookupIsbn } from "../lib/lookup"
import { STATUS_LABEL } from "../lib/types"
import type { Book, BookStatus } from "../lib/types"
import { Card, Cover, LinkButton, StarPicker, attempt, pageStyle } from "./parts"
import { TagChooser } from "./tags"
import { C } from "./theme"

/**
 * Formular für neue und vorhandene Bücher.
 * newCover: temporäre Bilddatei, null = Cover entfernt, undefined = unverändert
 */
export function BookEditor({ title, book, cover, notice, onCancel, onSave }: {
  title: string
  book: Book
  cover?: string | null
  notice?: string
  onCancel: () => void
  onSave: (book: Book, newCover: string | null | undefined) => Promise<unknown>
}) {
  const [draft, setDraft] = useState(book)
  const [newCover, setNewCover] = useState<string | null | undefined>(cover)
  const [year, setYear] = useState(book.year ? String(book.year) : "")
  const [pages, setPages] = useState(book.pages ? String(book.pages) : "")
  const [busy, setBusy] = useState<string | null>(null)

  // Asynchrone Aktionen (Cover laden, Daten laden) brauchen den neuesten Stand.
  const latest = useRef(draft)
  latest.current = draft
  const change = (changes: Partial<Book>) => {
    latest.current = { ...latest.current, ...changes }
    setDraft(latest.current)
  }

  const saving = useRef(false)
  const save = async () => {
    if (saving.current) return
    const isbn = draft.isbn.trim()
    if (!draft.title.trim()) {
      await Dialog.alert({ title: "Titel fehlt", message: "Gib dem Buch einen Titel, dann kannst du es speichern." })
      return
    }
    if (isbn && !normalizeIsbn(isbn)) {
      await Dialog.alert({ title: "ISBN prüfen", message: "Diese ISBN stimmt nicht. Korrigiere sie oder lass das Feld leer." })
      return
    }
    saving.current = true
    await attempt(() => onSave({
      ...draft,
      title: draft.title.trim(),
      subtitle: draft.subtitle.trim(),
      authors: draft.authors.trim(),
      publisher: draft.publisher.trim(),
      notes: draft.notes.trim(),
      description: draft.description.trim(),
      isbn: normalizeIsbn(isbn) ?? "",
      year: toNumber(year),
      pages: toNumber(pages),
    }, newCover))
    saving.current = false
  }

  const useImage = (pick: () => Promise<UIImage | null | undefined>) => attempt(async () => {
    const image = await pick()
    if (image) setNewCover(await imageToTemporaryCover(image))
  })

  const isbn = normalizeIsbn(draft.isbn)

  const findCover = () => run("Cover wird gesucht …", async () => {
    const found = await downloadCover(coverUrlsFor(isbn!))
    if (!found) throw new Error("Zu dieser ISBN gibt es online kein Cover. Du kannst es stattdessen fotografieren.")
    setNewCover(found)
  })

  const fillGaps = () => run("Buchdaten werden geladen …", async () => {
    const result = await lookupIsbn(isbn!)
    if (result.kind === "unreachable") {
      throw new Error("Die Buchsuche ist gerade nicht erreichbar. Versuch es später noch einmal.")
    }
    if (result.kind === "notFound") throw new Error("Zu dieser ISBN wurde nichts gefunden.")
    const { info } = result
    const current = latest.current
    change({
      title: current.title || info.title,
      subtitle: current.subtitle || (current.title ? "" : info.subtitle),
      authors: current.authors || info.authors,
      publisher: current.publisher || info.publisher,
      description: current.description || info.description,
    })
    if (!year && info.year) setYear(String(info.year))
    if (!pages && info.pages) setPages(String(info.pages))
    if (!hasCover) {
      const found = await downloadCover(info.coverUrls)
      if (found) setNewCover(found)
    }
  })

  const run = async (label: string, action: () => Promise<void>) => {
    setBusy(label)
    await attempt(action)
    setBusy(null)
  }

  const hasCover = newCover !== undefined ? newCover !== null : draft.cover !== null

  return <NavigationStack tint={C.accent} interactiveDismissDisabled>
    <ScrollView
      background={C.page}
      scrollDismissesKeyboard="interactively"
      navigationTitle={title}
      navigationBarTitleDisplayMode="inline"
      toolbar={{
        cancellationAction: <Button title="Abbrechen" action={onCancel} />,
        confirmationAction: <Button title="Speichern" action={save} disabled={busy !== null} />,
      }}
    >
      <VStack alignment="leading" spacing={16} modifiers={pageStyle()}>
        {notice
          ? <Text font="subheadline" foregroundStyle={C.accent}>{notice}</Text>
          : null}

        <VStack spacing={8} frame={{ maxWidth: "infinity" }}>
          <Menu label={<Cover book={draft} filePath={newCover} width={130} />}>
            {isbn
              ? <Button title="Cover online suchen" systemImage="magnifyingglass" action={findCover} />
              : null}
            <Button
              title="Fotografieren"
              systemImage="camera"
              action={() => useImage(() => Photos.takePhoto())}
            />
            <Button
              title="Aus Fotos wählen"
              systemImage="photo"
              action={() => useImage(async () => (await Photos.pickPhotos(1))[0])}
            />
            {hasCover
              ? <Button title="Cover entfernen" systemImage="trash" role="destructive" action={() => setNewCover(null)} />
              : null}
          </Menu>
          {busy
            ? <ProgressView title={busy} tint={C.accent} foregroundStyle={C.quiet} />
            : <Text font="caption" foregroundStyle={C.quiet}>
              {hasCover ? "Zum Ändern auf das Cover tippen" : "Zum Hinzufügen auf das Cover tippen"}
            </Text>}
        </VStack>

        <Card>
          <Field label="Titel" value={draft.title} onChanged={title => change({ title })} />
          <Field label="Autor:in" value={draft.authors} onChanged={authors => change({ authors })} />
        </Card>

        <Card>
          <Picker
            title="Status"
            pickerStyle="segmented"
            value={draft.status}
            onChanged={(status: string) => change({ status: status as BookStatus })}
          >
            {(Object.keys(STATUS_LABEL) as BookStatus[]).map(status =>
              <Text key={status} tag={status}>{STATUS_LABEL[status]}</Text>)}
          </Picker>
          {draft.status === "want" ? null : <DateFields book={draft} onChanged={change} />}
          {draft.status === "want"
            ? null
            : <VStack spacing={2} frame={{ maxWidth: "infinity" }}>
              <StarPicker rating={draft.rating} onChanged={rating => change({ rating })} />
              <Text font="caption" foregroundStyle={C.quiet}>Nochmal tippen für halbe Sterne</Text>
            </VStack>}
        </Card>

        <Card title="Tags">
          <TagChooser selected={draft.tagIds} onChanged={tagIds => change({ tagIds })} />
        </Card>

        <Card title="Deine Notizen">
          <Field label="Was bleibt dir in Erinnerung?" multiline value={draft.notes} onChanged={notes => change({ notes })} />
        </Card>

        <Card title="Mehr zum Buch">
          <Field label="ISBN" keyboardType="numbersAndPunctuation" value={draft.isbn} onChanged={isbn => change({ isbn })} />
          {isbn
            ? <LinkButton
              title="Fehlende Angaben laden"
              systemImage="arrow.down.circle"
              action={fillGaps}
              disabled={busy !== null}
            />
            : null}
          <Field label="Untertitel" value={draft.subtitle} onChanged={subtitle => change({ subtitle })} />
          <Field label="Verlag" value={draft.publisher} onChanged={publisher => change({ publisher })} />
          <HStack alignment="top" spacing={12}>
            <Field label="Erschienen" keyboardType="numberPad" value={year} onChanged={setYear} />
            <Field label="Seiten" keyboardType="numberPad" value={pages} onChanged={setPages} />
          </HStack>
          <Field label="Beschreibung" multiline value={draft.description} onChanged={description => change({ description })} />
        </Card>
      </VStack>
    </ScrollView>
  </NavigationStack>
}

const toNumber = (text: string): number | null => {
  const value = parseInt(text, 10)
  return value > 0 ? value : null
}

function Field({ label, value, onChanged, multiline, keyboardType }: {
  label: string
  value: string
  onChanged: (value: string) => void
  multiline?: boolean
  keyboardType?: KeyboardType
}) {
  return <VStack alignment="leading" spacing={5}>
    <Text font="caption" fontWeight="medium" foregroundStyle={C.quiet}>{label}</Text>
    <TextField
      title={label}
      prompt=""
      value={value}
      onChanged={onChanged}
      axis={keyboardType ? "horizontal" : "vertical"}
      lineLimit={multiline ? { min: 3, max: 12 } : keyboardType ? 1 : { min: 1, max: 4 }}
      keyboardType={keyboardType ?? "default"}
      autocorrectionDisabled={!multiline}
      modifiers={modifiers()
        .foregroundStyle(C.ink)
        .padding({ horizontal: 12, vertical: 10 })
        .background({ style: C.soft, shape: { type: "rect", cornerRadius: 12 } })}
    />
  </VStack>
}

type Precision = "day" | "year" | "unknown"

function DateFields({ book, onChanged }: { book: Book; onChanged: (changes: Partial<Book>) => void }) {
  const now = Date.now()
  const thisYear = new Date(now).getFullYear()
  const { startedAt, finishedAt } = book
  const precision: Precision = !finishedAt ? "unknown" : isYear(finishedAt) ? "year" : "day"

  const setPrecision = (next: string) => {
    if (next === precision) return
    onChanged({
      finishedAt: next === "unknown"
        ? null
        : next === "year"
          ? (finishedAt ?? String(thisYear)).slice(0, 4)
          : finishedAt && finishedAt !== String(thisYear) ? `${finishedAt}-01-01` : toDay(now),
    })
  }

  return <VStack alignment="leading" spacing={12}>
    {book.status === "read"
      ? <>
        <Text font="caption" fontWeight="medium" foregroundStyle={C.quiet}>Wann ausgelesen?</Text>
        <Picker title="Wann ausgelesen?" pickerStyle="segmented" value={precision} onChanged={setPrecision}>
          <Text tag="day">Datum</Text>
          <Text tag="year">Nur Jahr</Text>
          <Text tag="unknown">Weiß nicht</Text>
        </Picker>
        {precision === "day"
          ? <DayPicker title="Ausgelesen am" day={finishedAt!} onChanged={finishedAt => onChanged({ finishedAt })} />
          : null}
        {precision === "year"
          ? <Row label="Ausgelesen im Jahr">
            <Picker
              title="Jahr"
              pickerStyle="menu"
              tint={C.accent}
              value={finishedAt!}
              onChanged={(finishedAt: string) => onChanged({ finishedAt })}
            >
              {Array.from({ length: 90 }, (_, i) => String(thisYear - i)).map(year =>
                <Text key={year} tag={year}>{year}</Text>)}
            </Picker>
          </Row>
          : null}
      </>
      : null}
    <Toggle
      value={startedAt !== null}
      onChanged={on => onChanged({ startedAt: on ? toDay(now) : null })}
      tint={C.accent}
    >
      <Text foregroundStyle={C.ink}>Beginn festhalten</Text>
    </Toggle>
    {startedAt
      ? <DayPicker title="Begonnen am" day={startedAt} onChanged={startedAt => onChanged({ startedAt })} />
      : null}
  </VStack>
}

function DayPicker({ title, day, onChanged }: {
  title: string
  day: string
  onChanged: (day: string) => void
}) {
  return <DatePicker
    title={title}
    value={fromDay(day)}
    onChanged={value => onChanged(toDay(value))}
    // Ende des heutigen Tages, sonst wäre der Mittagswert von heute vormittags noch „Zukunft“.
    endDate={fromDay(toDay(Date.now())) + 11 * 60 * 60 * 1000}
    displayedComponents={["date"]}
    datePickerStyle="compact"
    foregroundStyle={C.ink}
    tint={C.accent}
  />
}

export function Row({ label, children }: { label: string; children: VirtualNode }) {
  return <HStack spacing={12}>
    <Text foregroundStyle={C.ink}>{label}</Text>
    <Spacer />
    {children}
  </HStack>
}
