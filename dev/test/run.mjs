import { build } from "esbuild"
import { fileURLToPath } from "node:url"
import path from "node:path"

const here = path.dirname(fileURLToPath(import.meta.url))
const outfile = path.join(here, "../node_modules/.cache/test.mjs")
await build({
  entryPoints: [path.join(here, "lib.test.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  alias: { scripting: path.join(here, "../mock/scripting_node.mjs") },
  logLevel: "warning",
})
process.env.PROJEKT = path.join(here, "../..")
await import(outfile)
