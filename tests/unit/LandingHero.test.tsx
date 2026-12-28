// @vitest-environment jsdom

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

/**
 * The line under the hero buttons.
 *
 * The page says « Essayer gratuitement » and has to say what that covers.
 * Decision (2026-10-01): right under the buttons — free, how many
 * creators, no card. The count is read from FREE_MAX_CREATORS, so the landing
 * cannot advertise a number the product does not apply.
 */

const locale = vi.hoisted(() => ({ current: "fr" as "fr" | "en" }));

vi.mock("@/lib/i18n/context", async () => {
  const { translations } = await vi.importActual<
    typeof import("@/lib/i18n/translations")
  >("@/lib/i18n/translations");
  return {
    useTranslation: () => ({
      locale: locale.current,
      t: (key: string, params?: Record<string, string | number>) => {
        const text = key.split(".").reduce<unknown>(
          (node, part) => (node as Record<string, unknown>)?.[part],
          translations[locale.current]
        ) as string;
        return text.replace(/\{\{(\w+)\}\}/g, (_, k) => String(params?.[k]));
      },
    }),
  };
});

vi.mock("next/image", () => ({ default: () => null }));

import Hero from "@/components/landing/sections/Hero";
import { FREE_MAX_CREATORS } from "@/lib/config/popular-creators";

describe("landing hero — what « free » covers", () => {
  it.each([
    ["fr", `Gratuit pour ${FREE_MAX_CREATORS} créateurs, sans carte bancaire.`],
    ["en", `Free for ${FREE_MAX_CREATORS} creators, no credit card.`],
  ] as const)("states it under the buttons, with the real creator limit (%s)", (lang, line) => {
    locale.current = lang;
    render(<Hero />);

    const note = screen.getByText(line);
    const buttons = screen.getAllByRole("link");
    // Below both calls to action, not between them.
    buttons.forEach((b) =>
      expect(b.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    );
    locale.current = "fr";
  });
});
