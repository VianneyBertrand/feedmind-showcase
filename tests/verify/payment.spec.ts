import { ConvexHttpClient } from 'convex/browser';
import Stripe from 'stripe';
import { api } from '../../convex/_generated/api';
import { getDemoCreators } from '../../src/lib/config/popular-creators';
import { loggedLink, test, expect } from './harness';

/**
 * The message Stripe sends when a subscription starts running, changes or ends,
 * signed like a real one. Not covered: the Stripe page itself, and the first
 * message after a purchase (`checkout.session.completed`), for which the route
 * asks Stripe back. `tests/unit/stripeWebhookRoute.test.ts` has that one.
 */
test('payment: a message from Stripe gives the Pro plan, another one ends it', async ({ page, look, t, lang }, info) => {
  const id = `${info.project.name}-${Date.now()}`;
  const customer = `cus_verify_${id}`;

  await page.request.post('/api/auth/sign-up/email', {
    headers: { origin: process.env.VERIFY_URL! },
    data: { email: `verify-pay-${id}@feedmind.test`, password: 'verify-password', name: 'verify' },
  });
  await page.goto('/');
  await page.waitForURL('**/onboarding');

  // What /api/checkout stores before it sends the person to Stripe.
  const { user } = await (await page.request.get('/api/auth/get-session')).json();
  await new ConvexHttpClient(process.env.VERIFY_CONVEX!).mutation(api.users.updateTier, {
    userId: user.id,
    tier: 'free',
    stripeCustomerId: customer,
    secret: process.env.INTERNAL_API_SECRET!,
  });

  // The plan as the account shows it, not the answer of the route. The page is
  // never reloaded: while it loads, every account reads as free for a moment.
  await page.goto('/profile');
  // The settings are this page, or a menu under a button that bears the email.
  const menu = page.getByRole('button', { name: user.email });
  const email = page.getByText(user.email).filter({ visible: true }).first();
  await expect(menu.or(email).first()).toBeVisible();
  if (await menu.isVisible()) await menu.click();
  await expect(email).toBeVisible();
  const pro = page.getByText(/^Pro\b/).filter({ visible: true }).first();

  await stripeSays('customer.subscription.updated', 'active');
  await expect(pro).toBeVisible();
  await look('settings-pro');

  // One creator more than the free plan covers: none is lost, the last one is paused.
  const { token } = await (await page.request.get('/api/auth/convex/token')).json();
  const account = new ConvexHttpClient(process.env.VERIFY_CONVEX!);
  account.setAuth(token);
  for (const { channel_id } of getDemoCreators(lang).slice(0, 3)) {
    await account.mutation(api.creators.follow, { channelId: channel_id });
  }
  await account.mutation(api.creators.follow, { channelId: 'UCverify_waiting', search: 'waiting' });

  await stripeSays('customer.subscription.deleted', 'canceled');
  await expect(pro).toBeHidden();
  await expect(email).toBeVisible(); // the plan is gone, not the settings

  await page.goto('/creators');
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: t('creators.pausedTitle').replace('{{count}}', '3') })).toBeVisible();
  await expect(main.getByRole('listitem').filter({ hasText: 'Verify waiting' }).getByText(t('creators.paused'), { exact: true })).toBeVisible();
  await expect(main.getByText(t('creators.paused'), { exact: true })).toHaveCount(1);
  await look('creators-paused');

  // Its video is still there. The address is checked first, or that is what the feed would ask for.
  await account.mutation(api.users.completeOnboarding, {});
  await page.goto(await loggedLink('Verify Email', user.email));
  await page.goto('/?creator=UCverify_waiting');
  await expect(main.getByText('Verify: no summary yet')).toBeVisible();
  await expect(main.getByText(t('feed.summaryOnRequest'))).toBeVisible();
  await look('feed-paused');

  async function stripeSays(type: string, status: string) {
    const payload = JSON.stringify({
      id: `evt_verify_${id}`,
      object: 'event',
      type,
      data: {
        object: {
          id: `sub_verify_${id}`,
          object: 'subscription',
          customer,
          status,
          items: { data: [{ price: { id: process.env.STRIPE_PRICE_PRO } }] },
        },
      },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });
    const response = await page.request.post('/api/stripe/webhook', {
      headers: { 'stripe-signature': signature, 'content-type': 'application/json' },
      data: payload,
    });
    expect(response.status(), type).toBe(200);
  }
});
