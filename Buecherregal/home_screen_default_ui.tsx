import { Script } from "scripting"
import { library } from "./lib/store"
import { App } from "./ui/app"

// Das Skript kann zusätzlich einzeln geöffnet und dort geändert worden sein.
Script.onHomeTabEvent(event => {
  if (event === "selected") library.load()
})

/** Die App als eigener Tab in Scripting (Einstellungen → Show Home Tab) */
export default function HomeScreen() {
  return <App />
}
