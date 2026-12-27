import { Navigation, Script } from "scripting"
import { App } from "./ui/app"

function Main() {
  const dismiss = Navigation.useDismiss()
  return <App onExit={() => dismiss()} />
}

async function run() {
  await Navigation.present({
    element: <Main />,
    modalPresentationStyle: "fullScreen",
  })
  Script.exit()
}

run()
