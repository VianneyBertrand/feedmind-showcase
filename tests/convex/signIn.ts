import { convexTest } from "convex-test";
import { register } from "@convex-dev/better-auth/test";
import { components } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

/** A test database with the Better Auth component, as on a real deployment. */
export function testDatabase() {
  const t = convexTest(schema, modules);
  register(t);
  return t;
}

/** What Better Auth stores for someone who signed up, returns their user id. */
export async function signUp(t: ReturnType<typeof convexTest>, email: string): Promise<string> {
  const now = Date.now();
  const dates = { createdAt: now, updatedAt: now };
  return t.run(async (ctx) => {
    const create = (input: unknown) =>
      ctx.runMutation(components.betterAuth.adapter.create, { input } as never);
    const user = (await create({
      model: "user",
      data: { name: "Someone", email, emailVerified: true, ...dates },
    })) as { _id: string };
    await create({
      model: "account",
      data: { accountId: user._id, providerId: "credential", userId: user._id, password: "hash", ...dates },
    });
    await create({
      model: "account",
      data: { accountId: `google-${email}`, providerId: "google", userId: user._id, accessToken: "token", ...dates },
    });
    for (const device of ["phone", "computer"]) {
      await create({
        model: "session",
        data: { token: `${email}-${device}`, userId: user._id, expiresAt: now + 60_000, ...dates },
      });
    }
    await create({
      model: "verification",
      data: {
        identifier: `link-${email}`,
        // As typed in the form: the address is not lowercased here.
        value: JSON.stringify({ type: "magic-link", email: email.toUpperCase() }),
        expiresAt: now + 60_000,
        ...dates,
      },
    });
    return user._id;
  });
}
