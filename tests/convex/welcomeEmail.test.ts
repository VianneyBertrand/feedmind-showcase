import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { components, internal } from "../../convex/_generated/api";
import { t as emailTexts } from "../../emails/i18n";
import { signUp, testDatabase } from "./signIn";

/** The welcome email once said "your account is ready" to someone who still had to confirm their address. */

const sent = vi.fn();

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent(JSON.parse(init.body as string));
    return new Response("{}");
  });
});

afterEach(() => {
  sent.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendWelcomeEmail", () => {
  it.each([
    { emailVerified: false, asks: true },
    { emailVerified: true, asks: false },
  ])("asks to confirm the address only when it is not checked (%j)", async ({ emailVerified, asks }) => {
    const db = testDatabase();
    const userId = await signUp(db, "new@example.com");
    await db.run((ctx) =>
      ctx.runMutation(components.betterAuth.adapter.updateOne, {
        input: { model: "user", where: [{ field: "_id", value: userId }], update: { emailVerified } },
      } as never)
    );

    await db.action(internal.email.sendWelcomeEmail, { userId });

    expect(sent).toHaveBeenCalledTimes(1);
    const { to, html } = sent.mock.calls[0][0];
    expect(to).toEqual(["new@example.com"]);
    expect(html).toContain(emailTexts.en.welcome.cta);
    expect(html.includes(emailTexts.en.welcome.confirmStep)).toBe(asks);
  }, 20_000); // the first run loads the email templates, slow on a busy machine
});
