// @vitest-environment jsdom

import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

/**
 * The feed shows one view at a time, read from the address. Creator and
 * favorites used to be two states that combined, so the page could say
 * "No favorites yet" beside a chip counting some.
 */

const address = vi.hoisted(() => ({ search: "" }));
const useFeed = vi.hoisted(() =>
  vi.fn(() => ({
    videos: [],
    loading: false,
    hasMore: false,
    loadMore: vi.fn(),
    performAction: vi.fn(),
  }))
);

vi.mock('@/lib/auth/context', () => ({ useAuth: () => ({ user: { emailVerified: true } }) }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(address.search),
}));
vi.mock("@/hooks/useFeed", () => ({ useFeed }));
vi.mock("@/hooks/useCreators", () => ({ useCreators: () => ({ creators: [] }) }));
vi.mock("@/hooks/useSemanticSearch", () => ({
  useSemanticSearch: () => ({ active: false, results: [], query: "", setQuery: vi.fn(), clear: vi.fn() }),
}));
vi.mock("@/lib/i18n", () => ({ useTranslation: () => ({ t: (k: string) => k, locale: "en" }) }));
vi.mock("@/components/feed/FeedEmptyState", () => ({ default: () => null }));

import AuthFeedClient from "@/components/feed/AuthFeedClient";
import { feedHref, type FeedView } from "@/hooks/useFeedView";

globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver;

function open(href: string) {
  address.search = new URL(href, "https://feedmind.test").search;
  return render(<AuthFeedClient />).container;
}

describe("feed views", () => {
  it.each<[FeedView, { creatorFilter: string | null; favoritesOnly: boolean }]>([
    [{ kind: "all" }, { creatorFilter: null, favoritesOnly: false }],
    [{ kind: "favorites" }, { creatorFilter: null, favoritesOnly: true }],
    [{ kind: "creator", channelId: "UC-a_b" }, { creatorFilter: "UC-a_b", favoritesOnly: false }],
  ])("$kind asks for its own videos", (view, expected) => {
    open(feedHref(view));
    expect(useFeed).toHaveBeenLastCalledWith(expected);
  });

  it("never combines a creator with the favorites", () => {
    open("/?creator=UC-a&view=favorites");
    expect(useFeed).toHaveBeenLastCalledWith({ creatorFilter: "UC-a", favoritesOnly: false });
  });

  it("opens the search on its own view", () => {
    expect(open(feedHref({ kind: "search" })).querySelector("input")).toBeInTheDocument();
  });

  it("keeps the demo inside the demo", () => {
    expect(feedHref({ kind: "all" }, "/demo")).toBe("/demo");
    expect(feedHref({ kind: "creator", channelId: "UC-a" }, "/demo")).toBe("/demo?creator=UC-a");
  });
});
