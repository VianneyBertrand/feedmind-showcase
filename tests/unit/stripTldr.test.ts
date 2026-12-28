import { describe, it, expect } from 'vitest';
import { stripTldr } from '@/lib/summary/strip-tldr';

describe('stripTldr', () => {
  it('drops the TL;DR block after the delimiter', () => {
    const raw = 'Le narratif.\n\n- **Une puce** — sa preuve.\n\n---\nLa conclusion redite.';
    expect(stripTldr(raw)).toBe('Le narratif.\n\n- **Une puce** — sa preuve.');
  });

  it('returns the whole text when there is no delimiter', () => {
    const raw = 'Le narratif.\n\n- **Une puce** — sa preuve.';
    expect(stripTldr(raw)).toBe(raw);
  });

  it('cuts on the LAST delimiter, matching parseSummaryResponse', () => {
    const raw = 'Intro.\n\n---\nMilieu.\n\n---\nLe TL;DR.';
    expect(stripTldr(raw)).toBe('Intro.\n\n---\nMilieu.');
  });

  it('handles an empty string', () => {
    expect(stripTldr('')).toBe('');
  });

  it('never leaves the TL;DR text in the body', () => {
    const tldr = "L'auteur conclut que tout est dit.";
    const raw = `Le narratif.\n\n- **Une puce** — sa preuve.\n\n---\n${tldr}`;
    expect(stripTldr(raw)).not.toContain(tldr);
  });
});
