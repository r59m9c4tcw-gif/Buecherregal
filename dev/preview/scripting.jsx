// Grobe Nachbildung der Scripting-Ansichten in HTML. Sie zeigt Aufbau, Farben und Abläufe,
// ist aber keine pixelgenaue Kopie von iOS.
import * as React from "react"
export { useEffect, useMemo, useRef, useState } from "react"
export { Fragment } from "react"

const { createContext, useContext, useState } = React
export const createElement = React.createElement
globalThis.createElement = React.createElement
globalThis.Fragment = React.Fragment

const dark = () => matchMedia("(prefers-color-scheme: dark)").matches
const color = style => (style && typeof style === "object" && "light" in style ? (dark() ? style.dark : style.light) : style === "clear" ? "transparent" : style)
const px = value => (value === undefined ? undefined : `${value}px`)

const FONTS = { largeTitle: 34, title: 28, title2: 22, title3: 20, headline: 17, subheadline: 15, body: 17, callout: 16, footnote: 13, caption: 12 }
const WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 }
const radiusOf = shape => (shape === "capsule" ? "999px" : shape === "circle" ? "50%" : typeof shape === "object" ? px(shape.cornerRadius) : 0)
const FLEX = { leading: "flex-start", center: "center", trailing: "flex-end", top: "flex-start", bottom: "flex-end", lastTextBaseline: "last baseline", firstTextBaseline: "baseline" }
const place = (alignment = "center") => ({
  alignItems: /leading/i.test(alignment) ? "flex-start" : /trailing/i.test(alignment) ? "flex-end" : "center",
  justifyContent: /^top/.test(alignment) ? "flex-start" : /^bottom/.test(alignment) ? "flex-end" : "center",
})

const Disabled = createContext(false)

/** Jeder Modifier legt sich wie in SwiftUI als neue Hülle um die Ansicht. */
const APPLY = {
  padding(node, value) {
    const p = value === true ? { horizontal: 16, vertical: 16 } : typeof value === "number" ? { horizontal: value, vertical: value } : value
    const side = (a, b) => p[a] ?? p[b] ?? 0
    const s = { top: side("top", "vertical"), bottom: side("bottom", "vertical"), left: side("leading", "horizontal"), right: side("trailing", "horizontal") }
    const negative = Object.values(s).some(v => v < 0)
    return <div className="m" style={negative
      ? { margin: `${s.top}px ${s.right}px ${s.bottom}px ${s.left}px`, width: `calc(100% + ${-s.left - s.right}px)` }
      : { padding: `${s.top}px ${s.right}px ${s.bottom}px ${s.left}px` }}
    >{node}</div>
  },
  frame(node, f) {
    const style = { ...place(f.alignment), minWidth: px(f.minWidth), minHeight: px(f.minHeight) }
    if (f.width !== undefined) Object.assign(style, { width: px(f.width), flexShrink: 0 })
    if (f.height !== undefined) Object.assign(style, { height: px(f.height), flexShrink: 0 })
    if (f.maxHeight === "infinity") style.height = "100%"
    if (typeof f.maxWidth === "number") style.maxWidth = px(f.maxWidth)
    return <div className="m" data-fill={f.maxWidth === "infinity" ? 1 : undefined} data-stop={f.width !== undefined ? 1 : undefined} style={style}>{node}</div>
  },
  aspectRatio: (node, r) => <div className="m" style={{ aspectRatio: String(r.value) }}>{node}</div>,
  background(node, b) {
    const shaped = b && typeof b === "object" && "style" in b
    return <div className="m" style={{ background: color(shaped ? b.style : b), borderRadius: shaped ? radiusOf(b.shape) : 0 }}>{node}</div>
  },
  overlay(node, o) {
    const { alignment, content } = "content" in o ? o : { alignment: "center", content: o }
    return <div className="m" style={{ position: "relative" }}>{node}<div className="over" style={place(alignment)}>{content}</div></div>
  },
  clipShape: (node, s) => <div className="m" style={{ overflow: "hidden", borderRadius: radiusOf(s) }}>{node}</div>,
  shadow: (node, s) => <div className="m" style={{ filter: `drop-shadow(${s.x ?? 0}px ${s.y ?? 0}px ${s.radius}px ${s.color})` }}>{node}</div>,
  offset: (node, o) => <div className="m" style={{ transform: `translate(${o.x}px, ${o.y}px)` }}>{node}</div>,
  rotationEffect: (node, degrees) => <div className="m" style={{ transform: `rotate(${degrees}deg)` }}>{node}</div>,
  opacity: (node, value) => <div className="m" style={{ opacity: value }}>{node}</div>,
  foregroundStyle: (node, value) => <div className="m" style={{ color: color(value) }}>{node}</div>,
  tint: (node, value) => <div className="m" style={{ "--tint": color(value) }}>{node}</div>,
  contentShape: node => node,
}

