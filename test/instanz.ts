/**
 * Eine Cockpit-Instanz für die Datenbank-Tests: die Rollen des Installers, Installieren über den echten Installer des Kerns,
 * ein Modulverzeichnis und an Stelle des laufenden Cockpits ein kleiner Wächter, der bei jedem neuen Stand mit dem echten
 * Lader des Kerns lädt und meldet. Kein Testfall.
 *
 * **Rollen gelten für den ganzen Server.** `notizen_modul` und `notizen_code` heißen fest wie auf einer Instanz: die
 * Testdateien laufen deshalb nacheinander (`vitest.config.ts`), und nur auf einem eigenen PostgreSQL.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as warten } from 'node:timers/promises';
import pg from 'pg';
import { cliAusfuehren } from '@stefan39/cockpit/cli/befehle';
import { modulInstallieren, type InstallationErgebnis } from '@stefan39/cockpit/installer/einspielen';
import type { Paket } from '@stefan39/cockpit/installer/paket';
import { verbindenAlsErstellen } from '@stefan39/cockpit/installer/rollen';
import { codeModuleLaden, type CodeErgebnis } from '@stefan39/cockpit/module/code/laden';
import { lauschenMelden, moduleMelden } from '@stefan39/cockpit/module/code/meldung-speicher';
import { standLesen, standSchreiben, zugaengeLesen } from '@stefan39/cockpit/module/code/verzeichnis';
import { FREMD } from './paket.js';

export const KENNUNG = 'notizen';
const MODUL_ROLLEN = ['notizen_modul', 'notizen_code'];
const KERN_VERSION = (JSON.parse(readFileSync('node_modules/@stefan39/cockpit/package.json', 'utf8')) as { version: string }).version;

export type GeladenesModul = CodeErgebnis['geladen'][number];

export interface Instanz {
  /** Superuser, zugleich der Pool des Kerns. */
  readonly pool: pg.Pool;
  /** Die Leserolle, mit der das Cockpit die Views installierter Module liest. */
  readonly leser: pg.Pool;
  /** Bestätigter Antrag und Installer, wie bei „Installation beantragen“. */
  installieren(paket: Paket): Promise<InstallationErgebnis>;
  /** Was der Wächter zuletzt geladen hat. */
  geladen(): CodeErgebnis;
  /** Ein Pool mit der Rolle `notizen_code` und dem Passwort aus `zugaenge.json`. */
  codeZugang(): Promise<pg.Pool>;
  abbauen(): Promise<void>;
}

/** Eine Verbindungsadresse mit anderer Rolle. */
function adresseAls(url: string, rolle: string, passwort: string): string {
  const adresse = new URL(url);
  adresse.username = rolle;
  adresse.password = passwort;
  return adresse.toString();
}

async function rollenEntfernen(pool: pg.Pool, rollen: readonly string[]): Promise<void> {
  const da = (await pool.query<{ rolname: string }>('SELECT rolname FROM pg_roles WHERE rolname = ANY($1)', [rollen])).rows
    .map((zeile) => pg.escapeIdentifier(zeile.rolname))
    .join(', ');
  if (da !== '') {
    await pool.query(`DROP OWNED BY ${da} CASCADE; DROP ROLE ${da};`);
  }
}

/** Bricht ab, wenn eine der fest benannten Modulrollen noch zu einer anderen Datenbank gehört, etwa einer echten Instanz. */
async function fremdeAusschliessen(pool: pg.Pool): Promise<void> {
  const fremd = await pool.query(
    `SELECT 1 FROM pg_shdepend d JOIN pg_roles r ON r.oid = d.refobjid AND d.refclassid = 'pg_authid'::regclass
      WHERE r.rolname = ANY($1) AND d.dbid <> (SELECT oid FROM pg_database WHERE datname = current_database())`,
    [MODUL_ROLLEN],
  );
  if (fremd.rows.length > 0) {
    throw new Error(`Die Rollen ${MODUL_ROLLEN.join(', ')} gehören noch zu anderen Datenbanken: ein eigenes PostgreSQL verwenden.`);
  }
}

async function zuruecksetzen(pool: pg.Pool): Promise<void> {
  await pool.query('DELETE FROM cockpit.eingriff');
  await pool.query('DELETE FROM cockpit.modul_pruefung');
  await pool.query('DELETE FROM cockpit.modul WHERE kennung = $1', [KENNUNG]);
  await pool.query('DROP SCHEMA IF EXISTS notizen CASCADE');
  await pool.query('DROP VIEW IF EXISTS cockpit.v_modul_notizen');
  await fremdeAusschliessen(pool);
  await rollenEntfernen(pool, MODUL_ROLLEN);
}

/** `installer-sql` des Kerns ausgeben und als Superuser ausführen, mit den psql-Variablen eingesetzt. */
async function einrichten(pool: pg.Pool, installerUrl: string, leserUrl: string): Promise<void> {
  const ausgabe: string[] = [];
  const fehler: string[] = [];
  const code = await cliAusfuehren(['installer-sql'], {
    pool,
    basisUrl: 'https://cockpit.test',
    ausgabe: (text) => ausgabe.push(text),
    fehlerausgabe: (text) => fehler.push(text),
    eingabeLesen: () => Promise.resolve(''),
    installerUrl,
    leserUrl,
  });
  if (code !== 0) {
    throw new Error(fehler.join('\n'));
  }
  const werte: Readonly<Record<string, string>> = { installer_passwort: new URL(installerUrl).password, leser_passwort: new URL(leserUrl).password };
  await pool.query(ausgabe.join('\n').replace(/:'([a-z_]+)'/g, (_ganz, name: string) => pg.escapeLiteral(werte[name] ?? '')));
}

