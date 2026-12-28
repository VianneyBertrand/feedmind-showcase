import { components, internal } from "../_generated/api";
import type { MutationCtx } from "../_generated/server";

const PAGE_SIZE = 100;

async function findSignInRecord(
  ctx: MutationCtx,
  userId: string
): Promise<{ email: string } | null> {
  return ctx.runQuery(components.betterAuth.adapter.findOne, {
    model: "user",
    where: [{ field: "_id", value: userId }],
  });
}

/**
 * False once the account is deleted. The token a browser holds stays valid for
 * a few minutes after that, so being signed in is not proof that it exists.
 */
export async function hasSignInRecord(ctx: MutationCtx, userId: string): Promise<boolean> {
  return (await findSignInRecord(ctx, userId)) !== null;
}

/**
 * Erases what Better Auth keeps about a user, in its own component tables: the
 * password and Google tokens (`account`), every open session, and the name and
 * email address (`user`). Runs inside the caller's transaction: if any part
 * fails, nothing is deleted. The unused login links go right after it.
 */
export async function deleteSignInRecord(ctx: MutationCtx, userId: string): Promise<void> {
  const { adapter } = components.betterAuth;
  const user = await findSignInRecord(ctx, userId);

  for (const model of ["session", "account"] as const) {
    let cursor: string | null = null;
    let isDone = false;
    while (!isDone) {
      const page: { isDone: boolean; continueCursor: string } = await ctx.runMutation(
        adapter.deleteMany,
        {
          input: { model, where: [{ field: "userId", value: userId }] },
          paginationOpts: { numItems: PAGE_SIZE, cursor },
        }
      );
      ({ isDone, continueCursor: cursor } = page);
    }
  }

  if (user) {
    await ctx.scheduler.runAfter(0, internal.users.deleteLoginLinks, {
      email: user.email,
      cursor: null,
    });
  }
  await ctx.runMutation(adapter.deleteOne, {
    input: { model: "user", where: [{ field: "_id", value: userId }] },
  });
}

/**
 * Erases one page of the login links asked for with this address and not used.
 * Returns where the next page starts, or null after the last one.
 *
 * A link has no user id, only the address inside its JSON value, as it was
 * typed: hence the read of the table and the comparison without case. Anyone
 * can add rows by asking for links, so this stays out of the deletion's own
 * transaction, which a long table would make fail.
 */
export async function deleteLoginLinksPage(
  ctx: MutationCtx,
  email: string,
  cursor: string | null
): Promise<string | null> {
  const { adapter } = components.betterAuth;
  const address = JSON.stringify(email).toLowerCase();
  const result: {
    page: { _id: string; value: string }[];
    isDone: boolean;
    continueCursor: string;
  } = await ctx.runQuery(adapter.findMany, {
    model: "verification",
    paginationOpts: { numItems: PAGE_SIZE, cursor },
  });
  for (const link of result.page) {
    if (!link.value.toLowerCase().includes(address)) continue;
    await ctx.runMutation(adapter.deleteOne, {
      input: { model: "verification", where: [{ field: "_id", value: link._id }] },
    });
  }
  return result.isDone ? null : result.continueCursor;
}
