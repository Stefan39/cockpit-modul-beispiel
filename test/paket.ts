/**
 * Das Paket, wie es der Installer des Kerns aus dem Repo holt, aber aus dem Arbeitsbaum gebaut: alle Dateien, die git
 * kennt oder kennen würde. Ohne Netz und ohne Datenbank. Kein Testfall.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import type { Paket } from '@stefan39/cockpit/installer/paket';
import { summeBilden } from '@stefan39/cockpit/module/code/signatur';
import { manifestAusText } from '@stefan39/cockpit/module/manifest/schema';

export const COMMIT = 'a'.repeat(40);
export const QUELLE: Paket['quelle'] = { besitzer: 'Stefan39', repo: 'cockpit-modul-beispiel', fremd: false };

export function arbeitsbaum(): Map<string, Buffer> {
  const pfade = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .split('\0')
    .filter((pfad) => pfad !== '' && existsSync(pfad))
    .sort();
  return new Map(pfade.map((pfad) => [pfad, readFileSync(pfad)]));
}

export function paketBauen(roh: ReadonlyMap<string, Buffer> = arbeitsbaum(), quelle: Paket['quelle'] = QUELLE): Paket {
  const dateien = new Map(
    [...roh].filter(([pfad]) => pfad === 'cockpit-modul.yaml' || pfad.endsWith('.sql')).map(([pfad, inhalt]) => [pfad, inhalt.toString('utf8')]),
  );
  const manifest = manifestAusText(dateien.get('cockpit-modul.yaml') ?? '');
  if (!manifest.ok) {
    throw new Error(manifest.grund);
  }
  return { quelle, version: manifest.manifest.version, commit: COMMIT, inhaltSumme: summeBilden(roh), dateien, roh, pfade: [...roh.keys()] };
}

/**
 * Dasselbe Paket als fremde Quelle: So läuft es im Test durch den echten Installer und den echten Lader, ohne den privaten
 * Schlüssel des Herausgebers. Statt der Signatur gilt dann die Erlaubnis des Servers (`COCKPIT_FREMDER_CODE`).
 */
export const FREMD = 'beispiel/cockpit-modul-beispiel';

export function fremdesPaket(): Paket {
  const roh = arbeitsbaum();
  roh.delete('cockpit-modul.sig');
  const manifest = roh.get('cockpit-modul.yaml')?.toString('utf8') ?? '';
  roh.set('cockpit-modul.yaml', Buffer.from(manifest.replace('github.com/Stefan39/', 'github.com/beispiel/')));
  return paketBauen(roh, { besitzer: 'beispiel', repo: 'cockpit-modul-beispiel', fremd: true });
}
