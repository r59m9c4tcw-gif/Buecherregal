// Baut die Vorschau nach preview/out/index.html. Im Browser öffnen, am besten in Handybreite.
import { build } from "esbuild"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, "out")
await build({
  entryPoints: [path.join(here, "main.jsx")],
  outdir: out,
  bundle: true,
  format: "iife",
  jsx: "transform",
  jsxFactory: "createElement",
  jsxFragment: "Fragment",
  inject: [path.join(here, "inject.js")],
  alias: { scripting: path.join(here, "scripting.jsx") },
  nodePaths: [path.join(here, "../node_modules")],
  define: { "process.env.NODE_ENV": '"development"' },
  logLevel: "warning",
  plugins: [{
    name: "speicher",
    setup(b) {
      b.onResolve({ filter: /^\.(\.\/lib)?\/storage$/ }, () => ({ path: path.join(here, "memory_storage.ts") }))
    },
  }],
})
fs.writeFileSync(path.join(out, "index.html"), `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Bücherregal Vorschau</title><link rel="stylesheet" href="main.css"><div id="root"></div><script src="main.js"></script></html>`)
console.log(path.join(out, "index.html"))
