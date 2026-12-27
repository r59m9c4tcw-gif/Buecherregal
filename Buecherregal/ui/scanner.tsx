import { CaptureVideoPreviewView, Text, VStack, modifiers, useMemo, useRef, useState } from "scripting"
import { normalizeIsbn } from "../lib/isbn"
import { C } from "./theme"

/** Kamerabild, das auf den Barcode auf der Buchrückseite wartet. */
export function Scanner({ onFound }: { onFound: (isbn: string) => void }) {
  const [hint, setHint] = useState("Halte die Kamera auf den Barcode auf der Rückseite.")
  const [failed, setFailed] = useState(false)
  const done = useRef(false)

  const capture = useMemo(() => {
    const camera = AVCaptureDevice.default("video")
    if (!camera) return null
    const session = new AVCaptureSession()
    const input = new AVCaptureDeviceInput(camera)
    const output = new AVCaptureMetadataOutput()
    session.configure(() => {
      if (session.canAddInput(input)) session.addInput(input)
      if (session.canAddOutput(output)) session.addOutput(output)
    })
    // Geht erst, nachdem der Ausgang zur Sitzung gehört.
    output.metadataObjectTypes = ["ean13"]
    output.setMetadataObjectsListener(objects => {
      if (done.current) return
      for (const { stringValue } of objects) {
        if (!stringValue) continue
        const isbn = normalizeIsbn(stringValue)
        if (isbn) {
          done.current = true
          HapticFeedback.mediumImpact()
          onFound(isbn)
          return
        }
        setHint("Das ist kein Buch-Barcode. Er beginnt mit 978 oder 979.")
      }
    })
    return { camera, session }
  }, [])

  const start = async () => {
    if (!capture) {
      setFailed(true)
      return
    }
    try {
      await capture.session.startRunning()
    } catch (error) {
      console.log(`Kamera: ${error}`)
      setFailed(true)
    }
  }

  const stop = async () => {
    done.current = true
    if (!capture) return
    await capture.session.stopRunning()
    capture.session.dispose()
  }

  return <VStack spacing={18} onAppear={start} onDisappear={stop}>
    {capture && !failed
      ? <CaptureVideoPreviewView
        session={capture.session}
        videoDevice={capture.camera}
        videoGravity="resizeAspectFill"
        modifiers={modifiers()
          .frame({ height: 340 })
          .frame({ maxWidth: "infinity" })
          .clipShape({ type: "rect", cornerRadius: 24 })}
      />
      : null}
    <Text multilineTextAlignment="center" foregroundStyle={C.quiet}>
      {failed
        ? "Die Kamera ist nicht verfügbar. Erlaube Scripting in den iOS-Einstellungen den Kamerazugriff oder tippe die ISBN ein."
        : hint}
    </Text>
  </VStack>
}
