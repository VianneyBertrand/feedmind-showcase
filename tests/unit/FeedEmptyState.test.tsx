// @vitest-environment jsdom

import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

/**
 * A new account's first screen. It used to say "follow creators" to someone who
 * already did: each reason for an empty feed has its own words and its own way on.
 */

const followCreator = vi.hoisted(() => vi.fn(async () => null as object | null));
const state = vi.hoisted(() => ({
  creators: [] as object[],
  loading: false,
  verified: true,
  toastError: vi.fn(),
}));

vi.mock("@/lib/auth/context", () => ({
  useAuth: () => ({ tier: "free", user: { email: "lea@feedmind.test", emailVerified: state.verified } }),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: {} }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("convex/react", () => ({ useQuery: () => undefined }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: state.toastError } }));
vi.mock("@/hooks/useCreators", () => ({
  useCreators: () => ({
    creators: state.creators,
    loading: state.loading,
    followCreator,
    isFollowing: (id: string) => (state.creators as { channel_id: string }[]).some((c) => c.channel_id === id),
  }),
}));
vi.mock("@/lib/i18n", () => ({ useTranslation: () => ({ t: (k: string) => k, locale: "en" }) }));

import FeedEmptyState from "@/components/feed/FeedEmptyState";
import type { FeedView } from "@/hooks/useFeedView";
import { getDemoCreators } from "@/lib/config/popular-creators";

const NOW = new Date("2026-12-27T10:00:00Z");
const creator = (id: string, secondsAgo = 3600) => ({
  id,
  channel_id: id,
  channel_name: id,
  channel_thumbnail: null,
  created_at: new Date(NOW.getTime() - secondsAgo * 1000).toISOString(),
});
/** Renders, and lets the wait of a creator followed long ago end at once. */
function open(view: FeedView) {
  const page = render(<FeedEmptyState view={view} />);
  act(() => vi.advanceTimersByTime(0));
  return page;
}
const follow = () => screen.queryAllByRole("button", { name: /^feed\.follow / });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  Object.assign(state, { creators: [], loading: false, verified: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("an empty feed", () => {
  it("offers creators to someone who follows nobody", () => {
    open({ kind: "all" });
    expect(screen.getByText("feed.emptyNobody")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "feed.addCreator" })).toBeInTheDocument();
    expect(follow()).toHaveLength(3);
  });

  it("does not ask someone who follows a creator to follow creators", () => {
    state.creators = [creator("UC-a")];
    open({ kind: "all" });
    expect(screen.getByText("feed.emptyOne")).toBeInTheDocument();
    expect(screen.queryByText("feed.emptyNobody")).toBeNull();
  });

  it("waits for the first videos of a creator followed a moment ago, then says there are none", () => {
    state.creators = [creator("UC-a", 1)];
    open({ kind: "all" });
    expect(screen.getByRole("status")).toHaveTextContent("feed.fetchingVideos");
    act(() => vi.advanceTimersByTime(22_000));
    expect(screen.getByText("feed.emptyOne")).toBeInTheDocument();
  });

  it("never waits longer because the page was open before, or the clock is slow", () => {
    state.creators = [creator("UC-a")];
    const { rerender } = open({ kind: "all" });
    act(() => vi.advanceTimersByTime(300_000));
    state.creators = [creator("UC-a"), creator("UC-b", -1200)];
    rerender(<FeedEmptyState view={{ kind: "all" }} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(22_000));
    expect(screen.getByText("feed.emptyMany")).toBeInTheDocument();
  });

  it("asks for the email first when it is not confirmed", () => {
    Object.assign(state, { creators: [creator("UC-a"), creator("UC-b")], verified: false });
    open({ kind: "all" });
    expect(screen.getByText("feed.emptyMany")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "feed.confirmButton" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "feed.addCreator" })).toBeNull();
  });

  it("suggests nobody already followed, and nobody at all once the plan is full", () => {
    const [first] = getDemoCreators("en");
    state.creators = [creator(first.channel_id)];
    const { unmount } = open({ kind: "all" });
    expect(screen.queryByRole("button", { name: `feed.follow ${first.channel_name}` })).toBeNull();
    unmount();
    state.creators = [creator("UC-a"), creator("UC-b"), creator("UC-c")];
    open({ kind: "all" });
    expect(follow()).toHaveLength(0);
  });

  it("says so when following fails", async () => {
    open({ kind: "all" });
    await act(async () => fireEvent.click(follow()[0]));
    expect(followCreator).toHaveBeenCalledOnce();
    expect(state.toastError).toHaveBeenCalledWith("errors.follow");
  });

  it("names the creator, or says they are not followed", () => {
    state.creators = [creator("UC-a")];
    const { unmount } = open({ kind: "creator", channelId: "UC-a" });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("UC-a");
    expect(screen.getByRole("link", { name: "feed.openChannel" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/channel/UC-a"
    );
    unmount();
    open({ kind: "creator", channelId: "UC-gone" });
    expect(screen.getByText("feed.emptyNotFollowed")).toBeInTheDocument();
  });
});
