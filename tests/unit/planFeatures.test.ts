import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { PLAN_FEATURES } from "@/lib/config/plans";
import { translations } from "@/lib/i18n/translations";

/**
 * The plan comparison, shown on `/pricing`.
 *
 * Decision (2026-10-01): it sold « Langue du résumé » on the paid plans — a
 * setting with no screen and no effect — and never mentioned the daily
 * digest, the product's headline promise. The row went, the digest row came
 * in, and the page reads one list.
 */

const TIERS = ["free", "pro", "premium"] as const;
const LOCALES = ["fr", "en"] as const;
const PLANS_PAGE = readFileSync(resolve(__dirname, "../..", "src/app/pricing/page.tsx"), "utf8");

const label = (locale: (typeof LOCALES)[number], row: string, tier: string) =>
  (translations[locale].upgrade.features as Record<string, Record<string, string>>)[row]?.[tier];

describe("plan comparison", () => {
  it("has a label for every row, in every plan, in both languages", () => {
    for (const locale of LOCALES)
      for (const row of PLAN_FEATURES)
        for (const tier of TIERS) expect(label(locale, row, tier), `${locale}.${row}.${tier}`).toBeTruthy();
  });

  it("no longer sells a summary-language setting", () => {
    for (const locale of LOCALES)
      for (const row of PLAN_FEATURES)
        for (const tier of TIERS)
          expect(label(locale, row, tier)).not.toMatch(/langue|language/i);
    expect(PLAN_FEATURES).not.toContain("settings");
  });

  it("states the daily digest, identically in every plan", () => {
    expect(PLAN_FEATURES).toContain("digest");
    for (const locale of LOCALES) {
      const labels = TIERS.map((tier) => label(locale, "digest", tier));
      expect(new Set(labels).size).toBe(1);
    }
  });

  it("is read from the shared list by the plans page", () => {
    expect(PLANS_PAGE).toContain("PLAN_FEATURES");
    expect(PLANS_PAGE).not.toMatch(/const FEATURES\s*=/);
  });
});

describe("plan prices", () => {
  /**
   * Checkout knows one Stripe price per paid tier (`STRIPE_PRICE_PRO`,
   * `STRIPE_PRICE_PREMIUM`). The upgrade window had a « Annuel -25 % » toggle
   * showing 5,99 / 12,99 € that led to that same price. Decision (2026-10-01):
   * no billing period is shown that checkout cannot charge.
   */
  it("shows no annual price, since checkout has none", () => {
    expect(PLANS_PAGE).not.toMatch(/priceAnnual|setBilling|upgrade\.annual/);
    for (const locale of LOCALES) {
      const upgrade = translations[locale].upgrade as Record<string, unknown>;
      expect(upgrade).not.toHaveProperty("annual");
      expect(upgrade.pro).not.toHaveProperty("priceAnnual");
      expect(upgrade.premium).not.toHaveProperty("priceAnnual");
    }
  });
});
