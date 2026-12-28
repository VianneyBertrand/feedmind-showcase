import { AuthForm } from '@/components/auth/AuthForm';
import { FeedPreview } from '@/components/auth/FeedPreview';
import { FocusPage } from '@/components/frame/FocusPage';
import { redirectSignedIn } from '@/lib/auth-server';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  // A live session, not only a cookie: with a dead one, the form has to open.
  await redirectSignedIn();
  const { error } = await searchParams;
  return (
    <FocusPage aside={<FeedPreview />}>
      <AuthForm mode="sign-in" linkError={error} />
    </FocusPage>
  );
}
