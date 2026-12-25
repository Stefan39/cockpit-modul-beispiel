/**
 * Installation auf einer echten Datenbank: Migration, Rechte der Rolle `notizen_code` und die View für die Leserolle.
 *
 * Läuft nur mit `TEST_DATABASE_URL` (Name auf `_test`).
 */
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDatenbankUrl } from '@stefan39/cockpit/testen/testdatenbank';
import { instanzAnlegen, type Instanz } from './instanz.js';
import { fremdesPaket } from './paket.js';

describe.skipIf(!testDatenbankUrl)('Installation (echte Datenbank)', () => {
  let instanz: Instanz;
  let code: pg.Pool;

  beforeAll(async () => {
    instanz = await instanzAnlegen(testDatenbankUrl ?? '');
    expect(await instanz.installieren(fremdesPaket())).toEqual({ ok: true });
    code = await instanz.codeZugang();
  });

  afterAll(async () => {
    await instanz?.abbauen();
  });

  it('lädt den Code mit dem Lader des Kerns, ohne abgewiesene Module', () => {
    expect(instanz.geladen().gescheitert).toEqual([]);
    expect(instanz.geladen().geladen.map((modul) => modul.manifest.kennung)).toEqual(['notizen']);
  });

  it('lässt sich noch einmal installieren: die Rechte sind wiederholbar', async () => {
    expect(await instanz.installieren(fremdesPaket())).toEqual({ ok: true });
  });

  it('darf als notizen_code lesen, anlegen und die Löschmarke setzen', async () => {
    const { rows } = await code.query<{ id: string }>(`INSERT INTO notizen.notiz (titel, text, erstellt_von) VALUES ('T', 'x', 'Erika Beispiel') RETURNING id::text AS id`);
    expect((await code.query('SELECT titel FROM notizen.notiz')).rows).toHaveLength(1);
    const abgelegt = await code.query(`UPDATE notizen.notiz SET geloescht_am = now(), geloescht_von = 'Erika Beispiel' WHERE id = $1`, [rows[0]?.id]);
    expect(abgelegt.rowCount).toBe(1);
  });

  it.each([
    'DELETE FROM notizen.notiz',
    'TRUNCATE notizen.notiz',
    `UPDATE notizen.notiz SET titel = 'anders'`,
    `INSERT INTO notizen.notiz (titel, text, erstellt_von, erstellt_am) VALUES ('T', 'x', 'y', now())`,
    'SELECT * FROM notizen._migration',
    'CREATE TABLE notizen.neu (a int)',
    'SELECT * FROM cockpit.modul',
    'SELECT * FROM cockpit."user"',
  ])('darf als notizen_code nicht: %s', async (sql) => {
    await expect(code.query(sql)).rejects.toMatchObject({ code: '42501' });
  });

  it('löscht auch als Superuser nicht', async () => {
    await expect(instanz.pool.query('DELETE FROM notizen.notiz')).rejects.toThrow('nie_loeschen');
  });

  it('gibt der Leserolle die View ohne abgelegte Notizen, aber nicht die Tabelle', async () => {
    await code.query(`INSERT INTO notizen.notiz (titel, text, erstellt_von) VALUES ('Sichtbar', 'Inhalt', 'Erika Beispiel')`);
    const { rows } = await instanz.leser.query('SELECT titel, status, angelegt_von, text FROM notizen.v_modul_notizen');
    expect(rows).toEqual([{ titel: 'Sichtbar', status: 'gruen', angelegt_von: 'Erika Beispiel', text: 'Inhalt' }]);
    await expect(instanz.leser.query('SELECT 1 FROM notizen.notiz')).rejects.toMatchObject({ code: '42501' });
  });
});
