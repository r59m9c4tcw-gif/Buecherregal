# Bücherregal

Skript für die iPhone-App „Scripting“ (TSX → SwiftUI). Oberfläche und Texte auf Deutsch. `Buecherregal/` landet auf dem iPhone, `dev/` nicht. Direkt auf `main` arbeiten.

## Daten schützen

Auf dem iPhone liegen echte Daten. Vor jeder Änderung daran, was gespeichert wird (auch bei nur einem neuen Feld):

1. `SCHEMA_VERSION` in `lib/schema.ts` erhöhen, einen Schritt in `MIGRATIONS` ergänzen, `cleanBook()` anpassen
2. `dev/test/daten/v<n>-daten.json` und `v<n>-sicherung.json` für das neue Format anlegen
3. Alte Schritte und alte Beispieldateien nie ändern oder löschen

## Nur ohne Scripting Pro

Keine Pro-Funktionen verwenden (z. B. SQLite, AVCaptureSession, Home Screen UI). In der Scripting-Doku sind sie in `doc.json` mit `"pro": true` markiert. `dev/types/scripting.d.ts` enthält nur geprüfte, freie Funktionen.

## Version veröffentlichen

1. Nummer in `Buecherregal/script.json` und `lib/version.ts` erhöhen (Groß.Neu.Fehler)
2. Eintrag in `CHANGELOG.md`
3. In `dev/`: `npm run typen && npm test`, bei Änderungen an der Oberfläche auch `npm run vorschau`
4. Commit-Titel beginnt mit der Version, z. B. `1.3.0: …`. Den Link zum Stand der neuen Version ergänzt ein zweiter Commit im CHANGELOG (Tags lassen sich aus Cloud-Sitzungen nicht pushen)
