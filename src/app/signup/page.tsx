import { AuthForm } from '@/components/auth/AuthForm';
import { FeedPreview } from '@/components/auth/FeedPreview';
import { FocusPage } from '@/components/frame/FocusPage';
import { redirectSignedIn } from '@/lib/auth-server';

export default async function SignupPage() {
  await redirectSignedIn();
  return (
    <FocusPage aside={<FeedPreview />}>
      <AuthForm mode="sign-up" />
    </FocusPage>
  );
}