function Chain() {
  const steps = []
  const chain = new Proxy({ steps }, {
    get: (target, key) => (key === "steps" ? steps : value => {
      if (!APPLY[key]) throw new Error(`Modifier ${String(key)} fehlt in der Vorschau`)
      steps.push([key, value])
      return chain
    }),
  })
  return chain
}
export const modifiers = () => Chain()

function textStyle(p) {
  const heading = p.font === "headline" ? 600 : undefined
  return {
    fontSize: px(typeof p.font === "number" ? p.font : FONTS[p.font]),
    fontFamily: p.fontDesign === "serif" ? "var(--serif)" : undefined,
    fontWeight: WEIGHTS[p.fontWeight] ?? heading,
    color: color(p.foregroundStyle),
    textAlign: { leading: "left", center: "center", trailing: "right" }[p.multilineTextAlignment],
    lineHeight: p.lineSpacing ? 1.25 + p.lineSpacing / 17 : undefined,
    fontVariantNumeric: p.monospacedDigit ? "tabular-nums" : undefined,
  }
}

function wrap(node, p) {
  for (const key of Object.keys(p)) {
    if (p[key] === undefined || key === "foregroundStyle") continue
    if (APPLY[key]) node = APPLY[key](node, p[key])
  }
  if (p.modifiers) for (const [key, value] of p.modifiers.steps) node = APPLY[key](node, value)
  if (p.sheet) node = <>{node}{[p.sheet].flat().map((s, i) => <Sheet key={i} {...s} />)}</>
  if (p.disabled) node = <Disabled.Provider value={true}>{node}</Disabled.Provider>
  return node
}

const a11y = p => ({
  "aria-label": p.accessibilityLabel,
  "aria-hidden": p.accessibilityHidden || undefined,
  "aria-pressed": p.accessibilityAddTraits === "isSelected" || undefined,
})

