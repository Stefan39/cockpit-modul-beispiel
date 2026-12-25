// Bündelt `src/` zu `code/index.mjs`. Das Cockpit lädt Modulcode ohne `node_modules`: Alles außer `node:`-Modulen muss in
// der Datei liegen. Sie wird committet, weil das Paket der Tag im Repo ist; nicht minimiert, damit man sie lesen kann.
//
//   npm run bauen           schreibt die Datei
//   npm run bauen:pruefen   scheitert, wenn die committete Datei nicht zum Quelltext passt
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

export const AUSGABE = 'code/index.mjs';

const WURZEL = fileURLToPath(new URL('..', import.meta.url));

/** Baut im Speicher. `importe`: was die Datei noch von außen lädt. */
export async function buendeln() {
  const ergebnis = await build({
    absWorkingDir: WURZEL,
    entryPoints: ['src/index.ts'],
    outfile: AUSGABE,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node24',
    charset: 'utf8',
    minify: false,
    // Sonst stehen bei verlinktem `node_modules` die Pfade der Linkziele in der Datei.
    preserveSymlinks: true,
    sourcemap: false,
    banner: { js: '// Erzeugt von `npm run bauen` aus src/. Nicht von Hand ändern.' },
    metafile: true,
    write: false,
    logLevel: 'silent',
  });
  return {
    text: ergebnis.outputFiles[0]?.text ?? '',
    importe: Object.values(ergebnis.metafile.outputs).flatMap((ausgabe) => ausgabe.imports.map((eintrag) => eintrag.path)),
  };
}

/** @param {boolean} pruefen */
async function ausfuehren(pruefen) {
  const datei = new URL(`../${AUSGABE}`, import.meta.url);
  const { text, importe } = await buendeln();
  const fremd = importe.filter((name) => !name.startsWith('node:'));
  if (fremd.length > 0) {
    console.error(`Nicht gebündelt: ${fremd.join(', ')}`);
    process.exit(1);
  }
  if (!pruefen) {
    writeFileSync(datei, text);
    return;
  }
  if (readFileSync(datei, 'utf8') !== text) {
    console.error(`${AUSGABE} passt nicht zum Quelltext. Bitte \`npm run bauen\` ausführen und die Datei committen.`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await ausfuehren(process.argv.includes('--pruefen'));
}
