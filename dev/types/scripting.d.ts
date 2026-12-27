/**
 * Eigene, knappe Typen für den Teil der Scripting-API, den das Bücherregal benutzt.
 * Nach der offiziellen Dokumentation geschrieben, nur zum Prüfen am Computer.
 * In der Scripting-App gelten deren eigene Typen.
 */

type Awaitable<T> = T | Promise<T>

// ---------------------------------------------------------------- Globale Objekte

declare class Data {
  readonly size: number
}

declare class UIImage {
  readonly width: number
  readonly height: number
  static fromFile(path: string): UIImage | null
  static fromData(data: Data): UIImage | null
  preparingThumbnail(size: { width: number; height: number }): UIImage | null
  toJPEGData(quality?: number): Data | null
}

declare const FileManager: {
  readonly appGroupDocumentsDirectory: string
  readonly documentsDirectory: string
  readonly temporaryDirectory: string
  readonly iCloudDocumentsDirectory: string
  readonly isiCloudEnabled: boolean
  isFileStoredIniCloud(path: string): boolean
  isiCloudFileDownloaded(path: string): boolean
  downloadFileFromiCloud(path: string): Promise<boolean>
  createDirectory(path: string, recursive?: boolean): Promise<void>
  readDirectory(path: string, recursive?: boolean): Promise<string[]>
  exists(path: string): Promise<boolean>
  copyFile(from: string, to: string): Promise<void>
  remove(path: string): Promise<void>
  readAsString(path: string): Promise<string>
  readAsData(path: string): Promise<Data>
  writeAsString(path: string, content: string): Promise<void>
  writeAsData(path: string, data: Data): Promise<void>
  zip(source: string, destination: string, shouldKeepParent?: boolean): Promise<void>
  unzip(source: string, destination: string): Promise<void>
}

type SqlValue = string | number | boolean | Data | Date | null
type TransactionStep = { sql: string; args?: SqlValue[] }

interface Database {
  execute(sql: string, args?: SqlValue[]): Promise<void>
  fetchAll<T>(sql: string, args?: SqlValue[]): Promise<T[]>
  fetchOne<T>(sql: string, args?: SqlValue[]): Promise<T>
  transaction(steps: TransactionStep[]): Promise<void>
}

declare const SQLite: {
  open(path: string, options?: {
    foreignKeysEnabled?: boolean
    journalMode?: "wal" | "default"
    busyMode?: number
  }): Database
}

declare const Storage: {
  get<T>(key: string): T | null
  set<T>(key: string, value: T): boolean
}

declare const UUID: { string(): string }

declare const Dialog: {
  alert(options: { title?: string; message: string; buttonLabel?: string }): Promise<void>
  confirm(options: {
    title?: string
    message: string
    cancelLabel?: string
    confirmLabel?: string
  }): Promise<boolean>
  prompt(options: {
    title: string
    message?: string
    defaultValue?: string
    placeholder?: string
    cancelLabel?: string
    confirmLabel?: string
  }): Promise<string | null>
}

declare const DocumentPicker: {
  pickFiles(options: { types?: string[]; allowsMultipleSelection?: boolean }): Promise<string[]>
  exportFiles(options: { files: { data: Data; name: string }[] }): Promise<string[]>
}

declare const Photos: {
  takePhoto(): Promise<UIImage | null>
  pickPhotos(count: number): Promise<UIImage[]>
}

declare const HapticFeedback: {
  lightImpact(): void
  mediumImpact(): void
  selection(): void
}

declare const console: { log(...values: unknown[]): void }

interface FetchResponse {
  readonly ok: boolean
  readonly status: number
  json(): Promise<any>
  text(): Promise<string>
  data(): Promise<Data>
}
declare function fetch(url: string, options?: { timeout?: number }): Promise<FetchResponse>

declare class AVCaptureDevice {
  private constructor()
  static default(mediaType: "video" | "audio"): AVCaptureDevice | null
}
declare class AVCaptureDeviceInput {
  private input: unknown
  constructor(device: AVCaptureDevice)
}
declare class AVCaptureMetadataOutput {
  metadataObjectTypes: string[]
  setMetadataObjectsListener(
    listener: ((objects: { type: string; stringValue?: string | null }[]) => void) | null,
  ): void
}
declare class AVCaptureSession {
  configure(change: () => void): void
  canAddInput(input: AVCaptureDeviceInput): boolean
  addInput(input: AVCaptureDeviceInput): void
  canAddOutput(output: AVCaptureMetadataOutput): boolean
  addOutput(output: AVCaptureMetadataOutput): void
  startRunning(): Promise<void>
  stopRunning(): Promise<void>
  dispose(): void
}

