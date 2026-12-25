import { afterEach, describe, expect, it } from 'vitest';
import { categoryName, formatBytes, parseSize } from '../src/shared/format';
import { escapeCsv } from '../src/shared/report';
import { language, locale, setLocale, t } from '../src/shared/i18n';
import { ptBR } from '../src/shared/pt-BR';

afterEach(() => setLocale('pt-BR'));

describe('language', () => {
  it('uses Portuguese for any Portuguese system and English for the rest', () => {
    for (const tag of ['pt-BR', 'pt-PT', 'pt']) {
      setLocale(tag);
      expect(language()).toBe('pt-BR');
    }
    for (const tag of ['en-US', 'es-ES', 'de', '', undefined]) {
      setLocale(tag);
      expect(language()).toBe('en');
    }
  });

  it('keeps the regional format of English systems', () => {
    setLocale('en-GB');
    expect(locale()).toBe('en-GB');
    setLocale('fr-FR');
    expect(locale()).toBe('en-US');
  });

  it('fills in the values, in any order', () => {
    expect(t('{0} of {1}', 3, 10)).toBe('3 de 10');
    setLocale('en-US');
    expect(t('{0} of {1}', 3, 10)).toBe('3 of 10');
  });

  it('has the same placeholders in every translation', () => {
    const marks = (text: string) => (text.match(/\{\d\}/g) ?? []).sort();
    for (const [english, portuguese] of Object.entries(ptBR)) {
      expect(marks(portuguese), english).toEqual(marks(english));
      expect(portuguese.trim(), english).not.toBe('');
    }
  });
});

describe('text in English', () => {
  it('uses the decimal point and English words', () => {
    setLocale('en-US');
    expect(formatBytes(1536)).toBe('1.50 KB');
    expect(categoryName(3)).toBe('Audio');
  });

  it('reads sizes the way the language writes them', () => {
    expect(parseSize('1,5 GB')).toBe(1.5 * 1024 ** 3);
    expect(parseSize('1.500 MB')).toBe(1500 * 1024 ** 2);
    setLocale('en-US');
    expect(parseSize('1.5 GB')).toBe(1.5 * 1024 ** 3);
    expect(parseSize('1,500 MB')).toBe(1500 * 1024 ** 2);
  });

  it('separates the CSV columns the way Excel expects', () => {
    expect(escapeCsv('a;b')).toBe('"a;b"');
    setLocale('en-US');
    expect(escapeCsv('a,b')).toBe('"a,b"');
  });
});
