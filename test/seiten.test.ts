/**
 * Die Seiten des Moduls durch die echte Laufzeit des Kerns: installiert, mit seinem Lader geladen, in seine Anwendung
 * eingehängt. Sitzung und Rechte des Kontos gibt der Test vor.
 *
 * Läuft nur mit `TEST_DATABASE_URL` (Name auf `_test`).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Rolle, Zugang } from '@stefan39/cockpit/auth/berechtigung';
import { einstellungenSpeichern, einstellungenStand } from '@stefan39/cockpit/module/einstellungen-speicher';
import { buildApp } from '@stefan39/cockpit/server/app';
import { testDatenbankUrl } from '@stefan39/cockpit/testen/testdatenbank';
import { instanzAnlegen, type Instanz } from './instanz.js';
import { fremdesPaket } from './paket.js';

const HOST = 'cockpit.test';
const BASIS = '/module/notizen/seiten';

interface Person {
  readonly id: string;
  readonly name: string;
  readonly rolle: Rolle;
  readonly rechte: readonly string[];
}

const ERIKA: Person = { id: 'konto-erika', name: 'Erika Beispiel', rolle: 'betriebs_admin', rechte: ['notizen.pflegen'] };
const MAX: Person = { id: 'konto-max', name: 'Max Muster', rolle: 'betriebs_admin', rechte: ['notizen.pflegen'] };
const NUR_LESEN: Person = { id: 'konto-lea', name: 'Lea Lesend', rolle: 'betrieb_mitarbeiter', rechte: [] };

describe.skipIf(!testDatenbankUrl)('Seiten (echte Laufzeit und Datenbank)', () => {
  let instanz: Instanz;
  let app: ReturnType<typeof buildApp>;
  let wer: Person = ERIKA;
  let marke: string;

  beforeAll(async () => {
    instanz = await instanzAnlegen(testDatenbankUrl ?? '');
    expect(await instanz.installieren(fremdesPaket())).toEqual({ ok: true });
    for (const person of [ERIKA, MAX, NUR_LESEN]) {
      await instanz.pool.query(
        `INSERT INTO cockpit."user" (id, name, email, "emailVerified", rolle) VALUES ($1, $2, $3, true, $4) ON CONFLICT (id) DO NOTHING`,
        [person.id, person.name, `${person.id}@example.org`, person.rolle],
      );
    }
    app = buildApp(
      { nodeEnv: 'test' },
      {
        pool: instanz.pool,
        leser: instanz.leser,
        codeModule: instanz.geladen().geladen,
        sitzungLesen: () => Promise.resolve({ sitzungVorhanden: true, zweiterFaktorAktiv: true }),
        zugangLesen: (): Promise<Zugang> =>
          Promise.resolve({ angemeldet: true, rolle: wer.rolle, zweiterFaktorAktiv: true, benutzerId: wer.id, modulRechte: new Set(wer.rechte) }),
      },
    );
    await app.ready();
  });

  beforeEach(async () => {
    wer = ERIKA;
    await instanz.pool.query('TRUNCATE notizen.notiz');
    marke = (await instanz.pool.query<{ marke: string }>('SELECT coalesce(max(id), 0)::text AS marke FROM cockpit.protokoll')).rows[0]?.marke ?? '0';
  });

  afterAll(async () => {
    await app?.close();
    await instanz?.abbauen();
  });

  const holen = (url = BASIS) => app.inject({ method: 'GET', url, headers: { host: HOST } });

  /** Die versteckten Felder des Formulars mit diesem Ziel, wie die Seite sie ausgibt. */
  async function felder(ziel = BASIS): Promise<Record<string, string>> {
    const inhalt = (await holen()).body.split(`action="${ziel}"`)[1]?.split('</form>')[0] ?? '';
    const treffer = [...inhalt.matchAll(/<input type="hidden" name="([a-z_]+)" value="([^"]*)">/g)];
    expect(treffer.length).toBe(2);
    return Object.fromEntries(treffer.map((eintrag) => [eintrag[1] ?? '', eintrag[2] ?? '']));
  }

  const senden = (url: string, werte: Record<string, string>, herkunft = `https://${HOST}`) =>
    app.inject({
      method: 'POST',
      url,
      headers: { host: HOST, origin: herkunft, 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams(werte).toString(),
    });

  const anlegen = async (titel: string, text: string) => senden(BASIS, { ...(await felder()), titel, text });

  async function notizen(): Promise<{ id: string; titel: string; text: string; erstellt_von: string; geloescht_von: string | null }[]> {
    return (await instanz.pool.query('SELECT id::text AS id, titel, text, erstellt_von, geloescht_von FROM notizen.notiz ORDER BY notiz.id')).rows;
  }

  async function meldungen(): Promise<string[]> {
    const { rows } = await instanz.pool.query<{ text: string }>(
      `SELECT einzelheiten ->> 'text' AS text FROM cockpit.protokoll WHERE id > $1 AND art = 'modul_meldung' ORDER BY id`,
      [marke],
    );
    return rows.map((zeile) => zeile.text);
  }

  async function ereignisse(): Promise<unknown[]> {
    return (await instanz.pool.query(`SELECT daten FROM cockpit.ereignis WHERE schluessel = 'notizen.notiz-angelegt' ORDER BY id`)).rows.map((zeile: { daten: unknown }) => zeile.daten);
  }

  it('zeigt Formular, Menüeintrag und das eigene Stylesheet, ohne Skript und Inline-Stil des Moduls', async () => {
    const seite = await holen();
    expect(seite.statusCode).toBe(200);
    expect(seite.body).toContain('Noch keine Notizen.');
    expect(seite.body).toContain('Höchstens 500 Zeichen.');
    expect(seite.body).toContain(`href="${BASIS}"`);
    expect(seite.body).toContain(`${BASIS}/stil.css?`);
    expect((await holen(`${BASIS}/stil.css`)).body).toContain('.notizen-zeile');
  });

  it('legt an, meldet Ereignis und Protokoll ohne Titel und Text und zeigt den Hinweis', async () => {
    const antwort = await anlegen('Schlüssel', 'Liegt beim Empfang.\r\nZweite Zeile');
    expect(antwort.statusCode).toBe(303);
    expect(antwort.headers.location).toBe(`${BASIS}?hinweis=angelegt`);

    const [notiz] = await notizen();
    expect(notiz).toMatchObject({ titel: 'Schlüssel', text: 'Liegt beim Empfang.\nZweite Zeile', erstellt_von: ERIKA.name, geloescht_von: null });
    expect(await ereignisse()).toContainEqual({ nummer: Number(notiz?.id) });
    expect(await meldungen()).toEqual([`Notiz ${String(notiz?.id)} angelegt`]);
    expect((await holen(`${BASIS}?hinweis=angelegt`)).body).toContain('Die Notiz ist gespeichert.');
  });

  it('zeigt nur eigene Hinweise, nichts aus der Adresse', async () => {
    // Auch Namen, die jedes Objekt erbt, sind kein Hinweis.
    for (const fremd of ['<b>', 'constructor', '__proto__', 'toString']) {
      expect((await holen(`${BASIS}?hinweis=${fremd}`)).body, fremd).not.toContain('role="status"');
    }
  });

  it('verlinkt auf die Detailseite des Cockpits, die wie die Liste die Notiz zeigt', async () => {
    await anlegen('Für die Liste', 'Inhalt der Notiz');
    const id = (await notizen())[0]?.id ?? '';
    expect((await holen()).body).toContain(`href="/module/notizen/${id}"`);
    expect((await holen('/module/notizen')).body).toContain('Für die Liste');
    const detail = await holen(`/module/notizen/${id}`);
    expect(detail.statusCode).toBe(200);
    expect(detail.body).toContain('Inhalt der Notiz');
    expect(detail.body).toContain(ERIKA.name);
  });

  it('maskiert HTML in Titel und Text', async () => {
    await anlegen('<img src=x onerror=a>', '</textarea><script>b</script>');
    const { body } = await holen();
    expect(body).not.toContain('<img src=x');
    expect(body).not.toContain('<script>b');
    expect(body).toContain('&lt;img src=x onerror=a&gt;');
    expect(body).toContain('&lt;script&gt;b&lt;/script&gt;');
  });

  it('speichert bei Fehlern nichts und behält die Eingabe, maskiert', async () => {
    const antwort = await anlegen('', 'Bleibt "stehen" </textarea>');
    expect(antwort.statusCode).toBe(200);
    expect(antwort.body).toContain('Bitte geben Sie einen Titel ein.');
    expect(antwort.body).toContain('Bleibt &quot;stehen&quot; &lt;/textarea&gt;</textarea>');
    expect(await notizen()).toEqual([]);
    expect(await meldungen()).toEqual([]);
  });

  it('hält sich an die eingestellte Länge', async () => {
    const stand = await einstellungenStand(instanz.pool, 'notizen');
    expect(await einstellungenSpeichern(instanz.pool, { modul: 'notizen', konto: ERIKA.id, stand, aenderungen: [{ einstellung: 'hoechstlaenge', wert: 60 }] })).toBe(true);
    try {
      expect((await anlegen('Zu lang', 'a'.repeat(61))).body).toContain('höchstens 60 Zeichen (jetzt 61)');
      expect((await anlegen('Passt', 'a'.repeat(60))).statusCode).toBe(303);
      expect((await notizen()).map((notiz) => notiz.titel)).toEqual(['Passt']);
    } finally {
      await instanz.pool.query('TRUNCATE cockpit.modul_einstellung');
    }
  });

  it('legt ab statt zu löschen und sagt beim zweiten Mal Bescheid', async () => {
    await anlegen('Weg damit', 'x');
    const id = (await notizen())[0]?.id ?? '';
    const werte = await felder(`${BASIS}/${id}/ablegen`);
    const antwort = await senden(`${BASIS}/${id}/ablegen`, werte);
    expect(antwort.headers.location).toBe(`${BASIS}?hinweis=abgelegt`);
    expect((await notizen())[0]).toMatchObject({ geloescht_von: ERIKA.name });
    expect((await holen()).body).not.toContain('Weg damit');
    expect((await holen(`/module/notizen/${id}`)).statusCode).toBe(404);
    expect((await senden(`${BASIS}/${id}/ablegen`, werte)).headers.location).toBe(`${BASIS}?hinweis=schon`);
    expect(await meldungen()).toEqual([`Notiz ${id} angelegt`, `Notiz ${id} abgelegt`]);
  });

  it('lässt ohne das Recht lesen, aber weder anlegen noch ablegen', async () => {
    await anlegen('Bleibt', 'x');
    const id = (await notizen())[0]?.id ?? '';
    const neu = await felder();
    const ablegen = await felder(`${BASIS}/${id}/ablegen`);
    wer = NUR_LESEN;
    expect((await holen()).body).toContain('Bleibt');
    expect((await senden(BASIS, { ...neu, titel: 'T', text: 'x' })).statusCode).toBe(404);
    expect((await senden(`${BASIS}/${id}/ablegen`, ablegen)).statusCode).toBe(404);
    expect(await notizen()).toEqual([expect.objectContaining({ titel: 'Bleibt', geloescht_von: null })]);
  });

  it('nimmt kein fremdes Formular an', async () => {
    await anlegen('Bleibt', 'x');
    const id = (await notizen())[0]?.id ?? '';
    const werte = await felder();
    const eingabe = { titel: 'Untergeschoben', text: 'x' };
    // Ohne Bestätigung, mit fremder Herkunft, für einen anderen Pfad, für ein anderes Konto.
    expect((await senden(BASIS, eingabe)).statusCode).toBe(403);
    expect((await senden(BASIS, { ...werte, ...eingabe }, 'https://anderswo.invalid')).statusCode).toBe(403);
    expect((await senden(`${BASIS}/${id}/ablegen`, werte)).statusCode).toBe(403);
    wer = MAX;
    expect((await senden(BASIS, { ...werte, ...eingabe })).statusCode).toBe(403);
    expect(await notizen()).toEqual([expect.objectContaining({ titel: 'Bleibt', geloescht_von: null })]);
  });

  it('behält die Notiz, wenn das Ereignis scheitert', async () => {
    await instanz.pool.query(`CREATE FUNCTION public.ereignis_kaputt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'kaputt'; END $$`);
    await instanz.pool.query('CREATE TRIGGER ereignis_kaputt BEFORE INSERT ON cockpit.ereignis FOR EACH ROW EXECUTE FUNCTION public.ereignis_kaputt()');
    try {
      const antwort = await anlegen('Trotzdem da', 'x');
      expect(antwort.headers.location).toBe(`${BASIS}?hinweis=angelegt`);
      const [notiz] = await notizen();
      expect(notiz?.titel).toBe('Trotzdem da');
      expect(await meldungen()).toEqual([`Notiz ${String(notiz?.id)} angelegt, Ereignis nicht gemeldet`]);
    } finally {
      await instanz.pool.query('DROP FUNCTION public.ereignis_kaputt() CASCADE');
    }
  });
});
