// Für das Release, vor dem Setzen des Tags: scheitert, wenn `HEAD` nicht gültig unterschrieben ist. Nicht Teil der Prüfung
// im PR, denn jede Änderung macht die Signatur ungültig.
import { signaturVonHead } from './signatur.mjs';

const ergebnis = signaturVonHead();
if (ergebnis !== 'gueltig') {
  console.error(ergebnis === 'keine' ? 'cockpit-modul.sig fehlt in HEAD.' : 'cockpit-modul.sig gilt nicht für den Stand von HEAD.');
  process.exit(1);
}
console.warn('Signatur gültig.');
