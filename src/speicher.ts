/**
 * Die Abfragen auf `notizen.notiz`. Sie laufen über `kern.db` mit der Rolle `notizen_code` und dürfen genau, was
 * `sql/rechte.sql` erlaubt. Werte immer als `$1`, nie in den Text der Abfrage.
 */
import type { KernApi } from '@stefan39/cockpit/modul-api';
import type { Eingabe } from './pruefen.js';

export const ZEILEN_HOECHSTENS = 100;

export interface Notiz {
  readonly id: string;
  readonly titel: string;
  readonly text: string;
  readonly erstellt_von: string;
  readonly erstellt_am: Date;
}

export async function notizenLesen(db: KernApi['db']): Promise<Notiz[]> {
  const { rows } = await db.query<Notiz>(
    `SELECT id::text AS id, titel, text, erstellt_von, erstellt_am FROM notizen.notiz
      WHERE geloescht_am IS NULL ORDER BY erstellt_am DESC, id DESC LIMIT ${String(ZEILEN_HOECHSTENS)}`,
  );
  return rows;
}

/** Gibt die Nummer der neuen Notiz zurück. */
export async function notizAnlegen(db: KernApi['db'], { titel, text }: Eingabe, von: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>('INSERT INTO notizen.notiz (titel, text, erstellt_von) VALUES ($1, $2, $3) RETURNING id::text AS id', [titel, text, von]);
  return rows[0]?.id ?? '';
}

/** Markiert statt zu löschen; `false`, wenn es die Notiz nicht gibt oder sie schon abgelegt ist. */
export async function notizAblegen(db: KernApi['db'], id: string, von: string): Promise<boolean> {
  const { rows } = await db.query('UPDATE notizen.notiz SET geloescht_am = now(), geloescht_von = $2 WHERE id = $1 AND geloescht_am IS NULL RETURNING id', [id, von]);
  return rows.length > 0;
}
