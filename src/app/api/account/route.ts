import { NextResponse } from 'next/server';
import { fetchMutation, fetchQuery } from 'convex/nextjs';
import { api } from '../../../../convex/_generated/api';
import { getToken } from '@/lib/auth-server';
import { internalSecret } from '@/lib/internal-secret';
import { stripe } from '@/lib/stripe';
import { ACCOUNT_DELETED, subscriptionsToCancel } from '@/lib/stripe-subscription';
import { reportError } from '@/lib/report-error';

const ROUTE = 'account';

/** The account the page was showing when its button was pressed. */
const ACCOUNT_HEADER = 'x-account-id';

/**
 * Deletes the signed-in user's account, subscription first.
 *
 * Deletion used to be a Convex mutation called from the browser, which never
 * touched Stripe: the data went, the subscription stayed, and the card kept
 * being charged for an account that no longer existed.
 *
 * The order is the point. If Stripe cannot cancel, nothing is deleted and the
 * user can retry. Cancelling first and failing to delete leaves an account on
 * the free plan, which a retry finishes. The reverse would leave a charge with
 * no account to manage it from.
 *
 * The cancellation is immediate and not prorated: the account, and so the
 * access it paid for, ends now.
 */
export async function DELETE(request: Request): Promise<NextResponse> {
  const token = await getToken();
  if (!token) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

  let customerId: string | undefined;
  try {
    const currentUser = await fetchQuery(api.auth.getCurrentUser, {}, { token });
    if (!currentUser) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    }
    // A tab left open after a change of account still shows the first one, and
    // the cookie belongs to the second: nothing is deleted on that guess.
    if (request.headers.get(ACCOUNT_HEADER) !== currentUser.userId) {
      return NextResponse.json({ error: 'Another account is signed in' }, { status: 409 });
    }
    const profile = await fetchQuery(
      api.users.getProfile,
      { userId: currentUser.userId },
      { token }
    );
    customerId = profile?.stripeCustomerId;
  } catch (err) {
    console.error(`[${ROUTE}] profile lookup failed`, err);
    await reportError(err, { route: ROUTE, reason: 'profile_lookup_failed' });
    return NextResponse.json({ error: 'Account could not be deleted' }, { status: 500 });
  }

  if (customerId) {
    try {
      const { data } = await stripe.subscriptions.list({ customer: customerId, limit: 100 });
      for (const subscription of subscriptionsToCancel(data)) {
        await stripe.subscriptions.cancel(subscription.id, {
          cancellation_details: { comment: ACCOUNT_DELETED },
        });
      }
    } catch (err) {
      console.error(`[${ROUTE}] subscription cancellation failed`, err);
      await reportError(err, { route: ROUTE, reason: 'subscription_cancel_failed' });
      return NextResponse.json({ error: 'Account could not be deleted' }, { status: 502 });
    }
  }

  try {
    await fetchMutation(api.users.deleteAccount, { secret: internalSecret() }, { token });
  } catch (err) {
    console.error(`[${ROUTE}] deletion failed`, err);
    await reportError(err, { route: ROUTE, reason: 'deletion_failed' });
    return NextResponse.json({ error: 'Account could not be deleted' }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
