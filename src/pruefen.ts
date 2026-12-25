/** Prüfen, was aus dem Formular und aus den Einstellungen kommt. Reine Funktionen, ohne Datenbank und ohne Kern-API. */

export const TITEL_HOECHSTENS = 120;

/** Die Spanne der Einstellung `hoechstlaenge`; das Manifest kann für `zahl` keine Grenzen nennen. */
export const LAENGE = { standard: 500, mindestens: 50, hoechstens: 5000 } as const;

export function hoechstlaenge(wert: unknown): number {
  if (typeof wert !== 'number' || !Number.isFinite(wert)) {
    return LAENGE.standard;
  }
  return Math.min(LAENGE.hoechstens, Math.max(LAENGE.mindestens, Math.floor(wert)));
}

// Steuerzeichen, Bidi- und unsichtbare Zeichen verstecken oder verdrehen Text, und `ereignis()` nimmt einen Titel damit nicht an.
// Im mehrzeiligen Text sind Zeilenumbruch und Tabulator erlaubt.
// eslint-disable-next-line no-control-regex -- genau diese Zeichen sollen abgelehnt werden.
const VERBOTEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF]/u;

export interface Eingabe {
  readonly titel: string;
  readonly text: string;
}

export interface Fehler {
  readonly titel?: string;
  readonly text?: string;
}

/** Zeichen wie die Datenbank zählt (Codepunkte), nicht UTF-16-Einheiten. */
const zeichen = (wert: string): number => [...wert].length;

/** Browser senden Zeilenumbrüche als `\r\n`. */
export function eingabeLesen(formular: Readonly<Record<string, string>>): Eingabe {
  return { titel: (formular['titel'] ?? '').trim(), text: (formular['text'] ?? '').replaceAll('\r\n', '\n').trim() };
}

function feldFehler(wert: string, name: string, hoechstens: number, erlaubt: (wert: string) => boolean): string | undefined {
  if (wert === '') {
    return `Bitte geben Sie ${name} ein.`;
  }
  if (!erlaubt(wert)) {
    return 'Bitte entfernen Sie Steuerzeichen und unsichtbare Zeichen.';
  }
  return zeichen(wert) > hoechstens ? `Bitte kürzen Sie auf höchstens ${String(hoechstens)} Zeichen (jetzt ${String(zeichen(wert))}).` : undefined;
}

/** `undefined`, wenn alles passt. */
export function eingabePruefen({ titel, text }: Eingabe, laenge: number): Fehler | undefined {
  const titelFehler = feldFehler(titel, 'einen Titel', TITEL_HOECHSTENS, (wert) => !VERBOTEN.test(wert) && !/[\n\t]/.test(wert));
  const textFehler = feldFehler(text, 'einen Text', laenge, (wert) => !VERBOTEN.test(wert));
  if (titelFehler === undefined && textFehler === undefined) {
    return undefined;
  }
  return { ...(titelFehler === undefined ? {} : { titel: titelFehler }), ...(textFehler === undefined ? {} : { text: textFehler }) };
}

/** Die Nummer einer Notiz aus dem Pfad, sonst `undefined`: so erreicht nichts Unsinniges die Datenbank. */
export function nummer(wert: string | undefined): string | undefined {
  return /^[1-9][0-9]{0,17}$/.test(wert ?? '') ? wert : undefined;
}
