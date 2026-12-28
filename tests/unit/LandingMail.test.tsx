// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/**
 * The landing's mail section has one job: make it plain that a click in the
 * mail opens a full summary page. So the page is on screen before any click,
 * and each button opens its own video.
 */

vi.mock("@/lib/i18n/context", async () => {
  const { translations } = await vi.importActual<typeof import("@/lib/i18n/translations")>(
    "@/lib/i18n/translations"
  );
  return {
    useTranslation: () => ({
      locale: "fr",
      t: (key: string, params?: Record<string, string | number>) =>
        (key.split(".").reduce<unknown>(
          (node, part) => (node as Record<string, unknown>)?.[part],
          translations.fr
        ) as string).replace(/\{\{(\w+)\}\}/g, (_, k) => String(params?.[k])),
    }),
  };
});

import MorningMail from "@/components/landing/sections/MorningMail";
import { getLandingShot } from "@/components/landing/landing-fixtures";
import { outlineOf } from "@/lib/summary/outline";

const page = () => document.getElementById("landing-summary-page")!;
const shot = getLandingShot("fr");
const [first, second] = shot.videos.slice(1, 3);
const plain = (s: string) => s.replace(/\u00a0/g, " ");

describe("landing mail", () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
  });

  it("shows a summary page, with its address, before any click", () => {
    render(<MorningMail />);
    expect(page().textContent).toContain("feedmind.app/summary/");
    expect(plain(within(page()).getByRole("heading").textContent!)).toBe(second.title);
  });

  it("opens the page of the video whose button is pressed", async () => {
    render(<MorningMail />);
    const buttons = screen.getAllByRole("button", { name: "Lire le résumé complet" });
    expect(buttons).toHaveLength(2);

    await userEvent.click(buttons[0]);
    expect(plain(within(page()).getByRole("heading").textContent!)).toBe(first.title);
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
    expect(buttons[1]).toHaveAttribute("aria-pressed", "false");
  });

  it("gives every key point on demand", async () => {
    render(<MorningMail />);
    const total = outlineOf(shot.summaries[second.video_id].content).points.length;
    await userEvent.click(within(page()).getByRole("button", { name: /autres points/ }));
    expect(within(page()).getAllByRole("listitem")).toHaveLength(total);
  });
});

describe("landing fixtures", () => {
  it.each(["fr", "en"] as const)("every video has a length, an intro and key points (%s)", (lang) => {
    const { videos, summaries } = getLandingShot(lang);
    expect(videos).toHaveLength(5);
    for (const v of videos) {
      const { intro, points } = outlineOf(summaries[v.video_id].content);
      expect(v.duration_seconds).toBeGreaterThan(60);
      expect(v.channel_name).not.toBe("");
      expect(intro.length).toBeGreaterThan(20);
      expect(points.length).toBeGreaterThan(4);
    }
  });
});
