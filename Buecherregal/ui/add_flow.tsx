import {
  Button, NavigationStack, ProgressView, ScrollView, Text, TextField, VStack, modifiers, useRef, useState,
} from "scripting"
import type { VirtualNode } from "scripting"
import { downloadCover } from "../lib/covers"
import { normalizeIsbn, readIsbn } from "../lib/isbn"
import { coverUrlsFor, lookupIsbn } from "../lib/lookup"
import { library } from "../lib/store"
import { emptyBook } from "../lib/types"
import type { Book } from "../lib/types"
import { BookEditor } from "./editor"
import { Card, Cover, EmptyState, LinkButton, PrimaryButton, attempt } from "./parts"
import { C } from "./theme"

export type AddStart = "scan" | "type" | "manual"

type Step =
  | { name: "scan"; failed?: boolean }
  | { name: "type" }
  | { name: "wait"; text: string }
  | { name: "edit"; book: Book; cover: string | null; notice?: string }
  | { name: "done"; book: Book }

/** Ein Buch hinzufügen: ISBN fotografieren oder tippen → suchen → prüfen → speichern */
export function AddFlow({ start, tagIds = [], onClose }: {
  start: AddStart
  tagIds?: string[]
  onClose: () => void
}) {
  const newBook = () => ({ ...emptyBook(UUID.string(), Date.now()), tagIds })
  const [step, setStep] = useState<Step>(() =>
    start === "manual" ? { name: "edit", book: newBook(), cover: null } : { name: start })
  const closed = useRef(false)

  const close = () => {
    closed.current = true
    onClose()
  }

  const search = async (isbn: string) => {
    setStep({ name: "wait", text: "Das Buch wird gesucht …" })
    const existing = library.books.find(book => book.isbn === isbn)
    if (existing) {
      const again = await Dialog.confirm({
        title: "Schon im Regal",
        message: `„${existing.title}“ hast du bereits. Trotzdem noch einmal hinzufügen?`,
        cancelLabel: "Nein",
        confirmLabel: "Hinzufügen",
      })
      if (!again) {
        setStep(start === "type" ? { name: "type" } : { name: "scan" })
        return
      }
    }
    const book = { ...newBook(), isbn }
    let cover: string | null = null
    let notice: string | undefined
    const result = await lookupIsbn(isbn)
    if (result.kind === "found") {
      const { coverUrls, ...info } = result.info
      Object.assign(book, info)
      cover = await downloadCover(coverUrls)
    } else if (result.kind === "notFound") {
      notice = "Zu dieser ISBN wurde nichts gefunden. Trag die Angaben einfach selbst ein."
      cover = await downloadCover(coverUrlsFor(isbn))
    } else {
      notice = "Die Buchsuche ist gerade nicht erreichbar. Trag das Nötigste ein. Die Angaben zur ISBN kannst du später beim Bearbeiten nachladen."
    }
    if (!closed.current) setStep({ name: "edit", book, cover, notice })
  }

  const scan = (pick: () => Promise<UIImage | null | undefined>) => attempt(async () => {
    const image = await pick()
    if (!image) return
    setStep({ name: "wait", text: "Die ISBN wird gelesen …" })
    let isbn: string | null = null
    try {
      isbn = await readIsbn(image)
    } catch (error) {
      console.log(`Texterkennung: ${error}`)
    }
    if (closed.current) return
    if (isbn) await search(isbn)
    else setStep({ name: "scan", failed: true })
  })
  const takePhoto = () => scan(() => Photos.takePhoto())

  switch (step.name) {
    case "scan":
      return <Frame title="ISBN scannen" onClose={close}>
        <EmptyState
          systemImage={step.failed ? "text.viewfinder" : "barcode.viewfinder"}
          title={step.failed ? "Keine ISBN erkannt" : "Fotografiere die ISBN"}
          text={step.failed
            ? "Geh näher heran, bis die Nummer scharf ist und möglichst gerade im Bild steht."
            : "Sie steht meist hinten beim Barcode und beginnt mit 978 oder 979. Nur die Ziffern müssen gut lesbar sein."}
        >
          <PrimaryButton
            title={step.failed ? "Noch einmal fotografieren" : "Kamera öffnen"}
            systemImage="camera"
            action={takePhoto}
          />
          <LinkButton
            title="Foto auswählen"
            systemImage="photo"
            action={() => scan(async () => (await Photos.pickPhotos(1))[0])}
          />
          <LinkButton title="ISBN eintippen" systemImage="keyboard" action={() => setStep({ name: "type" })} />
        </EmptyState>
      </Frame>
    case "type":
      return <Frame title="ISBN eingeben" onClose={close}>
        <IsbnInput onFound={search} />
      </Frame>
    case "wait":
      return <Frame title="Einen Moment" onClose={close}>
        <ProgressView
          title={step.text}
          progressViewStyle="circular"
          tint={C.accent}
          foregroundStyle={C.quiet}
          padding={{ top: 80 }}
        />
      </Frame>
    case "edit":
      return <BookEditor
        title="Neues Buch"
        book={step.book}
        cover={step.cover}
        notice={step.notice}
        onCancel={close}
        onSave={async (book, cover) => {
          const saved = await library.save(book, cover)
          HapticFeedback.lightImpact()
          if (start === "manual") close()
          else setStep({ name: "done", book: saved })
        }}
      />
    case "done":
      return <Frame title="" onClose={close}>
        <VStack spacing={20} padding={{ top: 24 }}>
          <Cover book={step.book} width={150} />
          <Text
            font="title3"
            fontDesign="serif"
            fontWeight="semibold"
            multilineTextAlignment="center"
            foregroundStyle={C.ink}
          >{`„${step.book.title}“ steht jetzt im Regal`}</Text>
          <PrimaryButton title="Nächstes Buch scannen" systemImage="camera" action={takePhoto} />
          <LinkButton title="Fertig" action={close} />
        </VStack>
      </Frame>
  }
}

