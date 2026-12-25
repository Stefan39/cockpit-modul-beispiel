# Notizen: für die Betreuung

**Modulcode läuft ohne Sandbox im Prozess des Cockpits.** Installieren Sie nur, wenn Sie dem Herausgeber ganz vertrauen.

## Voraussetzungen

- Cockpit ab 2.11.0, mit Installer und dem Volume für Module mit Code (Kern-Handbuch „Ersteinrichtung“).
- Quelle `https://github.com/Stefan39/cockpit-modul-beispiel`, Version wie der Tag ohne `v`. Das Paket muss signiert sein.
- Für eine Kopie in einem anderen Repo: `COCKPIT_FREMDER_CODE=besitzer/repo` bei `cockpit` und `cockpit-installer`.

## Installieren

Unter **Verwaltung → Module** **Modul hinzufügen** wählen, Adresse des Repos und Version eingeben, **Paket prüfen**. Nach der
Prüfung eine Sicherung der Datenbank anlegen, dann **Installation beantragen**. Das Cockpit startet dabei neu.

- **Wer:** Das Paket von `Stefan39` installieren Betriebs-Admin und Betreuer. Eine Kopie aus einem anderen Repo ist eine
  fremde Quelle: Sie installiert nur ein Betriebs-Admin (auf der Betreiber-Instanz auch der Betreuer), mit dem Häkchen, dass
  er der Quelle und ihrem Code vertraut, bei jeder Version neu.
- **Freigabemodus „Rückfrage“** (auch „Automatisch installieren“ zählt so): Der Antrag wird erst installiert, wenn ihn ein
  Agent freigegeben hat, der Modul-Installationen abholt. Ohne einen solchen Agenten wartet er; dann den Modus unter
  Verwaltung → Updates auf „Direkt installieren“ stellen und das Paket neu prüfen.

Agenten, Datenbankzugänge von Hand oder Netzfreigaben braucht das Modul nicht.

## Wenn es nicht geht

Verwaltung → Module nennt je Modul „Code läuft“, „Code nicht geladen: …“ oder „Code abgeschaltet“. Ohne geladenen Code fehlt
der Menüeintrag; die Notizen bleiben gespeichert.
