import { Button, FlowLayout, HStack, NavigationStack, ScrollView, Text, TextField, VStack, modifiers, useState } from "scripting"
import { library, useLibrary } from "../lib/store"
import type { Book } from "../lib/types"
import { Card, Chip, LinkButton, attempt, pageStyle } from "./parts"
import { C } from "./theme"

/** Alle Tags zum An- und Abwählen, dazu ein Feld für neue. */
export function TagChooser({ selected, onChanged }: {
  selected: string[]
  onChanged: (tagIds: string[]) => void
}) {
  const { tags } = useLibrary()
  const [name, setName] = useState("")

  const add = () => attempt(async () => {
    if (!name.trim()) return
    const tag = await library.addTag(name)
    setName("")
    if (!selected.includes(tag.id)) onChanged([...selected, tag.id])
  })

  return <VStack alignment="leading" spacing={14}>
    {tags.length
      ? <FlowLayout spacing={8}>
        {tags.map(tag => {
          const isSelected = selected.includes(tag.id)
          return <Chip
            key={tag.id}
            title={tag.name}
            selected={isSelected}
            action={() => onChanged(isSelected
              ? selected.filter(id => id !== tag.id)
              : [...selected, tag.id])}
          />
        })}
      </FlowLayout>
      : <Text font="subheadline" foregroundStyle={C.quiet}>
        Mit Tags baust du dir Listen, zum Beispiel „Lieblingsbücher“ oder „Krimi“. Ein Buch kann in mehreren stehen.
      </Text>}
    <HStack
      spacing={10}
      modifiers={modifiers()
        .padding({ horizontal: 14, vertical: 6 })
        .background({ style: C.soft, shape: { type: "rect", cornerRadius: 14 } })}
    >
      <TextField
        title="Neuer Tag"
        prompt="Neuer Tag"
        value={name}
        onChanged={setName}
        onSubmit={add}
        submitLabel="done"
        foregroundStyle={C.ink}
      />
      <LinkButton title="Hinzufügen" action={add} disabled={!name.trim()} />
    </HStack>
  </VStack>
}

/** Tags eines Buchs direkt von der Buchseite aus ändern */
export function TagSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const [tagIds, setTagIds] = useState(book.tagIds)
  return <NavigationStack
    tint={C.accent}
    presentationDetents={["medium", "large"]}
    presentationDragIndicator="visible"
  >
    <ScrollView
      background={C.page}
      navigationTitle="Tags"
      navigationBarTitleDisplayMode="inline"
      toolbar={{
        cancellationAction: <Button title="Abbrechen" action={onClose} />,
        confirmationAction: <Button
          title="Fertig"
          action={async () => {
            const current = library.book(book.id)
            if (!current || await attempt(() => library.save({ ...current, tagIds }))) onClose()
          }}
        />,
      }}
    >
      <VStack modifiers={pageStyle()}>
        <Card>
          <TagChooser selected={tagIds} onChanged={setTagIds} />
        </Card>
      </VStack>
    </ScrollView>
  </NavigationStack>
}