// ---------------------------------------------------------------- Modul "scripting"

declare module "scripting" {
  export interface VirtualNode {
    readonly __node: true
  }
  type Child = VirtualNode | string | undefined | null
  type Children = Child | (Child | Child[])[]

  export type Color = `#${string}` | `rgba(${string})` | "clear" | "black" | "white"
  export type DynamicShapeStyle = { light: Color; dark: Color }
  type Style = Color | DynamicShapeStyle
  type Shape = "rect" | "circle" | "capsule" | { type: "rect"; cornerRadius: number }
  type Alignment =
    | "center" | "top" | "bottom" | "leading" | "trailing"
    | "topLeading" | "topTrailing" | "bottomLeading" | "bottomTrailing"
  type Length = number | "infinity"
  type Frame =
    | { width?: number; height?: number; alignment?: Alignment }
    | {
      minWidth?: number
      maxWidth?: Length
      minHeight?: number
      maxHeight?: Length
      alignment?: Alignment
    }
  type Edges = Partial<Record<"horizontal" | "vertical" | "top" | "bottom" | "leading" | "trailing", number>>
  type Font =
    | number | "largeTitle" | "title" | "title2" | "title3" | "headline" | "subheadline"
    | "body" | "callout" | "footnote" | "caption"
  export type KeyboardType =
    | "default" | "numberPad" | "phonePad" | "decimalPad" | "asciiCapable"
    | "numbersAndPunctuation" | "emailAddress" | "URL"
  type Presentation = {
    isPresented: boolean
    onChanged: (isPresented: boolean) => void
    content: VirtualNode
  }
  type ToolbarItems = VirtualNode | VirtualNode[]
  type Trait = "isButton" | "isHeader" | "isSelected"

  export interface CommonViewProps {
    key?: string
    tag?: number | string
    tabItem?: VirtualNode
    modifiers?: ViewModifiers
    padding?: true | number | Edges
    frame?: Frame
    aspectRatio?: { value?: number | null; contentMode: "fit" | "fill" }
    offset?: { x: number; y: number }
    rotationEffect?: number
    opacity?: number
    background?: Style | { style: Style; shape: Shape } | VirtualNode
    foregroundStyle?: Style
    tint?: Style
    overlay?: VirtualNode | { alignment: Alignment; content: VirtualNode }
    clipShape?: Shape
    contentShape?: Shape
    shadow?: { color: Color; radius: number; x?: number; y?: number }
    font?: Font
    fontDesign?: "default" | "rounded" | "serif" | "monospaced"
    fontWeight?: "regular" | "medium" | "semibold" | "bold"
    monospacedDigit?: boolean
    lineLimit?: number | { min: number; max: number; reservesSpace?: boolean }
    lineSpacing?: number
    minScaleFactor?: number
    multilineTextAlignment?: "leading" | "center" | "trailing"
    disabled?: boolean
    buttonStyle?: "automatic" | "bordered" | "borderedProminent" | "borderless" | "plain"
    pickerStyle?: "automatic" | "inline" | "menu" | "segmented"
    datePickerStyle?: "automatic" | "compact" | "graphical"
    progressViewStyle?: "circular" | "linear"
    keyboardType?: KeyboardType
    submitLabel?: "done" | "search" | "next"
    onSubmit?: () => void
    autocorrectionDisabled?: boolean
    scrollIndicator?: "automatic" | "visible" | "hidden" | "never"
    scrollDismissesKeyboard?: "automatic" | "immediately" | "interactively" | "never"
    navigationTitle?: string
    navigationBarTitleDisplayMode?: "automatic" | "inline" | "large"
    navigationDestination?: Presentation
    sheet?: Presentation | Presentation[]
    presentationDetents?: ("medium" | "large" | number)[]
    presentationDragIndicator?: "visible" | "hidden"
    interactiveDismissDisabled?: boolean
    toolbar?: {
      topBarLeading?: ToolbarItems
      topBarTrailing?: ToolbarItems
      cancellationAction?: ToolbarItems
      confirmationAction?: ToolbarItems
    }
    onAppear?: () => void
    onDisappear?: () => void
    accessibilityLabel?: string
    accessibilityValue?: string
    accessibilityHidden?: boolean
    accessibilityElement?: boolean | "ignore" | "combine" | "contain"
    accessibilityAddTraits?: Trait | Trait[]
  }

