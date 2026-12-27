# Änderungen

Die Nummern folgen dem Muster **Groß.Neu.Fehler**:

- **Groß** (2.0.0): etwas Grundlegendes ist anders
- **Neu** (1.3.0): neue Funktionen
- **Fehler** (1.2.1): nur Korrekturen

Das **Datenformat** zählt getrennt. Jede Version liest alle älteren Formate und stellt sie beim ersten Öffnen selbst um.

## 1.4.0 (27.12.2026), Datenformat 3

- Neu: Jedes Buch hat eine Sprache (Deutsch, Englisch, Andere). Bei vorhandenen Büchern wird sie aus der ISBN übernommen, wo das möglich ist.
- Regal und Listen lassen sich nach Sprache filtern, zusammen mit Suche, Status und Tags.
- Wer nach einem Namen sucht, sieht gleich, wie viele Bücher auf Deutsch und wie viele auf Englisch sind.
- Beim Hinzufügen kommt ein Hinweis, wenn du von jemandem zuletzt in einer anderen Sprache gelesen hast.
- Die Suche nach Titel oder Autor:in kann sich auf Deutsch oder Englisch beschränken.

[Stand dieser Version](https://github.com/r59m9c4tcw-gif/Buecherregal/tree/4aefb676b0d3612daa8f3301d4a858f94cddf9f7)

## 1.3.0 (27.12.2026), Datenformat 2

- Neu: Bücher nach Titel oder Autor:in suchen. Du siehst die Ausgaben mit Cover, Jahr und Verlag, tippst auf deine, und die übrigen Angaben werden über die ISBN geladen.
- Nach dem Speichern geht es zu den Treffern zurück, praktisch für mehrere Bücher derselben Autorin.

[Stand dieser Version](https://github.com/r59m9c4tcw-gif/Buecherregal/tree/2396c079147b033eee20c34225bb6ef4273a6799)

## 1.2.0 (27.12.2026), Datenformat 2

- Künftige Updates können deine Daten sicher umstellen. Vorher wird immer eine Kopie abgelegt.
- Neu unter „Sicherung“: „Frühere Stände“ mit den letzten 14 Tagen, an denen sich etwas geändert hat, samt Cover.
- Die Datei auf dem iPhone und die Sicherungen haben jetzt dasselbe Format. Alte Sicherungen bleiben lesbar.
- Die Version steht jetzt unten auf der Seite „Sicherung“.

[Stand dieser Version](https://github.com/r59m9c4tcw-gif/Buecherregal/tree/ff2132d8cec3770fc28a7e55514eeb4460a077c0)

## 1.1.0 (27.12.2026), Datenformat 1

- Läuft ohne Scripting Pro: Daten in einer Datei statt in SQLite, ISBN per Foto statt Live-Scanner.
- Der Home-Tab entfällt.

[Stand dieser Version](https://github.com/r59m9c4tcw-gif/Buecherregal/tree/b99868acd78544cbfe59a2e4d5a7f81e94be8e28)

## 1.0.1 (27.12.2026)

- Klappentexte der Deutschen Nationalbibliothek
- Verlässlichere Buchsuche

[Stand dieser Version](https://github.com/r59m9c4tcw-gif/Buecherregal/tree/acde7aaad801258d8faca15d1fd37f537b21234c)

## 1.0.0 (27.12.2026)

- Erste Version

[Stand dieser Version](https://github.com/r59m9c4tcw-gif/Buecherregal/tree/1e5ad6f7b0291cf90c69f984ff4129cc224c7227)