function Frame({ title, onClose, children }: {
  title: string
  onClose: () => void
  children: VirtualNode | VirtualNode[]
}) {
  return <NavigationStack tint={C.accent}>
    <ScrollView
      background={C.page}
      navigationTitle={title}
      navigationBarTitleDisplayMode="inline"
      toolbar={{ cancellationAction: <Button title="Schließen" action={onClose} /> }}
    >
      <VStack
        spacing={18}
        modifiers={modifiers()
          .padding({ horizontal: 20, top: 12, bottom: 40 })
          .frame({ maxWidth: "infinity" })}
      >{children as VirtualNode}</VStack>
    </ScrollView>
  </NavigationStack>
}

function IsbnInput({ onFound }: { onFound: (isbn: string) => void }) {
  const [value, setValue] = useState("")
  const isbn = normalizeIsbn(value)
  const complete = value.replace(/[^0-9xX]/g, "").length >= 10
  return <VStack spacing={18}>
    <Card>
      <TextField
        title="ISBN"
        prompt="978 …"
        value={value}
        onChanged={setValue}
        autofocus
        keyboardType="numbersAndPunctuation"
        submitLabel="search"
        onSubmit={() => {
          if (isbn) onFound(isbn)
        }}
        font="title3"
        monospacedDigit
        foregroundStyle={C.ink}
      />
      <Text font="caption" foregroundStyle={C.quiet}>
        {complete && !isbn
          ? "Diese Nummer stimmt noch nicht. Prüf sie bitte noch einmal."
          : "Die ISBN steht auf der Rückseite oder vorn im Impressum."}
      </Text>
    </Card>
    <PrimaryButton title="Buch suchen" systemImage="magnifyingglass" disabled={!isbn} action={() => onFound(isbn!)} />
  </VStack>
}
