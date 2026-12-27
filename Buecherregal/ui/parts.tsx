import {
  Button, EmptyView, HStack, Image, Rectangle, ScrollView, Spacer, Text, TextField, VStack,
  modifiers, useState,
} from "scripting"
import type { KeyboardType, VirtualNode } from "scripting"
import { coverPath } from "../lib/covers"
import { languageFilterLabel, languagesIn } from "../lib/language"
import type { LanguageFilter } from "../lib/language"
import { formatNumber, nextRating } from "../lib/query"
import type { Book } from "../lib/types"
import { C, SHADOW, linenFor } from "./theme"

type Children = VirtualNode | (VirtualNode | null | undefined | (VirtualNode | null | undefined)[])[]

/** Führt eine Aktion aus und zeigt Fehler verständlich an. true = hat geklappt. */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action()
    return true
  } catch (error) {
    await Dialog.alert({
      title: "Das hat nicht geklappt",
      message: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}

/**
 * Ein Sheet, dessen Inhalt bei jedem Öffnen frisch startet, beim Schließen
 * aber stehen bleibt, bis es ganz verschwunden ist.
 */
export function useSheet(render: (close: () => void) => VirtualNode) {
  const [round, setRound] = useState(0)
  const [isPresented, setPresented] = useState(false)
  return {
    open: () => {
      setRound(round + 1)
      setPresented(true)
    },
    sheet: {
      isPresented,
      onChanged: setPresented,
      content: round > 0
        ? <SheetContent key={String(round)} render={() => render(() => setPresented(false))} />
        : <EmptyView />,
    },
  }
}

function SheetContent({ render }: { render: () => VirtualNode }) {
  return render()
}

export function Heading({ children, subtitle }: { children: string; subtitle?: string }) {
  return <VStack alignment="leading" spacing={4}>
    <Text
      font="largeTitle"
      fontDesign="serif"
      fontWeight="semibold"
      foregroundStyle={C.ink}
      accessibilityAddTraits="isHeader"
    >{children}</Text>
    {subtitle
      ? <Text font="subheadline" foregroundStyle={C.quiet}>{subtitle}</Text>
      : null}
  </VStack>
}

export function Card({ title, children }: { title?: string; children?: Children }) {
  return <VStack
    alignment="leading"
    spacing={12}
    modifiers={modifiers()
      .padding(18)
      .frame({ maxWidth: "infinity", alignment: "leading" })
      .background({ style: C.card, shape: { type: "rect", cornerRadius: 20 } })}
  >
    {title
      ? <Text
        font="title3"
        fontDesign="serif"
        fontWeight="semibold"
        foregroundStyle={C.ink}
        accessibilityAddTraits="isHeader"
      >{title}</Text>
      : null}
    {children as VirtualNode}
  </VStack>
}

/** Seite mit Papierhintergrund und einheitlichem Rand */
export function pageStyle() {
  return modifiers()
    .padding({ horizontal: 20, top: 8, bottom: 40 })
    .frame({ maxWidth: "infinity", alignment: "leading" })
}

export function Chip({ title, selected, systemImage, action }: {
  title: string
  selected?: boolean
  systemImage?: string
  action?: () => void
}) {
  const label = <HStack
    spacing={5}
    modifiers={modifiers()
      .padding({ horizontal: 13, vertical: 8 })
      .background({ style: selected ? C.accent : C.soft, shape: "capsule" })
      .contentShape("capsule")}
  >
    {systemImage
      ? <Image systemName={systemImage} font="caption" foregroundStyle={selected ? C.onAccent : C.quiet} />
      : null}
    <Text
      font="subheadline"
      fontWeight="medium"
      lineLimit={1}
      foregroundStyle={selected ? C.onAccent : C.ink}
    >{title}</Text>
  </HStack>
  if (!action) return label
  return <Button
    buttonStyle="plain"
    action={action}
    accessibilityAddTraits={selected ? "isSelected" : undefined}
  >{label}</Button>
}

/** Sprachfilter. Er erscheint erst, wenn es etwas zu unterscheiden gibt. */
export function languageChips(
  books: Book[],
  active: LanguageFilter | null,
  onChanged: (next: LanguageFilter | null) => void,
): VirtualNode[] {
  const available = languagesIn(books)
  if (available.length < 2) return []
  return available.map(value =>
    <Chip
      key={value}
      title={languageFilterLabel(value)}
      systemImage="globe"
      selected={active === value}
      action={() => onChanged(active === value ? null : value)}
    />)
}

/** Waagerecht scrollende Reihe, die bis an den Bildschirmrand läuft */
export function ChipRow({ children }: { children?: Children }) {
  return <ScrollView
    axes="horizontal"
    scrollIndicator="hidden"
    padding={{ horizontal: -20 }}
  >
    <HStack spacing={8} padding={{ horizontal: 20 }}>{children as VirtualNode}</HStack>
  </ScrollView>
}

export function PrimaryButton({ title, systemImage, action, disabled }: {
  title: string
  systemImage?: string
  action: () => void
  disabled?: boolean
}) {
  return <Button buttonStyle="plain" action={action} disabled={disabled}>
    <HStack
      spacing={8}
      modifiers={modifiers()
        .padding({ horizontal: 22, vertical: 13 })
        .background({ style: C.accent, shape: "capsule" })
        .contentShape("capsule")
        .opacity(disabled ? 0.5 : 1)}
    >
      {systemImage ? <Image systemName={systemImage} foregroundStyle={C.onAccent} /> : null}
      <Text fontWeight="semibold" foregroundStyle={C.onAccent}>{title}</Text>
    </HStack>
  </Button>
}

/** Schlichter Textknopf in Terrakotta */
export function LinkButton({ title, systemImage, action, danger, disabled }: {
  title: string
  systemImage?: string
  action: () => void
  danger?: boolean
  disabled?: boolean
}) {
  const color = danger ? C.danger : C.accent
  return <Button buttonStyle="plain" action={action} disabled={disabled}>
    <HStack
      spacing={7}
      modifiers={modifiers()
        .padding({ vertical: 6 })
        .contentShape("rect")
        .opacity(disabled ? 0.5 : 1)}
    >
      {systemImage ? <Image systemName={systemImage} foregroundStyle={color} /> : null}
      <Text fontWeight="medium" foregroundStyle={color}>{title}</Text>
    </HStack>
  </Button>
}

/** Beschriftetes Eingabefeld. Mit onSubmit ist es einzeilig und die Tastatur zeigt „Suchen“. */
export function Field({ label, value, onChanged, multiline, keyboardType, onSubmit, autofocus }: {
  label: string
  value: string
  onChanged: (value: string) => void
  multiline?: boolean
  keyboardType?: KeyboardType
  onSubmit?: () => void
  autofocus?: boolean
}) {
  const oneLine = !!keyboardType || !!onSubmit
  return <VStack alignment="leading" spacing={5}>
    <Text font="caption" fontWeight="medium" foregroundStyle={C.quiet}>{label}</Text>
    <TextField
      title={label}
      prompt=""
      value={value}
      onChanged={onChanged}
      axis={oneLine ? "horizontal" : "vertical"}
      lineLimit={multiline ? { min: 3, max: 12 } : oneLine ? 1 : { min: 1, max: 4 }}
      keyboardType={keyboardType ?? "default"}
      autocorrectionDisabled={!multiline}
      autofocus={autofocus}
      submitLabel={onSubmit ? "search" : undefined}
      onSubmit={onSubmit}
      modifiers={modifiers()
        .foregroundStyle(C.ink)
        .padding({ horizontal: 12, vertical: 10 })
        .background({ style: C.soft, shape: { type: "rect", cornerRadius: 12 } })}
    />
  </VStack>
}

/** Einladung statt leerer Fläche */
export function EmptyState({ systemImage, title, text, children }: {
  systemImage: string
  title: string
  text: string
  children?: Children
}) {
  return <VStack
    spacing={14}
    modifiers={modifiers()
      .padding({ vertical: 56, horizontal: 12 })
      .frame({ maxWidth: "infinity" })}
  >
    <Image systemName={systemImage} font={46} foregroundStyle={C.accent} accessibilityHidden />
    <Text
      font="title3"
      fontDesign="serif"
      fontWeight="semibold"
      multilineTextAlignment="center"
      foregroundStyle={C.ink}
    >{title}</Text>
    <Text multilineTextAlignment="center" foregroundStyle={C.quiet}>{text}</Text>
    {children as VirtualNode}
  </VStack>
}

/**
 * Buchcover im Format 2:3. Ohne feste Breite füllt es die Spalte.
 * filePath überschreibt das gespeicherte Cover (für Entwürfe), null = keins.
 * url zeigt ein Cover aus dem Netz. Solange es fehlt, bleibt der Leineneinband sichtbar.
 */
export function Cover({ book, filePath, url, width }: {
  book: Pick<Book, "id" | "title" | "authors" | "cover">
  filePath?: string | null
  url?: string
  width?: number
}) {
  const path = filePath !== undefined ? filePath : book.cover ? coverPath(book.cover) : null
  const radius = width && width < 60 ? 3 : 6

  const shape = modifiers()
  if (width) shape.frame({ width, height: width * 1.5 })
  const linen = <LinenCover book={book} small={!!width && width < 80} />
  shape
    .aspectRatio({ value: 2 / 3, contentMode: "fit" })
    .overlay(path
      ? <Image filePath={path} resizable scaleToFill />
      : linen)
  if (url) shape.overlay(<Image imageUrl={url} placeholder={linen} resizable scaleToFill />)
  shape
    // Falz am Buchrücken
    .overlay({
      alignment: "leading",
      content: <Rectangle
        fill="rgba(0, 0, 0, 0.13)"
        modifiers={modifiers().frame({ width: 1 }).padding({ leading: radius })}
      />,
    })
    .clipShape({ type: "rect", cornerRadius: radius })
    .shadow(SHADOW)
    .contentShape("rect")

  return <Rectangle
    fill="clear"
    modifiers={shape}
    accessibilityLabel={`Cover: ${book.title}`}
  />
}

function LinenCover({ book, small }: {
  book: Pick<Book, "id" | "title" | "authors">
  small: boolean
}) {
  const { cloth, print } = linenFor(book.id)
  return <VStack
    alignment="leading"
    spacing={4}
    modifiers={modifiers()
      .padding(small ? 5 : { leading: 14, trailing: 9, vertical: 12 })
      .frame({ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" })
      .background(cloth)}
  >
    {small
      ? <EmptyView />
      : <>
        <Text
          font="footnote"
          fontDesign="serif"
          fontWeight="semibold"
          lineLimit={5}
          minScaleFactor={0.75}
          foregroundStyle={print}
        >{book.title || "Ohne Titel"}</Text>
        <Spacer />
        <Text font="caption" lineLimit={2} minScaleFactor={0.8} foregroundStyle={print}>
          {book.authors}
        </Text>
      </>}
  </VStack>
}

const starSymbol = (rating: number, star: number) =>
  rating >= star ? "star.fill" : rating >= star - 0.5 ? "star.leadinghalf.filled" : "star"

export const ratingLabel = (rating: number) =>
  rating ? `${formatNumber(rating, 1)} von 5 Sternen` : "Nicht bewertet"

export function Stars({ rating }: { rating: number }) {
  return <HStack spacing={1} accessibilityElement="ignore" accessibilityLabel={ratingLabel(rating)}>
    {[1, 2, 3, 4, 5].map(star =>
      <Image key={String(star)} systemName={starSymbol(rating, star)} font={10} foregroundStyle={C.star} />)}
  </HStack>
}

/** Nochmal auf denselben Stern tippen macht ihn halb, ein drittes Mal löscht die Bewertung. */
export function StarPicker({ rating, onChanged }: {
  rating: number
  onChanged: (rating: number) => void
}) {
  return <HStack spacing={4}>
    {[1, 2, 3, 4, 5].map(star =>
      <Button
        key={String(star)}
        buttonStyle="plain"
        accessibilityLabel={star === 1 ? "1 Stern" : `${star} Sterne`}
        accessibilityValue={ratingLabel(rating)}
        action={() => {
          HapticFeedback.selection()
          onChanged(nextRating(rating, star))
        }}
      >
        <Image
          systemName={starSymbol(rating, star)}
          font={28}
          foregroundStyle={C.star}
          modifiers={modifiers().frame({ width: 44, height: 44 }).contentShape("rect")}
        />
      </Button>)}
  </HStack>
}
