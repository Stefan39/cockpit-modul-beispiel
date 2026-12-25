# Cockpit-Modul „Notizen“

Ein kleines [Cockpit](https://github.com/Stefan39/cockpit)-Modul mit eigenem Servercode, als Vorlage für alle, die so eines
schreiben wollen. Es kann wenig: Notizen lesen, anlegen und ablegen. Dafür zeigt es jedes Teil, das ein Modul mit Code
braucht, je einmal.

> **Vertrauen Sie dem Herausgeber, bevor Sie installieren.** Modulcode läuft **ohne Sandbox** im Prozess des Cockpits. Er
> könnte dessen Umgebung, den Datenbankzugang des Kerns und die Zugänge anderer Module lesen. Die eigene Datenbankrolle
> schützt vor Versehen, nicht vor böswilligem Code. Eine gültige Signatur oder ein Eintrag in `COCKPIT_FREMDER_CODE`
> heißt: volles Vertrauen. Lesen Sie vorher den Code; `code/index.mjs` ist deshalb nicht minimiert.

Braucht Cockpit ab 2.11.0. Der Vertrag steht im Kern: [Modulcode](https://github.com/Stefan39/cockpit/blob/main/docs/modul-code.md),
[Modul-Manifest](https://github.com/Stefan39/cockpit/blob/main/docs/modul-manifest.md),
[Modul-Vertrag](https://github.com/Stefan39/cockpit/blob/main/docs/modul-vertrag.md).

Handbuch: [Benutzer](docs/handbuch/benutzer/notizen.md), [Admin](docs/handbuch/admin/notizen.md),
[Betreuer](docs/handbuch/betreuer/notizen.md).

## Rundgang

Lesen Sie in dieser Reihenfolge.

| Datei | Was sie zeigt |
| --- | --- |
| `cockpit-modul.yaml` | Manifest: Menüeintrag, Recht `pflegen`, Einstellung `hoechstlaenge`, Ereignis `notiz-angelegt`, Liste mit Detailseite, `code` |
| `sql/notizen/0001_notiz.sql` | Migration: eigenes Schema, nie physisch löschen (Trigger), Buchung in `_migration` |
| `sql/rechte.sql` | Rechte der Rolle `notizen_code`, je Tabelle und Spalte |
| `sql/views/v_modul_notizen.sql` | Die View, aus der das Cockpit Liste und Detailseite selbst baut |
| `src/index.ts` | Die drei Routen: Seite, Anlegen, Ablegen |
| `src/pruefen.ts`, `src/speicher.ts` | Eingaben prüfen; Abfragen über `kern.db` |
| `code/ansichten/liste.eta`, `code/stil.css` | Vorlage und das kleine Stylesheet, ohne Skript |
| `code/index.mjs` | Das Bündel aus `src/`, erzeugt und committet |
| `test/` | Prüfung wie beim Installer, Rechte in der Datenbank, Seiten durch die Laufzeit des Kerns |

### Was Sie dabei sehen

- **Zwei Sorten Seiten.** Liste und Detailseite (`/module/notizen`) baut der Kern aus der View; dafür schreiben Sie nur SQL
  und Manifest. Alles, was der Kern nicht kann, liegt unter `/module/notizen/seiten` und ist Ihr Code. Der Menüeintrag führt
  dorthin, jede Notiz verlinkt auf ihre Detailseite. Zurück geht es über das Menü, denn die Seiten des Kerns können nicht auf
  Seiten eines Moduls verlinken.
- **Der Kern prüft vor Ihrem Code** Sitzung, Freigabe, das Recht der Route und bei `POST` Herkunft und signierte Bestätigung
  (`it.formular()`).
- **Ihr Handler weiß nicht, welche Rechte das Konto hat.** Die Seite zeigt das Formular deshalb allen, die das Modul sehen;
  ohne das Recht endet das Absenden in „Diese Seite gibt es nicht.“.
- **Erst speichern, dann melden.** Scheitert `ereignis()`, bleibt die Notiz. Den gescheiterten Schreibversuch hält schon das
  Log des Cockpits fest; das Protokoll vermerkt, welche Notiz es traf. Selbst ins Log schreiben kann ein Modul nicht.
- **Kein Freitext ohne Not.** Ereignisse sind wie das Protokoll dauerhaft: Sie werden nie geändert oder gelöscht. Deshalb
  steht im Protokoll kein Inhalt, und das Ereignis trägt nur die Nummer der Notiz, nicht den Titel.
- **Doppelt gesendet heißt doppelt angelegt.** Die Bestätigung des Kerns gilt zehn Minuten und ist kein Einmal-Token. Ein
  Modul, das etwas nur einmal tun darf, muss das selbst sicherstellen, etwa über einen eindeutigen Schlüssel.
- **Grenzen einer Einstellung** setzt der Code durch, `typ: zahl` kennt keine.

## Entwickeln

Node 24 bis 26 und ein PostgreSQL 16 für Tests. `npm ci` holt den Kern als Git-Abhängigkeit und baut ihn. Die Lock-Datei
nennt ihn über SSH; ohne SSH-Schlüssel für GitHub geht es so über HTTPS, ohne Ihre Git-Einstellungen zu ändern:

```bash
GIT_CONFIG_COUNT=2 \
GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf GIT_CONFIG_VALUE_0=ssh://git@github.com/ \
GIT_CONFIG_KEY_1=url.https://github.com/.insteadOf GIT_CONFIG_VALUE_1=git@github.com: \
npm ci
```

Die Typen und `modul()` kommen aus `@stefan39/cockpit/modul-api`. Zur Laufzeit findet ein Modul den Kern nicht: Alles außer
`node:`-Modulen muss im Bündel liegen. Importieren Sie vom Kern in `src/` nur `modul-api`.

Ein laufendes Cockpit lädt Code nur aus Paketen, die der Installer von einem Tag auf GitHub geholt hat. Zum Entwickeln
dienen deshalb die Tests.

## Bauen

```bash
npm run bauen            # src/ → code/index.mjs (esbuild, ohne Minimieren)
npm run bauen:pruefen    # scheitert, wenn die committete Datei nicht zum Quelltext passt
```

Die committete Datei ist die, die läuft. Nach jeder Änderung an `src/` und nach Updates von esbuild oder Kern neu bauen.

## Testen

```bash
npm run typecheck
npm run lint
TEST_DATABASE_URL=postgres://postgres:dev@localhost:5432/notizen_modul_test npm test
npm run bauen:pruefen
git add -A && npm run secretscan
```

Der Name der Datenbank muss auf `_test` enden. Nehmen Sie einen PostgreSQL nur für Tests: Die Rollen `notizen_modul` und
`notizen_code` gelten für den ganzen Server. Ohne die Variable werden die Datenbank-Tests übersprungen.

Die Tests installieren das Modul mit dem echten Installer des Kerns, laden es mit seinem Lader und rufen die Seiten in
seiner Anwendung auf. Damit das ohne den privaten Schlüssel geht, geben sie das Paket als fremde Quelle aus
(`test/paket.ts`).

## Unterschreiben

**Nur für Repos von `Stefan39`.** Alle anderen unterschreiben nicht, siehe [Eigenes Modul daraus machen](#eigenes-modul-daraus-machen).

Module mit Code aus diesen Repos installiert das Cockpit nur mit gültiger Signatur (`cockpit-modul.sig`). Das macht der
Herausgeber auf seinem Rechner, in einem Checkout des Cockpits, mit absoluten Pfaden:

```bash
npm run cli -- modul-signieren /pfad/cockpit-modul-beispiel --schluessel /pfad/herausgeber.pem
```

Unterschrieben wird der Stand von `HEAD`, ohne uncommittete Änderungen. Die Signatur gilt für den Inhalt aller Dateien außer
ihr selbst: Nach jeder weiteren Änderung ist sie veraltet. Eine veraltete Signatur auf `main` schadet nicht und wird beim
nächsten Release ersetzt. `npm test` prüft sie deshalb nicht, das tut allein `npm run signatur:pruefen`. Der private
Schlüssel gehört in kein Repo.

## Release

1. Im Release-PR `version` in `cockpit-modul.yaml` und `package.json` anheben, `npm run bauen`, alle Prüfungen.
2. **Nur für Repos von `Stefan39`:** nach der letzten inhaltlichen Änderung auf dem Branch des PRs unterschreiben und
   `cockpit-modul.sig` als letzten Commit dazunehmen.
3. **Nur für Repos von `Stefan39`:** Den PR mit einem Merge-Commit mergen, ohne weitere Änderungen. `main` darf dem Branch
   dabei nicht voraus sein, sonst kommt anderer Inhalt dazu: dann erst `main` in den Branch holen und neu unterschreiben.
   Weil der Inhalt derselbe ist, gilt die Signatur auch für den Merge-Commit. Prüfen Sie das auf dem aktualisierten `main`
   mit `npm run signatur:pruefen`.
4. Den Tag `v<version>` auf genau den Commit setzen, den Sie geprüft haben, und veröffentlichen. Dazwischen darf nichts
   weiter gemergt werden.

Migrationen müssen zur vorigen Version passen: Während der Installation arbeitet der alte Code schon mit den neuen Tabellen.

## Eigenes Modul daraus machen

Ein Repo, das nicht `Stefan39` gehört, ist für eine Instanz eine **fremde Quelle**:

1. **`cockpit-modul.sig` löschen und nicht unterschreiben.** Der Kern lehnt jede Signatur ab, die nicht vom Herausgeber des
   Cockpits stammt, auch Ihre eigene.
2. Als öffentliches Repo auf github.com veröffentlichen und den Tag `v<version>` setzen.
3. Der Server muss das Repo erlauben: `COCKPIT_FREMDER_CODE=besitzer/repo` bei `cockpit` **und** `cockpit-installer`.
4. Installieren kann es nur ein Betriebs-Admin (auf der Betreiber-Instanz auch der Betreuer). Die Zustimmung zur fremden
   Quelle und ihrem Code gilt für eine Version: Bei jedem Update wird neu entschieden.

Umbenennen (`notizen` und „Notizen“ durch Ihre Namen ersetzen):

| Wo | Was |
| --- | --- |
| `cockpit-modul.yaml` | `kennung`, `name`, `herausgeber`, `quelle`, `gruppe`, `menue` (`kennung`, `text`, `pfad`), Rechte- und Ereignisnamen; unter `ansicht`: `kennung`, `menuename`, `view`, `fach.schema` |
| `sql/notizen/`, `sql/views/v_modul_notizen.sql` | Ordner- und Dateiname (Dateiname = View-Name) |
| alles SQL und `src/speicher.ts` | der Name des Schemas |
| `sql/rechte.sql` | die Rolle `notizen_code` (`<schema>_code`) |
| `code/ansichten/liste.eta` | der feste Link `/module/notizen/<%= notiz.id %>` |
| `test/paket.ts` | `QUELLE`, `FREMD` und das Ersetzen in `fremdesPaket()` |
| `test/` | alle Namen, Rollen, Pfade und erwarteten Texte |
| `package.json` | `name`, `description`, `repository`, `homepage`, `bugs` |

Danach `npm run bauen`.

## Lizenz

Apache-2.0, siehe [LICENSE](LICENSE).
