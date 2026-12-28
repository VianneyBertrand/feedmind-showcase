import { NextRequest, NextResponse } from 'next/server';
import { fetchQuery, fetchMutation } from 'convex/nextjs';
import { api } from '../../../../convex/_generated/api';
import { getToken } from '@/lib/auth-server';
import { stripe, stripePriceId, type StripePlan } from '@/lib/stripe';
import { currentSubscription, planChangeSession } from '@/lib/stripe-subscription';
import { reportError } from '@/lib/report-error';
import { rateLimit } from '@/lib/rate-limit';

const isCheckoutRateLimited = rateLimit('checkout', {
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 Stripe Checkout sessions per IP/hour
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  // A button brought the reader here: a failure sends them back to the plans,
  // which say it, not to a page of JSON.
  const failed = () => NextResponse.redirect(new URL('/pricing?checkout=failed', request.url));

  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    if (isCheckoutRateLimited(ip)) {
      console.error('[checkout] Rate limited');
      return failed();
    }

    const token = await getToken();
    if (!token) {
      return NextResponse.redirect(new URL('/login', request.url));
    }

    const currentUser = await fetchQuery(api.auth.getCurrentUser, {}, { token });
    if (!currentUser) {
      return NextResponse.redirect(new URL('/login', request.url));
    }

    const plan = request.nextUrl.searchParams.get('plan') as StripePlan | null;
    if (plan !== 'pro' && plan !== 'premium') {
      return failed();
    }

    const userId = currentUser.userId;
    const userEmail = (currentUser.email as string) ?? '';
    const profile = await fetchQuery(api.users.getProfile, { userId }, { token });

    const priceId = stripePriceId(plan);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;

    let customerId = profile?.stripeCustomerId ?? undefined;

    if (customerId) {
      // Asked to Stripe rather than read from the profile: the profile is only
      // as fresh as the last webhook, and a wrong answer here bills twice.
      const { data } = await stripe.subscriptions.list({ customer: customerId });
      const current = currentSubscription(data);
      if (current) {
        const portal = await stripe.billingPortal.sessions.create(
          planChangeSession(current, priceId, appUrl)
        );
        return NextResponse.redirect(portal.url);
      }
    } else {
      const customer = await stripe.customers.create({
        email: userEmail,
        metadata: { user_id: userId },
      });
      customerId = customer.id;

      await fetchMutation(api.users.updateTier, {
        userId,
        tier: (profile?.tier as 'free' | 'pro' | 'premium') ?? 'free',
        stripeCustomerId: customerId,
        secret: process.env.INTERNAL_API_SECRET ?? '',
      });
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/?checkout=success`,
      cancel_url: `${appUrl}/?checkout=cancelled`,
      subscription_data: {
        metadata: { user_id: userId, plan },
      },
    });

    return NextResponse.redirect(session.url!);
  } catch (err) {
    console.error('[checkout]', err);
    await reportError(err, { route: 'checkout', reason: 'checkout_failed' });
    return failed();
  }
}