  export type ViewModifiers = {
    [K in keyof Omit<CommonViewProps, "key" | "modifiers" | "tag">]-?:
      (value: NonNullable<CommonViewProps[K]>) => ViewModifiers
  }
  export function modifiers(): ViewModifiers

  type View<P> = (props: P & CommonViewProps) => VirtualNode
  type HAlign = "leading" | "center" | "trailing"
  type VAlign = "top" | "center" | "bottom" | "firstTextBaseline" | "lastTextBaseline"

  export const VStack: View<{ alignment?: HAlign; spacing?: number; children?: Children }>
  export const LazyVStack: View<{ alignment?: HAlign; spacing?: number; children?: Children }>
  export const HStack: View<{ alignment?: VAlign; spacing?: number; children?: Children }>
  export const ZStack: View<{ alignment?: Alignment; children?: Children }>
  export const LazyVGrid: View<{
    columns: { size: { type: "adaptive"; min: number; max?: Length }; spacing?: number; alignment?: Alignment }[]
    alignment?: HAlign
    spacing?: number
    children?: Children
  }>
  export const FlowLayout: View<{ spacing?: number; children?: Children }>
  export const ScrollView: View<{ axes?: "horizontal" | "vertical" | "all"; children?: Children }>
  export const NavigationStack: View<{ children: VirtualNode }>
  export const TabView: View<{
    tabIndex: number
    onTabIndexChanged: (index: number) => void
    children: VirtualNode[]
  }>
  export const Spacer: View<{ minLength?: number }>
  export const EmptyView: View<{}>
  export const Text: View<{ children?: string }>
  export const Label: View<{ title: string; systemImage: string }>
  export const Image: View<
    ({ systemName: string } | { filePath: string }) &
    { resizable?: boolean; scaleToFill?: boolean; scaleToFit?: boolean }
  >
  export const Rectangle: View<{ fill?: Style }>
  export const RoundedRectangle: View<{ fill?: Style; cornerRadius: number }>
  export const Button: View<
    { action: () => Awaitable<unknown>; role?: "destructive" | "cancel" } &
    ({ title: string; systemImage?: string; children?: undefined } | { title?: undefined; children: VirtualNode })
  >
  export const Menu: View<
    { children?: VirtualNode | (VirtualNode | undefined | null)[] } &
    ({ title: string; systemImage?: string } | { label: VirtualNode })
  >
  export const Picker: View<{
    title: string
    value: string
    onChanged: (value: string) => void
    children: VirtualNode[]
  }>
  export const DatePicker: View<{
    title: string
    value: number
    onChanged: (value: number) => void
    startDate?: number
    endDate?: number
    displayedComponents?: ("date" | "hourAndMinute")[]
  }>
  export const Toggle: View<
    { value: boolean; onChanged: (value: boolean) => void } &
    ({ title: string } | { children: VirtualNode })
  >
  export const TextField: View<{
    title: string
    prompt?: string
    value: string
    onChanged: (value: string) => void
    axis?: "horizontal" | "vertical"
    autofocus?: boolean
  }>
  export const ProgressView: View<{ title?: string }>
  export const CaptureVideoPreviewView: View<{
    session: AVCaptureSession
    videoDevice?: AVCaptureDevice
    videoGravity?: "resizeAspect" | "resizeAspectFill"
  }>

  export function useState<T>(initial: T | (() => T)): [T, (next: T | ((previous: T) => T)) => void]
  export function useEffect(effect: () => void | (() => void), dependencies: unknown[]): void
  export function useMemo<T>(create: () => T, dependencies: unknown[]): T
  export function useRef<T>(initial: T): { current: T }

  export const Path: {
    join(...parts: string[]): string
    basename(path: string): string
  }
  export const Navigation: {
    present(options: { element: VirtualNode; modalPresentationStyle?: "fullScreen" | "pageSheet" }): Promise<unknown>
    useDismiss(): (result?: unknown) => void
  }
  export const Script: {
    exit(result?: unknown): void
    onHomeTabEvent(listener: (event: string) => void): () => void
  }
}

declare namespace JSX {
  type Element = import("scripting").VirtualNode
  interface ElementChildrenAttribute {
    children: {}
  }
  // Wie in den offiziellen Beispielen: Auch eigene Komponenten nehmen z. B. tag und tabItem an.
  interface IntrinsicAttributes extends Pick<import("scripting").CommonViewProps, "key" | "tag" | "tabItem"> {}
}

declare function createElement(...values: unknown[]): JSX.Element
declare const Fragment: (props: { children?: unknown }) => JSX.Element
