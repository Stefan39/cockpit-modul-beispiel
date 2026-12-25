/** Die Prüfung der Eingaben und der Einstellung, ohne Kern und Datenbank. */
import { describe, expect, it } from 'vitest';
import { eingabeLesen, eingabePruefen, hoechstlaenge, nummer } from '../src/pruefen.js';

describe('hoechstlaenge', () => {
  it.each([
    [undefined, 500],
    ['800', 500],
    [Number.NaN, 500],
    [800, 800],
    [800.9, 800],
    [1, 50],
    [-5, 50],
    [999_999, 5000],
  ])('macht aus %j die Grenze %j', (wert, grenze) => {
    expect(hoechstlaenge(wert)).toBe(grenze);
  });
});

describe('Eingabe', () => {
  it('nimmt Titel und Text ohne Rand, mit einfachen Zeilenumbrüchen', () => {
    expect(eingabeLesen({ titel: '  Titel ', text: 'eins\r\nzwei\r\n' })).toEqual({ titel: 'Titel', text: 'eins\nzwei' });
    expect(eingabeLesen({})).toEqual({ titel: '', text: '' });
  });

  it('verlangt beides', () => {
    expect(eingabePruefen({ titel: '', text: '' }, 500)).toEqual({ titel: 'Bitte geben Sie einen Titel ein.', text: 'Bitte geben Sie einen Text ein.' });
  });

  it('zählt Zeichen wie die Datenbank, nicht UTF-16-Einheiten', () => {
    expect(eingabePruefen({ titel: '😀'.repeat(120), text: '😀'.repeat(50) }, 50)).toBeUndefined();
    expect(eingabePruefen({ titel: 'a'.repeat(121), text: 'b'.repeat(51) }, 50)).toEqual({
      titel: 'Bitte kürzen Sie auf höchstens 120 Zeichen (jetzt 121).',
      text: 'Bitte kürzen Sie auf höchstens 50 Zeichen (jetzt 51).',
    });
  });

  it.each(['a\u0000b', 'a\u202Eb', 'a\u200Bb', 'a\rb'])('lehnt Steuerzeichen und unsichtbare Zeichen ab: %j', (wert) => {
    expect(Object.keys(eingabePruefen({ titel: wert, text: wert }, 500) ?? {})).toEqual(['titel', 'text']);
  });

  it('erlaubt Zeilenumbruch und Tabulator nur im Text', () => {
    expect(eingabePruefen({ titel: 'a\nb', text: 'a\n\tb' }, 500)).toEqual({ titel: 'Bitte entfernen Sie Steuerzeichen und unsichtbare Zeichen.' });
  });

  it('nimmt als Nummer nur eine positive Ganzzahl', () => {
    expect(nummer('12')).toBe('12');
    for (const falsch of [undefined, '', '0', '-1', '1.5', 'eins', '1'.repeat(19)]) {
      expect(nummer(falsch)).toBeUndefined();
    }
  });
});
