# Bücherregal

Eine kleine, warme App für deine gelesenen Bücher. Sie läuft auf dem iPhone in der App „Scripting“, speichert alles auf dem Gerät und funktioniert auch offline. Scripting Pro ist nicht nötig.

## Auf dem iPhone installieren

1. Öffne Scripting und importiere ein Skript über diese Adresse:

   ```text
   https://github.com/r59m9c4tcw-gif/Buecherregal/tree/main/Buecherregal
   ```

2. Starte „Bücherregal“. Beim ersten Scannen fragt iOS nach der Kamera.

## Was es kann

- **Suchen:** Gib Titel oder Autor:in ein und wähl deine Ausgabe. Die übrigen Angaben werden über ihre ISBN geladen.
- **Scannen:** Fotografiere die ISBN auf der Rückseite, der Text wird direkt auf dem iPhone erkannt. Titel, Autor:in, Verlag, Seitenzahl, Klappentext und Cover werden geladen. Du kannst die ISBN auch eintippen oder alles von Hand eintragen.
- **Cover:** online laden, fotografieren oder aus deinen Fotos wählen. Bücher ohne Cover bekommen einen Leineneinband.
- **Lesen festhalten:** Status, Beginn, Ende (genauer Tag oder nur das Jahr), halbe Sterne und Notizen.
- **Tags als Listen:** Ein Buch kann in beliebig vielen Listen stehen. Im Regal lassen sich mehrere Tags zugleich filtern.
- **Sprachen:** Jedes Buch weiß, ob du es auf Deutsch oder Englisch gelesen hast. Danach kannst du filtern, und beim Hinzufügen bekommst du einen Hinweis, wenn du von jemandem sonst in der anderen Sprache liest.
- **Rückblick:** Bücher pro Jahr und Monat, Seiten, Durchschnitt und Lieblinge.
- **Sicherung:** auf Knopfdruck oder täglich in iCloud Drive, dazu Wiederherstellen und Speichern als Datei.

## Wo deine Daten liegen

Eine JSON-Datei mit allen Büchern und die Cover liegen im privaten Ordner von Scripting auf dem iPhone, getrennt vom Skript. Ein Update des Skripts lässt sie also in Ruhe. Löschst du die App Scripting, sind sie weg. **Schalte deshalb die Sicherung in iCloud ein.**

So sind sie geschützt:

- **Beim Speichern:** Jede Änderung schreibt eine neue Datei. Der vorherige Stand bleibt liegen, bis die neue fertig ist.
- **Bei Versehen:** Unter „Sicherung“ stehen frühere Stände der letzten 14 Tage mit Änderungen, samt Cover.
- **Bei Updates:** Vor jeder Umstellung des Datenformats wird eine Kopie abgelegt. Neue Versionen lesen alle älteren Formate.
- **Bei Verlust des iPhones:** Dafür ist die Sicherung in iCloud da. Sie ist eine ZIP-Datei mit `buecher.json` und dem Ordner `Cover`.

Ins Internet gehen nur die ISBN und deine Eingaben in der Buchsuche, und zwar an die Deutsche Nationalbibliothek, Open Library und Google Books.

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
`dev/types/scripting.d.ts` enthält nur Funktionen, die ohne Scripting Pro gehen. Steht dort etwas nicht, erst in der Doku nachsehen, ob es Pro ist.

## Versionen

Was sich geändert hat, steht im [CHANGELOG](CHANGELOG.md). Die Version auf deinem iPhone siehst du unten auf der Seite „Sicherung“. `main` ist immer die aktuelle Version. Zu jeder älteren Version führt im CHANGELOG ein Link.

Bitte nicht auf eine ältere Version zurückgehen, wenn sich das Datenformat geändert hat: Die alte Version öffnet die neueren Daten nicht. Sie meldet das und verändert nichts.