/** Der Antrag zum Paket: geprüft, bestätigt und in Arbeit, wie ihn der Dienst des Installers übergibt. */
async function antragAnlegen(pool: pg.Pool, paket: Paket): Promise<number> {
  const pruefung = await pool.query<{ id: number }>(
    `INSERT INTO cockpit.modul_pruefung (quelle, version, angefragt_von) VALUES ($1, $2, 'konto-1') RETURNING id::int AS id`,
    [`github.com/${paket.quelle.besitzer}/${paket.quelle.repo}`, paket.version],
  );
  const pruefungId = pruefung.rows[0]?.id;
  await pool.query(
    `UPDATE cockpit.modul_pruefung SET status = 'geprueft', "commit" = $2, inhalt_summe = $3, manifest = $4::jsonb, schritte = '{}', fremd = $5 WHERE id = $1`,
    [pruefungId, paket.commit, paket.inhaltSumme, JSON.stringify({ kennung: KENNUNG }), paket.quelle.fremd],
  );
  const antrag = await pool.query<{ id: number }>(
    `INSERT INTO cockpit.eingriff (art, modul_kennung, pruefung_id, beantragt_von) VALUES ('modul-installieren', $1, $2, 'konto-1') RETURNING id::int AS id`,
    [KENNUNG, pruefungId],
  );
  const id = antrag.rows[0]?.id ?? 0;
  await pool.query(`UPDATE cockpit.eingriff SET status = 'freigegeben' WHERE id = $1`, [id]);
  await pool.query(`UPDATE cockpit.eingriff SET status = 'laeuft' WHERE id = $1`, [id]);
  return id;
}

export async function instanzAnlegen(url: string): Promise<Instanz> {
  const lauf = `nz_${randomBytes(5).toString('hex')}`;
  const namen = { installer: `${lauf}_installer`, leser: `${lauf}_leser` };
  const installerUrl = adresseAls(url, namen.installer, randomBytes(12).toString('hex'));
  const leserUrl = adresseAls(url, namen.leser, randomBytes(12).toString('hex'));
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  const installer = new pg.Pool({ connectionString: installerUrl, max: 3 });
  const leser = new pg.Pool({ connectionString: leserUrl, max: 2 });
  const verzeichnis = mkdtempSync(path.join(tmpdir(), 'notizen-module-'));
  const offen: pg.Pool[] = [];
  let ergebnis: CodeErgebnis = { geladen: [], gescheitert: [] };
  let gemeldet = '';

  /** Was das Cockpit nach einem Neustart tut: den neuen Stand laden und melden. */
  async function laden(): Promise<void> {
    const stand = await standLesen(verzeichnis);
    if (stand.nummer === '' || stand.nummer === gemeldet) {
      return;
    }
    gemeldet = stand.nummer;
    ergebnis = await codeModuleLaden(verzeichnis, stand, { databaseUrl: url, fremderCode: [FREMD], kern: KERN_VERSION });
    offen.push(...ergebnis.geladen.map((modul) => modul.pool));
    const start = { id: randomUUID(), stand };
    await moduleMelden(pool, start, ergebnis);
    await lauschenMelden(pool, start);
  }

  await zuruecksetzen(pool);
  await einrichten(pool, installerUrl, leserUrl);
  // Den ersten, leeren Stand schreibt sonst der Dienst des Installers beim Abgleich.
  await standSchreiben(verzeichnis, { nummer: randomUUID(), module: [] });

  return {
    pool,
    leser,
    geladen: () => ergebnis,
    installieren: async (paket) => {
      const zugaenge = { installer, kern: pool, leserRolle: namen.leser, verbindenAls: verbindenAlsErstellen(installerUrl) };
      let fertig = false;
      const installation = modulInstallieren(zugaenge, paket, await antragAnlegen(pool, paket), undefined, [FREMD], {
        ordner: verzeichnis,
        log: { info: () => undefined, warn: () => undefined, error: () => undefined },
        zeiten: { fristMs: 10_000, beobachtenMs: 100, taktMs: 20 },
      }).finally(() => (fertig = true));
      while (!fertig) {
        await laden();
        await warten(20);
      }
      return installation;
    },
    codeZugang: async () => {
      const zugang = (await zugaengeLesen(verzeichnis)).get(KENNUNG);
      if (zugang === undefined) {
        throw new Error('zugaenge.json nennt das Modul nicht.');
      }
      const code = new pg.Pool({ connectionString: adresseAls(url, zugang.rolle, zugang.passwort), max: 2 });
      offen.push(code);
      return code;
    },
    abbauen: async () => {
      await Promise.all([...offen, installer, leser].map((eintrag) => eintrag.end()));
      await zuruecksetzen(pool);
      await rollenEntfernen(pool, [namen.installer, namen.leser]);
      await pool.end();
      rmSync(verzeichnis, { recursive: true, force: true });
    },
  };
}
