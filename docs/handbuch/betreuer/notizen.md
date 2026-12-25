# Notizen: für die Betreuung

**Modulcode läuft ohne Sandbox im Prozess des Cockpits.** Installieren Sie nur, wenn Sie dem Herausgeber ganz vertrauen.

## Voraussetzungen

- Cockpit ab 2.11.0, mit Installer und dem Volume für Module mit Code (Kern-Handbuch „Ersteinrichtung“).
- Quelle `https://github.com/Stefan39/cockpit-modul-beispiel`, Version wie der Tag ohne `v`. Das Paket muss signiert sein.
- Für eine Kopie in einem anderen Repo: `COCKPIT_FREMDER_CODE=besitzer/repo` bei `cockpit` und `cockpit-installer`.

## Installieren

Unter **Verwaltung → Module** das Modul hinzufügen und die Installation beantragen. Das Cockpit startet dabei neu.

Agenten, Datenbankzugänge von Hand oder Netzfreigaben braucht das Modul nicht.

## Wenn es nicht geht

Verwaltung → Module nennt je Modul „Code läuft“, „Code nicht geladen: …“ oder „Code abgeschaltet“. Ohne geladenen Code fehlt
der Menüeintrag; die Notizen bleiben gespeichert.
