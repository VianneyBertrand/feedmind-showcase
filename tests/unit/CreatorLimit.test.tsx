// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/**
 * The creators page applies the limit of the user's own plan.
 *
 * It only knew the free one: a Pro user at 20 clicked "Follow", the server
 * refused, and nothing was said. A Pro user is not sent to the plans, which are
 * written for someone on the free one.
 */

const state = vi.hoisted(() => ({ tier: "pro", followed: 20 }));
const followCreator = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/useChannelSearch", () => ({
  useChannelSearch: () => ({
    channels: [{ channelId: "new", channelTitle: "New channel", thumbnailUrl: "", subscriberCount: "10" }],
    isSearching: false,
    error: null,
    search: vi.fn(),
    clearResults: vi.fn(),
  }),
}));
vi.mock("@/hooks/useCreators", () => ({
  useCreators: () => ({
    creators: Array.from({ length: state.followed }, (_, i) => ({
      id: `${i}`,
      channel_id: `ch-${i}`,
      channel_name: `Creator ${i}`,
      is_popular: false,
    })),
    followCreator,
    unfollowCreator: vi.fn(),
    isFollowing: () => false,
  }),
}));
vi.mock("@/lib/auth/context", () => ({ useAuth: () => ({ tier: state.tier, isGuest: false }) }));
vi.mock("@/lib/i18n", () => ({
  useTranslation: () => ({
    t: (k: string, p?: { count?: number }) => (p?.count === undefined ? k : `${k}:${p.count}`),
    locale: "en",
  }),
}));
vi.mock("convex/react", () => ({ useQuery: () => ({}) }));
vi.mock("../../convex/_generated/api", () => ({ api: { creators: { stats: "stats" } } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/creators" }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

import CreatorManager from "@/components/creators/CreatorManager";

async function followFrom() {
  const user = userEvent.setup();
  render(<CreatorManager />);
  await user.type(screen.getByPlaceholderText("feed.searchPlaceholder"), "new");
  await user.click(screen.getByRole("button", { name: "feed.follow New channel" }));
}

beforeEach(() => {
  followCreator.mockReset().mockResolvedValue(null);
  toastError.mockReset();
  push.mockReset();
});

describe("creator limit", () => {
  it("tells a Pro user at 20, without sending them to the plans", async () => {
    Object.assign(state, { tier: "pro", followed: 20 });
    await followFrom();
    expect(followCreator).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith("creators.limitReached:20");
    expect(push).not.toHaveBeenCalled();
  });

  it("sends a free user at 3 to the plans", async () => {
    Object.assign(state, { tier: "free", followed: 3 });
    await followFrom();
    expect(followCreator).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/pricing?reason=creators");
  });

  it("says so when the server refuses the follow", async () => {
    Object.assign(state, { tier: "pro", followed: 19 });
    followCreator.mockResolvedValue(false);
    await followFrom();
    expect(toastError).toHaveBeenCalledWith("errors.follow");
  });

  it("lets a Pro user at 19 follow", async () => {
    Object.assign(state, { tier: "pro", followed: 19 });
    await followFrom();
    expect(followCreator).toHaveBeenCalledTimes(1);
  });
});
