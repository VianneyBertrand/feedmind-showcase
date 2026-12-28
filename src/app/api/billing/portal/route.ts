import { NextRequest, NextResponse } from 'next/server';
import { fetchQuery } from 'convex/nextjs';
import { api } from '../../../../../convex/_generated/api';
import { getToken } from '@/lib/auth-server';
import { stripe } from '@/lib/stripe';
import { reportError } from '@/lib/report-error';
import { rateLimit } from '@/lib/rate-limit';

const isPortalRateLimited = rateLimit('billing-portal', {
  windowMs: 60 * 60 * 1000,
  max: 20,
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  // A link brought the reader here: a failure sends them back to the settings,
  // which say it, not to a page of JSON.
  const failed = () => NextResponse.redirect(new URL('/profile?billing=failed', request.url));

  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    if (isPortalRateLimited(ip)) {
      console.error('[billing/portal] Rate limited');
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

    const profile = await fetchQuery(
      api.users.getProfile,
      { userId: currentUser.userId },
      { token }
    );

    if (!profile?.stripeCustomerId) {
      console.error('[billing/portal] No Stripe customer for this account');
      return failed();
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: profile.stripeCustomerId,
      return_url: `${process.env.NEXT_PUBLIC_APP_URL}/`,
    });

    return NextResponse.redirect(session.url);
  } catch (err) {
    console.error('[billing/portal]', err);
    await reportError(err, { route: 'billing/portal', reason: 'portal_failed' });
    return failed();
  }
}
