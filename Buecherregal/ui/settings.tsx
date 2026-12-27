import {
  Button, NavigationStack, ProgressView, ScrollView, Text, Toggle, VStack, useEffect, useState,
} from "scripting"
import {
  backupToICloud, discardSnapshot, exportToFiles, isAutomatic, isICloudAvailable, lastBackup, listBackups,
  pruneBackups, readBackup, readEarlier, restore, setAutomatic,
} from "../lib/backup"
import type { BackupFile } from "../lib/backup"
import { formatDay, toDay } from "../lib/dates"
import { countBooks } from "../lib/query"
import { SCHEMA_VERSION } from "../lib/schema"
import { earlierStates } from "../lib/storage"
import type { EarlierState } from "../lib/storage"
import { useLibrary } from "../lib/store"
import { APP_VERSION } from "../lib/version"
import { Card, LinkButton, PrimaryButton, attempt, pageStyle } from "./parts"
import { C } from "./theme"

export function Settings({ onClose }: { onClose: () => void }) {
  const { books } = useLibrary()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [automatic, setAutomaticState] = useState(isAutomatic)
  const [backups, setBackups] = useState<BackupFile[]>([])
  const [earlier, setEarlier] = useState<EarlierState[]>([])
  const iCloud = isICloudAvailable()
  const last = lastBackup()

  const refresh = async () => {
    try {
      setEarlier(await earlierStates())
      setBackups(await listBackups())
    } catch (error) {
      console.log(`Sicherungen auflisten: ${error}`)
    }
  }
  useEffect(() => {
    refresh()
  }, [])

  const run = async (label: string, action: () => Promise<string | null>) => {
    setMessage(null)
    setBusy(label)
    await attempt(async () => setMessage(await action()))
    setBusy(null)
    await refresh()
  }

  const backup = () => run("Wird gesichert …", async () => {
    await backupToICloud()
    await pruneBackups()
    return `${countBooks(books.length)} in iCloud gesichert.`
  })

  const saveFile = () => run("Wird vorbereitet …", async () =>
    (await exportToFiles()) ? "Sicherung gespeichert." : null)

  const restoreFrom = (read: () => ReturnType<typeof readBackup>) => run("Wird geprüft …", async () => {
    const snapshot = await read()
    try {
      const confirmed = await Dialog.confirm({
        title: "Diesen Stand wiederherstellen?",
        message: `Er enthält ${countBooks(snapshot.books.length)}. ` + (books.length
          ? `Dein jetziges Regal (${countBooks(books.length)}) wird ersetzt und vorher noch einmal gesichert.`
          : ""),
        cancelLabel: "Abbrechen",
        confirmLabel: "Wiederherstellen",
      })
      if (!confirmed) return null
      setBusy("Wird wiederhergestellt …")
      await restore(snapshot)
      return `${countBooks(snapshot.books.length)} wiederhergestellt.`
    } finally {
      await discardSnapshot(snapshot)
    }
  })

  const restoreFromFile = async () => {
    const [path] = (await DocumentPicker.pickFiles({ types: ["public.zip-archive"] })) ?? []
    if (path) await restoreFrom(() => readBackup(path))
  }

  return <NavigationStack tint={C.accent}>
    <ScrollView
      background={C.page}
      navigationTitle="Sicherung"
      navigationBarTitleDisplayMode="inline"
      toolbar={{ confirmationAction: <Button title="Fertig" action={onClose} /> }}
    >
      <VStack alignment="leading" spacing={16} modifiers={pageStyle()}>
        <Card title="In iCloud sichern">
          <Text foregroundStyle={C.quiet}>
            {iCloud
              ? "Legt alle Bücher, Cover, Bewertungen und Listen als Datei in iCloud Drive ab. Die letzten zehn Sicherungen bleiben erhalten."
              : "iCloud ist gerade nicht erreichbar. Melde dich in den iOS-Einstellungen bei iCloud an und erlaube Scripting den Zugriff auf iCloud Drive."}
          </Text>
          <Text font="subheadline" fontWeight="medium" foregroundStyle={C.ink}>
            {last ? `Letzte Sicherung: ${formatDay(toDay(last))}` : "Noch keine Sicherung"}
          </Text>
          {busy
            ? <ProgressView title={busy} tint={C.accent} foregroundStyle={C.quiet} />
            : <PrimaryButton
              title="Jetzt sichern"
              systemImage="icloud.and.arrow.up"
              action={backup}
              disabled={!iCloud || !books.length}
            />}
          {message ? <Text font="subheadline" foregroundStyle={C.accent}>{message}</Text> : null}
          {iCloud
            ? <Toggle
              value={automatic}
              tint={C.accent}
              onChanged={on => {
                setAutomatic(on)
                setAutomaticState(on)
              }}
            >
              <VStack alignment="leading" spacing={2}>
                <Text foregroundStyle={C.ink}>Automatisch sichern</Text>
                <Text font="caption" foregroundStyle={C.quiet}>
                  Beim Öffnen, höchstens einmal am Tag und nur bei Änderungen
                </Text>
              </VStack>
            </Toggle>
            : null}
        </Card>

        <Card title="Wiederherstellen">
          {backups.map(item =>
            <LinkButton
              key={item.name}
              title={item.label}
              systemImage="clock.arrow.circlepath"
              action={() => restoreFrom(() => readBackup(item.path))}
              disabled={busy !== null}
            />)}
          {backups.length
            ? null
            : <Text foregroundStyle={C.quiet}>In iCloud liegt noch keine Sicherung.</Text>}
          <LinkButton title="Aus einer Datei" systemImage="folder" action={restoreFromFile} disabled={busy !== null} />
        </Card>

        {earlier.length
          ? <Card title="Frühere Stände">
            <Text foregroundStyle={C.quiet}>
              Falls mal etwas schiefgeht: Dein iPhone merkt sich die letzten 14 Tage, an denen sich etwas geändert hat. Jeder Stand ist vom Beginn des Tages.
            </Text>
            {earlier.map(state =>
              <LinkButton
                key={state.name}
                title={formatDay(state.day) + (state.beforeUpdate ? " (vor einem Update)" : "")}
                systemImage="clock.arrow.circlepath"
                action={() => restoreFrom(() => readEarlier(state.name))}
                disabled={busy !== null}
              />)}
          </Card>
          : null}

        <Card title="Als Datei speichern">
          <Text foregroundStyle={C.quiet}>
            Speichert die Sicherung an einem Ort deiner Wahl. Es ist eine ZIP-Datei, die sich auch ohne diese App öffnen lässt.
          </Text>
          <LinkButton
            title="Speicherort wählen"
            systemImage="square.and.arrow.down"
            action={saveFile}
            disabled={busy !== null || !books.length}
          />
        </Card>

        <Text font="caption" foregroundStyle={C.quiet}>{`Version ${APP_VERSION} · Datenformat ${SCHEMA_VERSION}`}</Text>
      </VStack>
    </ScrollView>
  </NavigationStack>
}
