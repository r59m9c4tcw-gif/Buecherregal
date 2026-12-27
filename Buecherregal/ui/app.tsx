import { Label, TabView, useEffect, useState } from "scripting"
import { backupIfDue } from "../lib/backup"
import { library } from "../lib/store"
import { ListsScreen } from "./lists"
import { ReviewScreen } from "./review"
import { ShelfScreen } from "./shelf"
import { C } from "./theme"

/** onExit fehlt, wenn die App als Home-Tab von Scripting läuft. */
export function App({ onExit }: { onExit?: () => void }) {
  const [tab, setTab] = useState(0)

  useEffect(() => {
    library.load().then(backupIfDue)
  }, [])

  return <TabView tabIndex={tab} onTabIndexChanged={setTab} tint={C.accent}>
    <ShelfScreen tag={0} tabItem={<Label title="Regal" systemImage="books.vertical" />} onExit={onExit} />
    <ListsScreen tag={1} tabItem={<Label title="Listen" systemImage="square.stack" />} />
    <ReviewScreen tag={2} tabItem={<Label title="Rückblick" systemImage="sun.max" />} />
  </TabView>
}
