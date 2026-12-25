# Notizen: für den Betriebs-Admin

## Wer was darf

| Wer | Lesen | Anlegen und ablegen |
| --- | --- | --- |
| Betriebs-Admin | ja | ja |
| Mitarbeiter | ja | nur mit einer eigenen Rolle, die **Notizen pflegen** enthält |
| Betreuer | nur mit Ihrer Freigabe des Fachmoduls | nur mit Freigabe „Lesen und entscheiden“ |

## Einstellung

Unter **Verwaltung → Module → Einrichten**: **Höchste Länge einer Notiz**, Standard 500 Zeichen. Werte unter 50 gelten als 50,
über 5000 als 5000. Die Einstellung gilt für neue Notizen.

## Meldungen

Jede neue Notiz löst das Ereignis **Neue Notiz** aus (Stufe „info“). Mit ihm werden Nummer und **Titel** gespeichert:
Schreiben Sie nichts Vertrauliches in den Titel. Im Protokoll stehen nur Nummer und Konto, nie der Inhalt.

## Daten

Nichts wird gelöscht. Abgelegte Notizen bleiben mit Zeit und Name in der Datenbank (Schema `notizen`). Auch der Name, unter
dem eine Notiz angelegt wurde, bleibt als Text gespeichert.
