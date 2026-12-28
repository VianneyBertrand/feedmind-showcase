import type { Metadata } from 'next';
import DemoFeedClient from '@/components/feed/DemoFeedClient';

export const metadata: Metadata = {
  title: 'FeedMind — Demo',
  description:
    'Explore FeedMind with a curated selection of creators. No account required.',
};

export default function DemoPage() {
  return <DemoFeedClient />;
}
