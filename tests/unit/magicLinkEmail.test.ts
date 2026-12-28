import { describe, it, expect } from "vitest";
import { MAGIC_LINK_MINUTES, magicLinkEmail } from "../../emails/magic-link";

/**
 * The login email used to be English-only, whatever language the visitor was
 * using, and promised a 15-minute link that Better Auth expired after 5.
 */

const URL = "https://feedmind.app/api/auth/magic-link/verify?token=abc";

describe("magicLinkEmail", () => {
  it("writes French for a visitor on the French site", () => {
    const { subject, html, locale } = magicLinkEmail(URL, "fr");

    expect(locale).toBe("fr");
    expect(subject).toBe("Ton lien de connexion FeedMind");
    expect(html).toContain("Se connecter à FeedMind");
    expect(html).toContain(`expire dans ${MAGIC_LINK_MINUTES} minutes`);
  });

  it("writes English for a visitor on the English site", () => {
    const { subject, html } = magicLinkEmail(URL, "en");

    expect(subject).toBe("Your FeedMind login link");
    expect(html).toContain("Sign in to FeedMind");
    expect(html).toContain(`expires in ${MAGIC_LINK_MINUTES} minutes`);
  });

  it.each([undefined, "de", 42, { locale: "fr" }])(
    "falls back to English for %j, since the value comes from the caller",
    (value) => {
      expect(magicLinkEmail(URL, value).locale).toBe("en");
    }
  );

  it("links the button to the URL Better Auth generated", () => {
    expect(magicLinkEmail(URL, "fr").html).toContain(`href="${URL}"`);
  });

  it("keeps the subject free of the em dash the old one carried", () => {
    for (const lang of ["fr", "en"]) {
      expect(magicLinkEmail(URL, lang).subject).not.toContain("—");
    }
  });
});
