/**
 * Der Einstieg des Moduls „Notizen“. `npm run bauen` bündelt ihn samt `modul()` zu `code/index.mjs`.
 *
 * Vor jedem Aufruf hat der Kern Sitzung, Freigabe, das Recht der Route und bei `POST` Herkunft und Bestätigung geprüft
 * (`docs/modul-code.md` im Kern). Die Route mit `GET` nennt kein Recht: Wer das Modul sieht, liest die Notizen.
 */
import { modul, type KernApi, type ModulAnfrage, type ModulAntwort } from '@stefan39/cockpit/modul-api';
import { eingabeLesen, eingabePruefen, hoechstlaenge, nummer, TITEL_HOECHSTENS, type Eingabe, type Fehler } from './pruefen.js';
import { notizAblegen, notizAnlegen, notizenLesen, ZEILEN_HOECHSTENS } from './speicher.js';

/** Nur diese Texte zeigt die Seite; aus der Adresse kommt allein der Schlüssel. */
// Eine `Map`, kein Objekt: `?hinweis=constructor` oder `__proto__` darf nichts finden.
const HINWEISE: ReadonlyMap<string, string> = new Map([
  ['angelegt', 'Die Notiz ist gespeichert.'],
  ['abgelegt', 'Die Notiz ist abgelegt.'],
  ['schon', 'Diese Notiz gibt es nicht, oder sie ist schon abgelegt.'],
]);

const zeitpunkt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' });

interface SeitenWunsch {
  readonly hinweis?: string | undefined;
  readonly eingabe?: Eingabe;
  readonly fehler?: Fehler | undefined;
}

async function seite(kern: KernApi, { hinweis, eingabe, fehler }: SeitenWunsch): Promise<ModulAntwort> {
  const laenge = hoechstlaenge((await kern.einstellungen())['hoechstlaenge']);
  const notizen = await notizenLesen(kern.db);
  return {
    art: 'seite',
    titel: 'Notizen',
    ansicht: 'liste',
    daten: {
      hinweis,
      fehler: fehler ?? {},
      eingabe: eingabe ?? { titel: '', text: '' },
      laenge,
      titelHoechstens: TITEL_HOECHSTENS,
      gekuerzt: notizen.length === ZEILEN_HOECHSTENS,
      notizen: notizen.map((notiz) => ({ ...notiz, am: zeitpunkt.format(notiz.erstellt_am) })),
    },
  };
}

/** Ein Protokolleintrag ohne Inhalt der Notiz: Das Protokoll wird nie geändert oder gelöscht. */
async function protokollieren(kern: KernApi, satz: string): Promise<void> {
  try {
    await kern.protokoll(satz);
  } catch {
    // Die Notiz ist gespeichert. Ein Fehler hier darf daraus keine Fehlerseite machen.
  }
}

/**
 * Ereignis und Protokoll nach dem Speichern. Scheitert das Ereignis, bleibt die Notiz: Ein Fehler würde zum erneuten
 * Absenden verleiten. Lässt sich das Ereignis nicht speichern, steht der Fehler schon im Log des Cockpits; der Satz im
 * Protokoll hält fest, welche Notiz es traf (ein Modul selbst kann nicht ins Log schreiben).
 *
 * Das Ereignis trägt nur die Nummer: Ereignisse bleiben wie das Protokoll für immer, also kein Freitext ohne Not.
 */
async function angelegtMelden(kern: KernApi, id: string): Promise<void> {
  let zusatz = '';
  try {
    await kern.ereignis('notiz-angelegt', { nummer: Number(id) });
  } catch {
    zusatz = ', Ereignis nicht gemeldet';
  }
  await protokollieren(kern, `Notiz ${id} angelegt${zusatz}`);
}

async function anlegen({ formular, konto }: ModulAnfrage, kern: KernApi): Promise<ModulAntwort> {
  const eingabe = eingabeLesen(formular);
  const fehler = eingabePruefen(eingabe, hoechstlaenge((await kern.einstellungen())['hoechstlaenge']));
  if (fehler !== undefined) {
    // Keine Weiterleitung: So bleibt die Eingabe erhalten.
    return seite(kern, { eingabe, fehler });
  }
  await angelegtMelden(kern, await notizAnlegen(kern.db, eingabe, konto.name));
  return { art: 'weiter', pfad: '/?hinweis=angelegt' };
}

async function ablegen({ parameter, konto }: ModulAnfrage, kern: KernApi): Promise<ModulAntwort> {
  const id = nummer(parameter['id']);
  if (id === undefined) {
    return { art: 'nicht-gefunden' };
  }
  if (!(await notizAblegen(kern.db, id, konto.name))) {
    return { art: 'weiter', pfad: '/?hinweis=schon' };
  }
  await protokollieren(kern, `Notiz ${id} abgelegt`);
  return { art: 'weiter', pfad: '/?hinweis=abgelegt' };
}

export default modul({
  routen: [
    { methode: 'GET', pfad: '/', bearbeiten: (anfrage, kern) => seite(kern, { hinweis: HINWEISE.get(anfrage.abfrage['hinweis'] ?? '') }) },
    { methode: 'POST', pfad: '/', recht: 'pflegen', bearbeiten: anlegen },
    { methode: 'POST', pfad: '/:id/ablegen', recht: 'pflegen', bearbeiten: ablegen },
  ],
});
