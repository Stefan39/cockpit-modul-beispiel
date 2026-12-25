/** Manifest und Paket gegen die Prüfungen des Kerns, die Signatur und das Bündel. Ohne Datenbank. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { satisfies } from 'semver';
import { describe, expect, it } from 'vitest';
import { paketPruefen, type Paket } from '@stefan39/cockpit/installer/paket';
import { manifestAusText, type ModulManifest } from '@stefan39/cockpit/module/manifest/schema';
import { buendeln, AUSGABE } from '../scripts/bauen.mjs';
import { arbeitsbaum, FREMD, fremdesPaket, paketBauen } from './paket.js';

const KERN_VERSION = (JSON.parse(readFileSync('node_modules/@stefan39/cockpit/package.json', 'utf8')) as { version: string }).version;
const PAKET_JSON = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string; license: string };

function manifest(): ModulManifest {
  const ergebnis = manifestAusText(readFileSync('cockpit-modul.yaml', 'utf8'));
  if (!ergebnis.ok) {
    throw new Error(ergebnis.grund);
  }
  return ergebnis.manifest;
}

const pruefen = (paket: Paket, kernVersion = KERN_VERSION): ReturnType<typeof paketPruefen> =>
  paketPruefen(paket, { kernVersion, belegteSchemata: new Map(), rollen: new Set(), fremderCode: [FREMD] });

describe('Manifest', () => {
  it('ist für den Kern gültig und passt zu package.json und zum installierten Kern', () => {
    const { kennung, name, version, lizenz, herausgeber, art, kern } = manifest();
    expect([kennung, name, art, herausgeber]).toEqual(['notizen', 'Notizen', 'fach', 'Stefan Jacomeit']);
    expect([version, lizenz]).toEqual([PAKET_JSON.version, PAKET_JSON.license]);
    expect(kern).toBe('>=2.11.0');
    expect(satisfies(KERN_VERSION, kern)).toBe(true);
  });

  it('nennt ein Recht, eine Einstellung mit Standard, ein Ereignis, einen Menüeintrag und den Code', () => {
    const { rechte, einstellungen, ereignisse, menue, code } = manifest();
    expect(rechte.map((recht) => recht.kennung)).toEqual(['pflegen']);
    expect(einstellungen.map((feld) => [feld.kennung, feld.typ, feld.standard])).toEqual([['hoechstlaenge', 'zahl', 500]]);
    expect(ereignisse.map((ereignis) => [ereignis.kennung, ereignis.schwere])).toEqual([['notiz-angelegt', 'info']]);
    expect(menue.map((eintrag) => eintrag.pfad)).toEqual(['/module/notizen/seiten']);
    expect(code).toEqual({ api: 1, einstieg: AUSGABE, ansichten: 'code/ansichten', stil: 'code/stil.css' });
  });
});

describe('Paket', () => {
  it('nimmt der Installer an (als fremde Quelle, ohne Signatur)', () => {
    const ergebnis = pruefen(fremdesPaket());
    expect(ergebnis.ok ? 'angenommen' : ergebnis.grund).toBe('angenommen');
  });

  // Ohne die Signaturdatei: Ob sie zum Stand passt, prüft allein `npm run signatur:pruefen` beim Release.
  it('dem vom Herausgeber fehlt ohne Unterschrift nur die Signatur', () => {
    const roh = arbeitsbaum();
    roh.delete('cockpit-modul.sig');
    expect(pruefen(paketBauen(roh))).toEqual({ ok: false, grund: 'Module mit Code von diesem Herausgeber brauchen eine gültige Signatur.' });
  });

  it('verlangt Cockpit 2.11', () => {
    expect(pruefen(fremdesPaket(), '2.10.0')).toEqual({ ok: false, grund: expect.stringContaining('braucht Cockpit >=2.11.0') as string });
  });

  it('die .gitattributes wandeln nur Text um, keine Binärdateien', () => {
    const attribute = execFileSync('git', ['check-attr', 'text', 'eol', '--', 'bild.png'], { encoding: 'utf8' });
    expect(attribute).toBe('bild.png: text: auto\nbild.png: eol: lf\n');
  });

  it('die .gitattributes verändern keine Inhalte', () => {
    expect(readFileSync('.gitattributes', 'utf8')).not.toMatch(/^[^#\n]*(export-subst|export-ignore|filter=)/m);
  });
});

describe('Bündel', () => {
  it('ist die committete Datei, zweimal gleich', async () => {
    const [erstes, zweites] = [await buendeln(), await buendeln()];
    expect(zweites.text).toBe(erstes.text);
    expect(readFileSync(AUSGABE, 'utf8')).toBe(erstes.text);
  });

  it('lädt nichts von außen und nennt keinen Pfad dieses Rechners', async () => {
    const { text, importe } = await buendeln();
    expect(importe).toEqual([]);
    expect(text).not.toMatch(/^import /m);
    expect(text).not.toContain(process.cwd());
    expect(text).not.toContain(homedir());
  });
});
