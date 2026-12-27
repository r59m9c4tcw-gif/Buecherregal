import { createRoot } from "react-dom/client"
import { App } from "../../Buecherregal/ui/app"
import { library } from "../../Buecherregal/lib/store"
import { emptyBook } from "../../Buecherregal/lib/types"
import "./style.css"

// Erfundene Bücher
const BOOKS = [
  ["Das Haus am Birkenweg", "Mira Lindqvist", "read", 5, "2026-11-28", ["Lieblingsbücher", "Familie"], 412, ["#d9c7a3", "#8a4b34", "tree"]],
  ["Salz und Sterne", "Jonas Okafor", "reading", 0, null, ["Reise"], 288, ["#20424f", "#e9c46a", "sun"]],
  ["Die Uhrmacherin von Triest", "Elena Marchetti", "read", 4.5, "2026-11-03", ["Lieblingsbücher", "Italien"], 356, ["#7d2e2e", "#f0dcc0", "ring"]],
  ["Moos", "Tilda Brandt", "read", 4, "2026-09-17", ["Natur"], 198, ["#56693f", "#e8e2c4", "tree"]],
  ["Eine kurze Geschichte des Regens", "Pavel Hron", "read", 3.5, "2026-09-02", ["Natur", "Sachbuch"], 264, null],
  ["Nachts, wenn die Brote gehen", "Ayşe Demirel", "read", 4.5, "2026-07-21", ["Familie"], 231, ["#e3a857", "#4a2d1a", "sun"]],
  ["Der Apfeldieb", "Karl Wenzel", "read", 3, "2026-05-30", ["Krimi"], 320, null],
  ["Unter dem Feigenbaum", "Elena Marchetti", "read", 5, "2026-05-08", ["Lieblingsbücher", "Italien", "Reise"], 402, ["#c76b4a", "#f7e7cf", "tree"]],
  ["Kaltes Licht", "Ingrid Sollberg", "read", 2.5, "2026-02-11", ["Krimi"], 377, ["#2f3542", "#d8a48f", "ring"]],
  ["Wintergarten", "Mira Lindqvist", "want", 0, null, [], 305, null],
  ["Die Vermessung der Wolken", "Pavel Hron", "read", 4, "2025", ["Sachbuch"], 290, ["#8fa6b2", "#f5efe3", "sun"]],
]
// "Elena Marchetti" gibt es in beiden Sprachen, zuletzt auf Englisch.
const LANGUAGES = ["de", "en", "en", "de", "de", "de", "de", "de", "en", null, "de"]
const art = { tree: c => `<circle cx="100" cy="185" r="52" fill="${c}"/><rect x="95" y="185" width="10" height="90" fill="${c}"/>`, sun: c => `<circle cx="100" cy="210" r="46" fill="${c}"/><rect y="235" width="200" height="4" fill="${c}"/>`, ring: c => `<circle cx="100" cy="200" r="50" fill="none" stroke="${c}" stroke-width="9"/>` }
const coverSvg = (title, author, [bg, fg, kind]) => {
  const lines = title.split(/(?<=.{9,})\s/)
  return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="${bg}"/>${art[kind](fg)}
<g fill="${fg}" font-family="serif" font-size="19" text-anchor="middle">${lines.map((l, i) => `<text x="100" y="${44 + i * 23}">${l}</text>`).join("")}<text x="100" y="286" font-size="12">${author}</text></g></svg>`)
}

const files = new Map()
globalThis.previewFile = path => files.get(path.split("/").pop())
const storage = new Map()
const ask = html => new Promise(resolve => {
  const box = document.createElement("div")
  box.className = "dialog"
  box.innerHTML = `<div>${html}</div>`
  box.onclick = event => {
    if (event.target.tagName !== "BUTTON") return
    box.remove()
    resolve(event.target.value === "ok" ? box.querySelector("input")?.value ?? true : null)
  }
  document.body.append(box)
})
Object.assign(globalThis, {
  UUID: { string: () => crypto.randomUUID() },
  Storage: { get: key => storage.get(key) ?? null, set: (key, value) => storage.set(key, value) },
  HapticFeedback: { selection() {}, lightImpact() {}, mediumImpact() {} },
  FileManager: { appGroupDocumentsDirectory: "/g", temporaryDirectory: "/t", iCloudDocumentsDirectory: "/i", isiCloudEnabled: true,
    exists: async path => !path.startsWith("/i"), createDirectory: async () => {}, remove: async () => {}, copyFile: async (a, b) => files.set(b.split("/").pop(), files.get(a.split("/").pop())) },
  Dialog: {
    alert: o => ask(`<b>${o.title}</b><span>${o.message}</span><button value="ok">OK</button>`),
    confirm: async o => !!(await ask(`<b>${o.title}</b><span>${o.message}</span><button value="">${o.cancelLabel}</button><button value="ok">${o.confirmLabel}</button>`)),
    prompt: o => ask(`<b>${o.title}</b><span>${o.message ?? ""}</span><input value="${o.defaultValue ?? ""}"><button value="">${o.cancelLabel}</button><button value="ok">${o.confirmLabel}</button>`),
  },
  // window.isbnText simuliert, was die Texterkennung auf dem Foto liest.
  Photos: { takePhoto: async () => ({}), pickPhotos: async () => [{}] },
  Vision: { recognizeText: async () => ({ text: globalThis.isbnText ?? "", candidates: [] }) },
  // window.answer(url) simuliert Antworten aus dem Netz. Ohne sie ist alles offline.
  fetch: async url => {
    const body = globalThis.answer?.(url)
    if (body === undefined) throw new Error("offline")
    return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) }
  },
})

async function start() {
  if (!location.hash.includes("leer")) {
    await library.load()
    const now = Date.now()
    for (const [i, [title, authors, status, rating, finishedAt, tags, pages, art]] of BOOKS.entries()) {
      const tagIds = []
      for (const tag of tags) tagIds.push((await library.addTag(tag)).id)
      if (art) files.set(`c${i}.jpg`, coverSvg(title, authors, art))
      await library.save({
        ...emptyBook(`buch-${i}`, now - i), title, authors, status, rating, finishedAt, language: LANGUAGES[i], tagIds, pages, cover: art ? `c${i}.jpg` : null,
        ...(i === 0 ? { subtitle: "Roman", publisher: "Birkenverlag", year: 2024, isbn: "9783551551672", startedAt: "2026-11-12",
          notes: "Dieses leise Ende. Ich habe das letzte Kapitel zweimal gelesen und dann das Licht noch lange angelassen.",
          description: "Drei Generationen, ein Haus und ein Sommer, in dem alles zur Sprache kommt. ".repeat(6).trim() } : {}),
      })
    }
  }
  createRoot(document.getElementById("root")).render(<App onExit={() => {}} />)
}

// Wie in SwiftUI: Eine Ansicht wird breit, sobald etwas in ihr Breite verlangt.
const measure = () => {
  const visit = element => {
    let fill = !!element.dataset?.fill || (element.classList.contains("h") && [...element.children].some(c => c.classList.contains("sp")))
    for (const child of element.children) if (visit(child)) fill = fill || /(^|\s)(m|v|h|plain)(\s|$)/.test(element.className)
    if (element.dataset?.stop) fill = false
    element.classList.toggle("fill", fill)
    return fill && !element.classList.contains("over")
  }
  visit(document.getElementById("root"))
}
new MutationObserver(measure).observe(document.getElementById("root"), { childList: true, subtree: true })
start()
