# Bücherregal

Eine kleine, warme App für deine gelesenen Bücher. Sie läuft auf dem iPhone in der App „Scripting“, speichert alles auf dem Gerät und funktioniert auch offline.

## Auf dem iPhone installieren

1. Öffne Scripting und importiere ein Skript über diese Adresse:

   ```text
   https://github.com/r59m9c4tcw-gif/Buecherregal/tree/main/Buecherregal
   ```

2. Starte „Bücherregal“. Beim ersten Scannen fragt iOS nach der Kamera.
3. Wenn du magst: Schalte in Scripting unter Settings „Show Home Tab“ ein und wähle im neuen Tab das Bücherregal aus. Dann ist es immer nur einen Fingertipp entfernt.

## Was es kann

- **Scannen:** Der Barcode auf der Rückseite reicht. Titel, Autor:in, Verlag, Seitenzahl und Cover werden geladen. Du kannst die ISBN auch eintippen oder alles von Hand eintragen.
- **Cover:** online laden, fotografieren oder aus deinen Fotos wählen. Bücher ohne Cover bekommen einen Leineneinband.
- **Lesen festhalten:** Status, Beginn, Ende (genauer Tag oder nur das Jahr), halbe Sterne und Notizen.
- **Tags als Listen:** Ein Buch kann in beliebig vielen Listen stehen. Im Regal lassen sich mehrere Tags zugleich filtern.
- **Rückblick:** Bücher pro Jahr und Monat, Seiten, Durchschnitt und Lieblinge.
- **Sicherung:** auf Knopfdruck oder täglich in iCloud Drive, dazu Wiederherstellen und Speichern als Datei.

## Wo deine Daten liegen

Datenbank und Cover liegen im privaten Ordner von Scripting auf dem iPhone, getrennt vom Skript. Ein Update des Skripts lässt sie also in Ruhe. Löschst du die App Scripting, sind sie weg. **Schalte deshalb die Sicherung in iCloud ein.**

Eine Sicherung ist eine ZIP-Datei mit `buecher.json` und dem Ordner `Cover`.

Ins Internet geht nur die ISBN, und zwar an die Deutsche Nationalbibliothek, Open Library und Google Books.

## Für Änderungen am Code

`Buecherregal/` ist das Skript für das iPhone. `dev/` enthält Prüfungen und eine Vorschau für den Computer (Node 22 oder neuer).

```bash
cd dev && npm install
```

```bash
npm run typen && npm test
```

```bash
npm run vorschau
```

Die Vorschau liegt danach in `dev/preview/out/index.html`. Sie bildet iOS nur grob nach.
Damit ein iPhone das Update bekommt, muss die `version` in `Buecherregal/script.json` steigen.
