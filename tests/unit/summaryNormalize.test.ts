import { describe, it, expect } from "vitest";
import { normalizeBulletDescription } from "../../src/lib/summary/normalize";
import { preprocessMarkdown } from "../../src/lib/markdown/utils";
import { parseSummaryContent } from "../../src/lib/export/parseContent";

/**
 * One summary, several surfaces.
 *
 * The screen and the exports each carried their own bullet normalizer, and the
 * export's comment claimed to "mirror" the screen's. It didn't. The test that
 * matters here is not what either one returns in isolation — it is that they
 * return the *same thing*, because a summary that reads differently in the PDF
 * than on screen is a bug no one reports and everyone notices.
 */

describe("normalizeBulletDescription", () => {
  it("capitalizes and terminates a bare fragment", () => {
    expect(normalizeBulletDescription("le coût a doublé")).toBe("Le coût a doublé.");
  });

  it("leaves existing terminal punctuation alone", () => {
    expect(normalizeBulletDescription("vraiment ?")).toBe("Vraiment ?");
    expect(normalizeBulletDescription("il insiste !")).toBe("Il insiste !");
    expect(normalizeBulletDescription("Déjà ponctué.")).toBe("Déjà ponctué.");
  });

  it("treats an ellipsis as terminal punctuation", () => {
    // The divergence: the screen copy did not list `…`, so it appended a period
    // and rendered "Il cite sa facture…." while the PDF rendered it correctly.
    // `…` is one character (U+2026), which is why the "collapse doubled dots"
    // pass downstream never caught it either.
    expect(normalizeBulletDescription("il cite sa facture…")).toBe("Il cite sa facture…");
  });

  it("still terminates an ASCII three-dot ending", () => {
    expect(normalizeBulletDescription("à suivre...")).toBe("À suivre...");
  });
});

describe("the screen and the exports agree", () => {
  const BULLET =
    "- **Le coût a doublé** — il cite sa facture mensuelle passée de 90 à 190 euros…";

  it("normalizes the same bullet description identically", () => {
    const onScreen = preprocessMarkdown(BULLET);
    const { bullets } = parseSummaryContent(BULLET);

    expect(bullets).toHaveLength(1);
    const exported = bullets[0]!.description;

    // The screen keeps markdown structure, so compare the sentence itself.
    expect(onScreen).toContain(exported);
    expect(exported).toBe(
      "Il cite sa facture mensuelle passée de 90 à 190 euros…"
    );
    expect(onScreen).not.toContain("….");
  });
});
