import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Without an email key, a login link is only ever written in the log of a local copy. */

process.env.SITE_URL = "http://localhost:3000"; // read by convex/auth.ts at load
const { sendLinkEmail, isLocalSite } = await import("../../convex/auth");

const LINK = "https://site/magic-link/verify?token=abc";
const send = () => sendLinkEmail("Magic Link", "me@example.com", LINK, { subject: "s", html: "h" });
let logged: string[];

beforeEach(() => {
  logged = [];
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => void logged.push(args.join(" ")));
  }
  vi.stubEnv("RESEND_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendLinkEmail without a key", () => {
  it("writes the link on a local copy", async () => {
    vi.stubEnv("SITE_URL", "http://localhost:3310");
    await send();
    expect(logged.join()).toContain(`[Magic Link] me@example.com: ${LINK}`);
  });

  it.each(["https://feedmind.app", "http://localhost.evil.com", ""])("fails on %j, and logs neither link nor address", async (url) => {
    vi.stubEnv("SITE_URL", url);
    await expect(send()).rejects.toThrow("could not be sent");
    expect(logged.join()).toContain("RESEND_API_KEY");
    expect(logged.join()).not.toMatch(/token|me@example/);
  });
});

it("isLocalSite", () => {
  for (const url of ["http://localhost:3000", "http://127.0.0.1:3310/"]) expect(isLocalSite(url)).toBe(true);
  for (const url of [undefined, "https://www.feedmind.app", "http://localhost:3000@evil.com"]) expect(isLocalSite(url)).toBe(false);
});
