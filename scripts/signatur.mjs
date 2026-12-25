// Die Signatur gegen den öffentlichen Schlüssel des Herausgebers prüfen, mit den Funktionen des Kerns. Unterschrieben wird
// mit `modul-signieren` aus einem Checkout des Cockpits (README, „Unterschreiben“).
import { execFileSync } from 'node:child_process';
import { archivLesen, MANIFEST_DATEI } from '@stefan39/cockpit/installer/paket';
import { signaturPruefenModul } from '@stefan39/cockpit/module/code/signatur';
import { manifestAusText } from '@stefan39/cockpit/module/manifest/schema';

/**
 * Der Stand von `HEAD`, wie ihn GitHub ausliefert, mit der Prüfung des Installers: `gueltig`, `keine` oder `ungueltig`.
 *
 * @param {string} [ordner]
 */
export function signaturVonHead(ordner = '.') {
  const tar = execFileSync('git', ['-C', ordner, '-c', 'core.attributesFile=/dev/null', 'archive', '--format=tar', '--prefix=modul/', 'HEAD'], {
    maxBuffer: 32 * 1024 * 1024,
  });
  const roh = archivLesen(tar);
  const manifest = manifestAusText(Buffer.from(roh.get(MANIFEST_DATEI) ?? '').toString('utf8'));
  if (!manifest.ok) {
    throw new Error(manifest.grund);
  }
  return signaturPruefenModul({ roh }, manifest.manifest);
}
