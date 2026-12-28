import { describe, it, expect } from 'vitest';
import { preprocessMarkdown } from '../../src/lib/markdown/utils';

/**
 * preprocessMarkdown normalises the model's markdown so every summary renders
 * identically, whatever model produced it. Well-formed Sonnet output and
 * malformed Haiku output (bullets missing their `- **` prefix, doubled periods)
 * must both come out as clean `- **claim**\n\n  Evidence.` list items.
 */
describe('preprocessMarkdown', () => {
  it('splits a well-formed bold-claim bullet into title + sub-paragraph', () => {
    const out = preprocessMarkdown(
      '- **Les OpenAI dominent le classement** — o1 low, medium et high occupent les premières places'
    );
    expect(out).toContain('- **Les OpenAI dominent le classement**');
    // description becomes an indented sub-paragraph, capitalised, terminated
    expect(out).toContain('\n\n  O1 low, medium et high occupent les premières places.');
  });

  it('converts unicode bullets to markdown list items', () => {
    const out = preprocessMarkdown('• **Un point** — une preuve');
    expect(out.startsWith('- **Un point**')).toBe(true);
  });

  it('promotes an orphan claim line (no dash prefix, no bold) into a proper bullet', () => {
    const input = [
      '- **OpenAI conserve le meilleur ratio** — Le locuteur affirme un équilibre.',
      "Les modèles Sol dominent le classement — On observe que Sol low et Sol high surpassent les autres concurrents.",
    ].join('\n');
    const out = preprocessMarkdown(input);
    // the orphan line must now be its own bold bullet, not glued to the previous one
    expect(out).toContain('- **Les modèles Sol dominent le classement**');
    expect(out).toContain('  On observe que Sol low et Sol high surpassent les autres concurrents.');
  });

  it('promotes an orphan claim line that already has bold but lost its "- " prefix', () => {
    const input = [
      '- **Premier point** — première preuve.',
      '**Deuxième point** — deuxième preuve.',
    ].join('\n');
    const out = preprocessMarkdown(input);
    expect(out).toContain('- **Deuxième point**');
    expect(out).toContain('  Deuxième preuve.');
  });

  it('collapses doubled sentence-final periods but preserves ellipses', () => {
    expect(preprocessMarkdown('surpassant les autres concurrents..')).toContain(
      'surpassant les autres concurrents.'
    );
    expect(preprocessMarkdown('surpassant les autres concurrents..')).not.toContain('concurrents..');
    expect(preprocessMarkdown('à suivre...')).toContain('à suivre...');
  });

  it('does not turn the narrative intro (before any bullet) into a bullet', () => {
    const input = [
      "Les modèles d'OpenAI dominent — malgré la montée de Kimi et Claude.",
      '',
      '- **Un vrai point** — une vraie preuve.',
    ].join('\n');
    const out = preprocessMarkdown(input);
    expect(out.startsWith("Les modèles d'OpenAI dominent")).toBe(true);
    expect(out).not.toContain("- **Les modèles d'OpenAI dominent**");
  });

  it('does not turn the trailing TL;DR paragraph (after ---) into a bullet', () => {
    const input = [
      '- **Un point** — une preuve.',
      '',
      '---',
      '',
      'OpenAI maintient son avantage — au moindre coût en tokens pour les utilisateurs.',
    ].join('\n');
    const out = preprocessMarkdown(input);
    expect(out).not.toContain('- **OpenAI maintient son avantage**');
    expect(out).toContain('OpenAI maintient son avantage — au moindre coût');
  });
});
