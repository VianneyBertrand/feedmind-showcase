// @vitest-environment jsdom

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FeedVideo } from "@/hooks/useFeed";

/**
 * The first component test in this repo.
 *
 * Until now `vitest.config.ts` ran in a node environment and its `include` glob
 * stopped at `.ts`, so nothing under `src/components/` could be rendered at
 * all — in a product whose value is its interface. This file exists as much to
 * hold that door open as to cover the tile.
 *
 * `FeedVideoCardVisual` is the cheapest place to start: its own docblock
 * promises "no hooks beyond i18n, no data fetching, no dialogs", so i18n is the
 * only thing to stub. That promise is now enforced rather than asserted — if
 * someone adds a data hook, this test stops compiling.
 */

vi.mock("@/lib/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    locale: "fr",
  }),
}));

import FeedVideoCardVisual from "@/components/feed/FeedVideoCardVisual";

function makeVideo(overrides: Partial<FeedVideo> = {}): FeedVideo {
  return {
    id: "1",
    channel_id: "ch-1",
    video_id: "vid-1",
    title: "Le RISC-V expliqué",
    published_at: "2026-07-10T10:00:00+00:00",
    thumbnail_url: null,
    type: null,
    channel_name: "Underscore_",
    channel_thumbnail: null,
    tag_name: "Tech",
    status: "new",
    is_favorite: false,
    takeaway: null,
    reading_minutes: null,
    duration_seconds: null,
    summary_state: "processing",
    ...overrides,
  };
}

describe("FeedVideoCardVisual — summary state", () => {
  it("shows the takeaway when the summary is ready", () => {
    render(
      <FeedVideoCardVisual
        video={makeVideo({ summary_state: "ready", takeaway: "Le coût aurait doublé." })}
      />
    );

    expect(screen.getAllByText("Le coût aurait doublé.").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("feed.summaryProcessing")).toHaveLength(0);
  });

  it("shows the processing state while the summary is being generated", () => {
    render(<FeedVideoCardVisual video={makeVideo({ summary_state: "processing" })} />);

    expect(screen.getAllByText("feed.summaryProcessing").length).toBeGreaterThan(0);
  });

  it("says what it waits for when the account has not confirmed its email", () => {
    render(<FeedVideoCardVisual video={makeVideo({ summary_state: "processing" })} needsEmailCheck />);

    expect(screen.getByText("feed.summaryNeedsEmail")).toBeTruthy();
    expect(screen.queryByText("feed.summaryProcessing")).toBeNull();
  });

  it("shows the unavailable state when summarization failed", () => {
    render(<FeedVideoCardVisual video={makeVideo({ summary_state: "failed" })} />);

    expect(screen.getAllByText("feed.summaryUnavailable").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("feed.summaryProcessing")).toHaveLength(0);
  });

  it("falls back to processing when state is ready but no takeaway arrived", () => {
    // `ready` without a takeaway is reachable: deriveSummaryState only knows
    // the video's summarizeStatus, and the cached row can still be missing.
    // Rendering an empty paragraph would read as a broken tile.
    render(
      <FeedVideoCardVisual
        video={makeVideo({ summary_state: "ready", takeaway: null })}
      />
    );

    expect(screen.getAllByText("feed.summaryProcessing").length).toBeGreaterThan(0);
  });
});

describe("FeedVideoCardVisual — tile content", () => {
  it("renders the title and the creator", () => {
    render(<FeedVideoCardVisual video={makeVideo()} />);

    expect(screen.getAllByText("Le RISC-V expliqué").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Underscore_").length).toBeGreaterThan(0);
  });

  it("draws the reading time to the scale of the video", () => {
    const { container } = render(
      <FeedVideoCardVisual
        video={makeVideo({ reading_minutes: 2, duration_seconds: 2000 })}
        onPlay={vi.fn()}
      />
    );
    // 120 s of reading out of 2000 s of video.
    expect(container.querySelector<HTMLElement>("[style]")!.style.width).toBe("6%");
    expect(container.textContent).toContain("33\u00a0min");
  });

  it("invents neither a bar nor a length when YouTube gave none", () => {
    const { container } = render(
      <FeedVideoCardVisual
        video={makeVideo({ reading_minutes: 2, duration_seconds: null })}
        onPlay={vi.fn()}
      />
    );
    expect(screen.getByText("feed.readTime")).toBeTruthy();
    expect(container.querySelector("[style]")).toBeNull();
    expect(container.textContent).not.toMatch(/\d+\u00a0min/);
  });
});

describe("FeedVideoCardVisual — controls", () => {
  it("opens from a button named after the video, next to the play button", async () => {
    const onOpen = vi.fn();
    const onPlay = vi.fn();
    const onClick = vi.fn();
    const { container } = render(
      <FeedVideoCardVisual
        video={makeVideo()}
        onOpen={onOpen}
        onPlay={onPlay}
        onClick={onClick}
      />
    );

    // jsdom applies no media query: the desktop and mobile layouts both render.
    const [title] = screen.getAllByRole("button", { name: "Le RISC-V expliqué" });
    title.focus();
    await userEvent.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getAllByRole("button", { name: "feed.playVideo" })[0]);
    expect(onPlay).toHaveBeenCalledTimes(1);

    // Neither reaches the tile's own click handler: one action, not two.
    expect(onClick).not.toHaveBeenCalled();
    expect(container.querySelector('[role="button"] button, button button')).toBeNull();
  });
});