const stack = (className, css) => p => {
  React.useEffect(() => {
    p.onAppear?.()
    return () => p.onDisappear?.()
  }, [])
  return wrap(<div className={className} {...a11y(p)} style={{ ...textStyle(p), gap: px(p.spacing ?? 8), ...css(p) }}>{p.children}</div>, p)
}
export const VStack = stack("v", p => ({ alignItems: FLEX[p.alignment ?? "center"] }))
export const LazyVStack = stack("v lazy", p => ({ alignItems: FLEX[p.alignment ?? "center"] }))
export const HStack = stack("h", p => ({ alignItems: FLEX[p.alignment ?? "center"] }))
export const ZStack = stack("z", () => ({}))
export const FlowLayout = stack("flow", () => ({}))
export const LazyVGrid = p => {
  const [{ size, spacing }] = p.columns
  return wrap(<div data-fill="1" style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${size.min}px, 1fr))`, columnGap: px(spacing), rowGap: px(p.spacing) }}>{p.children}</div>, p)
}
export const Spacer = () => <div className="sp" />
export const EmptyView = () => null

export const Text = p => {
  const lines = typeof p.lineLimit === "number" ? p.lineLimit : undefined
  if (p.children !== undefined && p.children !== null && typeof p.children !== "string") {
    throw new Error(`Text erwartet genau einen String, bekam ${JSON.stringify(p.children)}`)
  }
  return wrap(<span className="t" role={p.accessibilityAddTraits === "isHeader" ? "heading" : undefined} aria-level={p.accessibilityAddTraits === "isHeader" ? 1 : undefined}
    style={{ ...textStyle(p), ...(lines ? { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" } : {}) }}
  >{p.children}</span>, p)
}

const SYMBOLS = {
  "star.fill": "★", star: "☆", "star.leadinghalf.filled": "★", plus: "＋", xmark: "✕", ellipsis: "⋯", "chevron.right": "›", "chevron.down": "⌄",
  magnifyingglass: "⌕", "xmark.circle.fill": "⊗", tag: "#", "checkmark.circle.fill": "●", circle: "○", icloud: "☁", "icloud.and.arrow.up": "☁",
  "books.vertical": "▥", "square.stack": "❐", "sun.max": "☀", "barcode.viewfinder": "▦", "text.viewfinder": "▤", pencil: "✎", "arrow.up.arrow.down": "⇅", trash: "🗑", keyboard: "⌨", globe: "◍",
  folder: "🗀", "clock.arrow.circlepath": "↺", "square.and.arrow.down": "⤓", "arrow.down.circle": "⤓", camera: "◉", photo: "▣", book: "▯", "book.closed": "▮",
  "exclamationmark.triangle": "⚠",
}
export const Image = p => {
  if (p.imageUrl) {
    const [loaded, setLoaded] = useState(false)
    return wrap(<><img className="img" alt="" src={p.imageUrl} onLoad={() => setLoaded(true)} style={{ objectFit: "cover", display: loaded ? undefined : "none" }} />{loaded ? null : p.placeholder}</>, p)
  }
  if (p.filePath) {
    return wrap(<img className="img" alt="" src={globalThis.previewFile(p.filePath)} style={{ objectFit: p.scaleToFill ? "cover" : "contain" }} />, p)
  }
  if (!SYMBOLS[p.systemName]) throw new Error(`Symbol ${p.systemName} fehlt in der Vorschau`)
  const half = p.systemName === "star.leadinghalf.filled"
  return wrap(<span className={half ? "sym half" : "sym"} {...a11y(p)} style={{ ...textStyle(p), fontWeight: 400 }}>{SYMBOLS[p.systemName]}</span>, p)
}
export const Label = p => <span className="label"><span className="sym">{SYMBOLS[p.systemImage]}</span><span>{p.title}</span></span>
export const Rectangle = p => wrap(<div data-fill="1" {...a11y(p)} role={p.accessibilityLabel ? "img" : undefined} style={{ height: "100%", background: color(p.fill) }} />, p)
export const RoundedRectangle = p => wrap(<div data-fill="1" style={{ height: "100%", background: color(p.fill), borderRadius: px(p.cornerRadius) }} />, p)

export const Button = p => {
  const disabled = useContext(Disabled) || p.disabled
  const icon = p.systemImage && (p.iconOnly ?? useContext(InBar))
  return wrap(<button className={p.buttonStyle === "plain" ? "plain" : p.role === "destructive" ? "std danger" : "std"} disabled={disabled}
    {...a11y(p)} aria-label={p.accessibilityLabel ?? (icon ? p.title : undefined)}
    onClick={event => { event.stopPropagation(); p.action() }}
  >{p.children ?? (icon ? <span className="sym">{SYMBOLS[p.systemImage]}</span> : p.title)}</button>, { ...p, disabled: undefined })
}

const InBar = createContext(false)

export const Menu = p => {
  const [open, setOpen] = useState(false)
  return <div className="menu">
    <button className={p.label ? "plain" : "std"} aria-label={p.title} onClick={() => setOpen(!open)}>
      {p.label ?? <span className="sym">{SYMBOLS[p.systemImage]}</span>}
    </button>
    {open ? <InBar.Provider value={false}><div className="pop" onClickCapture={() => setTimeout(() => setOpen(false))}>{p.children}</div></InBar.Provider> : null}
  </div>
}

export const Picker = p => wrap(<div className={`picker ${p.pickerStyle}`} role="radiogroup" aria-label={p.title} data-fill={p.pickerStyle === "segmented" ? 1 : undefined}>
  {p.pickerStyle === "menu"
    ? <select value={p.value} onChange={event => p.onChanged(event.target.value)}>
      {p.children.map(child => <option key={child.props.tag} value={child.props.tag}>{child.props.children}</option>)}
    </select>
    : p.children.map(child => <button key={child.props.tag} role="radio" aria-checked={p.value === child.props.tag} onClick={() => p.onChanged(child.props.tag)}>
      {child.props.children}
    </button>)}
</div>, { ...p })

export const DatePicker = p => wrap(<label className="row" data-fill="1"><span>{p.title}</span>
  <input type="date" value={new Date(p.value).toISOString().slice(0, 10)} max={new Date(p.endDate).toISOString().slice(0, 10)}
    onChange={event => p.onChanged(new Date(`${event.target.value}T12:00`).getTime())} /></label>, p)

export const Toggle = p => <label className="row" data-fill="1"><span>{p.children ?? p.title}</span>
  <input type="checkbox" role="switch" checked={p.value} onChange={event => p.onChanged(event.target.checked)} /></label>

export const TextField = p => {
  const props = {
    "aria-label": p.title, placeholder: p.prompt, value: p.value, autoFocus: p.autofocus, "data-fill": 1,
    onChange: event => p.onChanged(event.target.value), style: textStyle(p),
  }
  const rows = p.lineLimit?.min
  return wrap(rows > 1
    ? <textarea rows={rows} {...props} />
    : <input {...props} onKeyDown={event => event.key === "Enter" && p.onSubmit?.()} />, p)
}
export const ProgressView = p => wrap(<div className="v" style={{ alignItems: "center", gap: 6, color: color(p.foregroundStyle) }}><span className="spin" />{p.title ? <span>{p.title}</span> : null}</div>, p)

const Bar = createContext(null)

const barItems = items => [items ?? []].flat().map((item, i) => <React.Fragment key={i}>{item}</React.Fragment>)

export const ScrollView = p => {
  if (p.axes === "horizontal") return wrap(<div className="hscroll" data-fill="1">{p.children}</div>, p)
  const back = useContext(Bar)
  const { toolbar = {}, navigationDestination: next } = p
  return <>
    <section className="page" style={{ background: color(p.background) }}>
      <InBar.Provider value={true}><header>
        <div className="side">{back ? <button className="std" aria-label="Zurück" onClick={back}>‹</button> : null}{barItems(toolbar.topBarLeading)}{barItems(toolbar.cancellationAction)}</div>
        <b>{p.navigationTitle}</b>
        <div className="side">{barItems(toolbar.topBarTrailing)}{barItems(toolbar.confirmationAction)}</div>
      </header></InBar.Provider>
      <div className="scroll"><div className="v" style={{ alignItems: "center" }}>{p.children}</div></div>
      {[p.sheet ?? []].flat().map((s, i) => <Sheet key={i} {...s} />)}
    </section>
    {next?.isPresented ? <Bar.Provider value={() => next.onChanged(false)}>{next.content}</Bar.Provider> : null}
  </>
}

function Sheet({ isPresented, onChanged, content }) {
  if (!isPresented) return null
  return <Bar.Provider value={null}><div className="dim" onClick={() => onChanged(false)} /><div className="sheet">{content}</div></Bar.Provider>
}

export const NavigationStack = p => <div className="nav" style={p.tint ? { "--tint": color(p.tint) } : undefined}>{p.children}</div>

export const TabView = p => <div className="tabs" style={{ "--tint": color(p.tint) }}>
  {p.children.map(child => <div key={child.props.tag} className="tab" hidden={child.props.tag !== p.tabIndex}>{child}</div>)}
  <nav>{p.children.map(child => <button key={child.props.tag} aria-current={child.props.tag === p.tabIndex} onClick={() => p.onTabIndexChanged(child.props.tag)}>
    {child.props.tabItem}</button>)}</nav>
</div>

export const Path = { join: (...parts) => parts.join("/").replace(/\/+/g, "/"), basename: file => file.split("/").pop() }
export const Navigation = { useDismiss: () => () => {} }
export const Script = { exit() {} }
