// @vitest-environment jsdom

import { describe, it, expect, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

/** From the empty favorites back to a full feed, the page said the feed was empty. */

type Result = { videos: object[]; nextCursor: null; hasMore: boolean } | undefined;
const answers = vi.hoisted(() => ({ favorites: undefined as Result, all: undefined as Result }));
const server = vi.hoisted(() => ({ query: vi.fn(), setAction: vi.fn() }));
const toastError = vi.hoisted(() => vi.fn());

vi.mock("convex/react", () => ({
  useQuery: (_query: unknown, args: { favoritesOnly?: boolean }) => (args.favoritesOnly ? answers.favorites : answers.all),
  useConvex: () => server,
  useMutation: () => server.setAction,
}));
vi.mock("sonner", () => ({ toast: { error: toastError } }));
vi.mock("@/lib/i18n", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { useFeed } from "@/hooks/useFeed";

const answer = (...ids: string[]): Result => ({ videos: ids.map((videoId) => ({ videoId })), nextCursor: null, hasMore: false });

describe("useFeed", () => {
  it("is loading until the view on screen has answered", () => {
    answers.favorites = answer();
    const seen: [boolean, number][] = [];
    const { result, rerender } = renderHook(
      ({ favoritesOnly }) => {
        const feed = useFeed({ creatorFilter: null, favoritesOnly });
        seen.push([feed.loading, feed.videos.length]);
        return feed;
      },
      { initialProps: { favoritesOnly: true } }
    );
    expect(result.current.loading).toBe(false);

    seen.length = 0;
    rerender({ favoritesOnly: false });
    expect(result.current.loading).toBe(true);
    answers.all = answer("a");
    rerender({ favoritesOnly: false });
    expect(result.current.loading).toBe(false);
    expect(result.current.videos).toHaveLength(1);
    expect(seen).not.toContainEqual([false, 0]);
  });

  it("says so when a favorite is not saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.setAction.mockRejectedValueOnce(new Error("network"));
    const { result } = renderHook(() => useFeed({ creatorFilter: null, favoritesOnly: false }));

    await act(async () => expect(await result.current.performAction("a", "favorite")).toBe(false));
    expect(toastError).toHaveBeenCalledWith("errors.feedAction");
  });

  it("says so when the next page fails, and keeps what is on screen", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    answers.all = { videos: [{ videoId: "a" }], nextCursor: "page-2" as unknown as null, hasMore: true };
    server.query.mockRejectedValueOnce(new Error("network"));
    const { result } = renderHook(() => useFeed({ creatorFilter: null, favoritesOnly: false }));

    await act(() => result.current.loadMore());
    expect(toastError).toHaveBeenCalledWith("errors.loadMore");
    expect(result.current.videos).toHaveLength(1);
    expect(result.current.hasMore).toBe(true);
  });
});
