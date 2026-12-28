// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConvexError } from "convex/values";
import { getFunctionName } from "convex/server";
import { ALREADY_FOLLOWING } from "../../convex/lib/errors";

/**
 * First screen of every new account. From 2026-03-15 to 2026-12-20 it read
 * `name` / `thumbnail` while the search returns `channelTitle` /
 * `thumbnailUrl`: the rows were blank, and following one was refused by the
 * backend for lack of a name.
 */

const { calls, push, toastError } = vi.hoisted(() => ({
  calls: {} as Record<string, ReturnType<typeof vi.fn>>,
  push: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: toastError } }));

vi.mock("next/navigation", () => {
  const router = { push };
  return { useRouter: () => router };
});
vi.mock("@/lib/auth/context", () => ({ useAuth: () => ({ isGuest: false, loading: false }) }));
vi.mock("@/lib/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("convex/react", () => {
  const hook = (ref: never) => calls[getFunctionName(ref)];
  return { useMutation: hook, useAction: hook };
});

import OnboardingPage from "@/app/onboarding/page";

async function pickFireshipAndSubmit() {
  const user = userEvent.setup();
  render(<OnboardingPage />);
  await user.type(screen.getByPlaceholderText("onboarding.searchPlaceholder"), "fire");
  await user.click(await screen.findByText("Fireship", undefined, { timeout: 2000 }));
  await user.click(screen.getByText("onboarding.continue"));
  await user.click(screen.getByText("onboarding.submit"));
}

describe("onboarding", () => {
  beforeEach(() => {
    push.mockReset();
    toastError.mockReset();
    for (const name of ["creators:follow", "creators:fetchNewCreatorVideos", "digest:setPreferences", "users:completeOnboarding"]) {
      calls[name] = vi.fn().mockResolvedValue(undefined);
    }
    // The exact shape `convex/creators.search` returns.
    calls["creators:search"] = vi.fn().mockResolvedValue({
      channels: [{ channelId: "UC1", channelTitle: "Fireship", description: "", thumbnailUrl: "https://yt3.ggpht.com/a" }],
      cached: false,
    });
  });

  it("shows the channel's name, and follows it with the words that found it", async () => {
    await pickFireshipAndSubmit();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(calls["creators:follow"]).toHaveBeenCalledWith({ channelId: "UC1", search: "fire" });
  });

  it("goes through when the creator was already followed", async () => {
    calls["creators:follow"].mockRejectedValue(new ConvexError(ALREADY_FOLLOWING));
    await pickFireshipAndSubmit();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(screen.queryByText("onboarding.error")).toBeNull();
  });

  it("still stops on any other failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    calls["creators:follow"].mockRejectedValue(new Error("network"));
    await pickFireshipAndSubmit();

    expect(await screen.findByText("onboarding.error")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("says so when skipping fails, and stays on the page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    calls["users:completeOnboarding"].mockRejectedValue(new Error("network"));
    render(<OnboardingPage />);
    await userEvent.click(screen.getByText("onboarding.skip"));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("errors.save"));
    expect(push).not.toHaveBeenCalled();
  });

  it("says so when the search fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    calls["creators:search"].mockRejectedValue(new Error("quota"));
    render(<OnboardingPage />);
    await userEvent.type(screen.getByPlaceholderText("onboarding.searchPlaceholder"), "fire");

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("errors.search"), { timeout: 2000 });
  });

  it("says so when a search finds nothing", async () => {
    calls["creators:search"].mockResolvedValue({ channels: [], cached: false });
    render(<OnboardingPage />);
    await userEvent.type(screen.getByPlaceholderText("onboarding.searchPlaceholder"), "zzzz");

    expect(await screen.findByRole("heading", { name: "feed.noChannelsFound" }, { timeout: 2000 })).toBeTruthy();
  });

  it("keeps the keyboard in place: the search after a choice, the title after a step", async () => {
    const user = userEvent.setup();
    render(<OnboardingPage />);
    const field = screen.getByPlaceholderText("onboarding.searchPlaceholder");
    await user.type(field, "fire");
    await user.click(await screen.findByText("Fireship", undefined, { timeout: 2000 }));
    expect(document.activeElement).toBe(field);

    await user.click(screen.getByText("onboarding.continue"));
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });

  it("says when there is no network", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<OnboardingPage />);

    expect(screen.getByText("errors.offline")).toBeTruthy();
    vi.restoreAllMocks();
  });
});
